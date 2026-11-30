import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import type { ConfigType } from '@nestjs/config';
import { randomUUID } from 'crypto';
import { Payment } from './entities/payment.entity';
import { PaymentGateway, PaymentStatus } from './enums';
import { CreateCheckoutDto } from './dto/create-checkout.dto';
import { EsewaGatewayService } from './gateways/esewa-gateway.service';
import { KhaltiGatewayService } from './gateways/khalti-gateway.service';
import { PlansService } from 'src/plans/plans.service';
import { SubscriptionService } from 'src/subscription/subscription.service';
import { SubscriptionEventType } from 'src/subscription/entities/subscription-event.entity';
import { NotificationsService } from 'src/notifications/notifications.service';
import { User } from 'src/auth/entities/auth.entity';
import { BillingCycle } from 'src/subscription/enums';
import paymentGatewaysConfig from 'src/config/payment-gateways.config';

const PENDING_EXPIRY_MS = 60 * 60 * 1000;

export interface CheckoutResult {
  paymentId: string;
  orderId: string;
  gateway: PaymentGateway;
  amount: number;
  currency: string;
  esewa?: { formUrl: string; fields: Record<string, string> };
  khalti?: { paymentUrl: string };
}

@Injectable()
export class PaymentsService {
  constructor(
    @InjectRepository(Payment)
    private readonly paymentRepo: Repository<Payment>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    @InjectDataSource()
    private readonly dataSource: DataSource,
    private readonly plansService: PlansService,
    private readonly subscriptionService: SubscriptionService,
    private readonly esewaGateway: EsewaGatewayService,
    private readonly khaltiGateway: KhaltiGatewayService,
    private readonly notificationsService: NotificationsService,
    @Inject(paymentGatewaysConfig.KEY)
    private readonly config: ConfigType<typeof paymentGatewaysConfig>,
  ) {}

  private computeAmount(
    priceMonthly: number,
    priceYearly: number,
    billingCycle: BillingCycle,
  ): number {
    return billingCycle === BillingCycle.YEARLY ? priceYearly : priceMonthly;
  }

  private buildReturnUrl(gateway: PaymentGateway, orderId: string): string {
    const path =
      gateway === PaymentGateway.ESEWA
        ? '/payments/callback/esewa'
        : '/payments/callback/khalti';
    const url = new URL(path, this.config.apiBaseUrl);
    url.searchParams.set('orderId', orderId);
    return url.toString();
  }

  /**
   * Amount is always computed here, from the plans table — the DTO has
   * no amount field at all, so there's nothing for a client to tamper
   * with (and the global ValidationPipe's forbidNonWhitelisted rejects
   * any request body that tries to add one).
   */
  async checkout(
    accountId: string,
    dto: CreateCheckoutDto,
  ): Promise<CheckoutResult> {
    const plan = await this.plansService.findById(dto.planId);
    const amount = this.computeAmount(
      Number(plan.priceMonthly),
      Number(plan.priceYearly),
      dto.billingCycle,
    );

    const subscription =
      await this.subscriptionService.findByAccount(accountId);

    const orderId = randomUUID();
    let payment = await this.paymentRepo.save(
      this.paymentRepo.create({
        accountId,
        subscriptionId: subscription.id,
        planId: plan.id,
        billingCycle: dto.billingCycle,
        gateway: dto.gateway,
        orderId,
        amount,
        currency: 'NPR',
        status: PaymentStatus.PENDING,
      }),
    );

    const returnUrl = this.buildReturnUrl(dto.gateway, orderId);

    if (dto.gateway === PaymentGateway.ESEWA) {
      const form = this.esewaGateway.buildCheckoutForm(payment, returnUrl);
      return {
        paymentId: payment.id,
        orderId,
        gateway: dto.gateway,
        amount,
        currency: 'NPR',
        esewa: form,
      };
    }

    const user = await this.userRepo.findOneOrFail({
      where: { id: accountId },
    });
    const initiated = await this.khaltiGateway.initiate(
      payment,
      returnUrl,
      user.fullName,
    );
    payment.gatewayTxnId = initiated.pidx;
    payment = await this.paymentRepo.save(payment);

    return {
      paymentId: payment.id,
      orderId,
      gateway: dto.gateway,
      amount,
      currency: 'NPR',
      khalti: { paymentUrl: initiated.paymentUrl },
    };
  }

  /** Lazily flips a stale PENDING row to EXPIRED — see AdminPaymentsService. */
  async expireIfStale(payment: Payment): Promise<Payment> {
    if (
      payment.status === PaymentStatus.PENDING &&
      Date.now() - payment.createdAt.getTime() > PENDING_EXPIRY_MS
    ) {
      payment.status = PaymentStatus.EXPIRED;
      return this.paymentRepo.save(payment);
    }
    return payment;
  }

  async findByOrderId(orderId: string): Promise<Payment> {
    const payment = await this.paymentRepo.findOne({ where: { orderId } });
    if (!payment) {
      throw new NotFoundException('Payment not found');
    }
    return payment;
  }

  /**
   * The only entry point for a gateway callback. Takes nothing from the
   * inbound request except orderId — our own id, used purely to look
   * the payment up. Every other fact (status, amount, txn id) comes
   * from calling the gateway's own server-side verification API right
   * here, never from query params the browser redirect carried.
   * Idempotent: a second call for an already-COMPLETED/FAILED/EXPIRED
   * payment is a no-op that just reports the stored outcome again.
   */
  async handleCallback(
    gateway: PaymentGateway,
    orderId: string,
  ): Promise<{ success: boolean }> {
    let payment = await this.findByOrderId(orderId);

    if (payment.gateway !== gateway) {
      throw new BadRequestException('Gateway mismatch for this order');
    }

    if (payment.status !== PaymentStatus.PENDING) {
      return { success: payment.status === PaymentStatus.COMPLETED };
    }

    payment = await this.expireIfStale(payment);
    if (payment.status === PaymentStatus.EXPIRED) {
      return { success: false };
    }

    let verified: boolean;
    let raw: Record<string, unknown>;
    let gatewayTxnId: string | null = payment.gatewayTxnId;

    if (gateway === PaymentGateway.ESEWA) {
      const result = await this.esewaGateway.verifyTransaction(payment);
      verified = result.verified;
      raw = result.raw;
      gatewayTxnId = result.gatewayTxnId;
    } else {
      const result = await this.khaltiGateway.verifyTransaction(payment);
      verified = result.verified;
      raw = result.raw;
    }

    if (!verified) {
      payment.status = PaymentStatus.FAILED;
      payment.rawVerificationResponse = raw;
      await this.paymentRepo.save(payment);
      return { success: false };
    }

    await this.dataSource.transaction(async (manager) => {
      const paymentRepo = manager.getRepository(Payment);

      payment.status = PaymentStatus.COMPLETED;
      payment.verifiedAt = new Date();
      payment.rawVerificationResponse = raw;
      payment.gatewayTxnId = gatewayTxnId;
      await paymentRepo.save(payment);

      await this.subscriptionService.activateFromPayment(
        {
          accountId: payment.accountId,
          planId: payment.planId,
          billingCycle: payment.billingCycle,
          paymentId: payment.id,
          orderId: payment.orderId,
        },
        manager,
      );
    });

    const plan = await this.plansService.findById(payment.planId);
    await this.notificationsService.create({
      recipientId: payment.accountId,
      eventType: SubscriptionEventType.PLAN_CHANGED,
      title: 'Payment received',
      body: `Your payment for the ${plan.name} plan was received and your subscription has been updated.`,
    });

    return { success: true };
  }
}
