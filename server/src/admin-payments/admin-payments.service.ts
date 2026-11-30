import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Payment } from 'src/payments/entities/payment.entity';
import { PaymentStatus } from 'src/payments/enums';
import { PaymentsService } from 'src/payments/payments.service';
import { AdminPaymentQueryDto } from './dto/admin-payment-query.dto';
import {
  PaginatedResult,
  paginate,
} from 'src/common/pagination/paginated-result.interface';

// rawVerificationResponse is never included — see Payment entity's own
// comment on that column. Every response this service returns is built
// from this shape, never the raw entity.
export interface AdminPaymentView {
  id: string;
  accountId: string;
  subscriptionId: string;
  planId: string;
  billingCycle: string;
  gateway: string;
  orderId: string;
  gatewayTxnId: string | null;
  amount: number;
  currency: string;
  status: PaymentStatus;
  refundReason: string | null;
  refundedAt: Date | null;
  createdAt: Date;
  verifiedAt: Date | null;
}

function toView(payment: Payment): AdminPaymentView {
  return {
    id: payment.id,
    accountId: payment.accountId,
    subscriptionId: payment.subscriptionId,
    planId: payment.planId,
    billingCycle: payment.billingCycle,
    gateway: payment.gateway,
    orderId: payment.orderId,
    gatewayTxnId: payment.gatewayTxnId,
    amount: Number(payment.amount),
    currency: payment.currency,
    status: payment.status,
    refundReason: payment.refundReason,
    refundedAt: payment.refundedAt,
    createdAt: payment.createdAt,
    verifiedAt: payment.verifiedAt,
  };
}

@Injectable()
export class AdminPaymentsService {
  constructor(
    @InjectRepository(Payment)
    private readonly paymentRepo: Repository<Payment>,
    private readonly paymentsService: PaymentsService,
  ) {}

  async findAll(
    query: AdminPaymentQueryDto,
  ): Promise<PaginatedResult<AdminPaymentView>> {
    const { page, limit, status, gateway, accountId, search, from, to } = query;
    const qb = this.paymentRepo.createQueryBuilder('payment');

    if (status) {
      qb.andWhere('payment.status = :status', { status });
    }
    if (gateway) {
      qb.andWhere('payment.gateway = :gateway', { gateway });
    }
    if (accountId) {
      qb.andWhere('payment.account_id = :accountId', { accountId });
    }
    if (search) {
      qb.andWhere(
        '(payment.order_id ILIKE :search OR payment.gateway_txn_id ILIKE :search)',
        { search: `%${search}%` },
      );
    }
    if (from) {
      qb.andWhere('payment.created_at >= :from', { from });
    }
    if (to) {
      qb.andWhere('payment.created_at <= :to', { to });
    }

    qb.orderBy('payment.created_at', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    const [rows, total] = await qb.getManyAndCount();
    const data = await Promise.all(
      rows.map(async (row) =>
        toView(await this.paymentsService.expireIfStale(row)),
      ),
    );
    return paginate(data, total, page, limit);
  }

  async findOne(id: string): Promise<AdminPaymentView> {
    const payment = await this.paymentRepo.findOne({ where: { id } });
    if (!payment) {
      throw new NotFoundException('Payment not found');
    }
    return toView(await this.paymentsService.expireIfStale(payment));
  }

  async markRefunded(id: string, reason: string): Promise<AdminPaymentView> {
    const payment = await this.paymentRepo.findOne({ where: { id } });
    if (!payment) {
      throw new NotFoundException('Payment not found');
    }
    if (payment.status !== PaymentStatus.COMPLETED) {
      throw new BadRequestException(
        `Only a COMPLETED payment can be refunded (current status: ${payment.status})`,
      );
    }

    payment.status = PaymentStatus.REFUNDED;
    payment.refundReason = reason;
    payment.refundedAt = new Date();
    const saved = await this.paymentRepo.save(payment);
    return toView(saved);
  }
}
