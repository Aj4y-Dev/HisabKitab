import {
  Injectable,
  NotFoundException,
  BadRequestException,
  Inject,
  forwardRef,
} from '@nestjs/common';
import { InjectRepository, InjectDataSource } from '@nestjs/typeorm';
import { DataSource, Repository, EntityManager } from 'typeorm';
import { KhataEntry, KhataEntryType } from './entities/khata-entry.entity';
import { Customer } from 'src/customer/entities/customer.entity';
import { Invoice } from 'src/invoice/entities/invoice.entity';
import { InvoiceService } from 'src/invoice/invoice.service';
import { PaginationQueryDto } from 'src/common/pagination/pagination-query.dto';
import {
  PaginatedResult,
  paginate,
} from 'src/common/pagination/paginated-result.interface';

interface RecordEntryParams {
  customerId: string;
  businessId: string;
  type: KhataEntryType;
  amount: number;
  referenceId?: string;
  notes?: string;
  isSignedAmount?: boolean;
}

@Injectable()
export class KhataService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    @InjectRepository(KhataEntry)
    private readonly khataRepo: Repository<KhataEntry>,
    @Inject(forwardRef(() => InvoiceService))
    private readonly invoiceService: InvoiceService,
  ) {}

  async findAllForCustomer(
    customerId: string,
    businessId: string,
    query: PaginationQueryDto,
  ): Promise<PaginatedResult<KhataEntry>> {
    const { page, limit, from, to } = query;
    const qb = this.khataRepo
      .createQueryBuilder('entry')
      .where('entry.customer_id = :customerId', { customerId })
      .andWhere('entry.business_id = :businessId', { businessId });

    if (from) {
      qb.andWhere('entry.created_at >= :from', { from });
    }
    if (to) {
      qb.andWhere('entry.created_at <= :to', { to });
    }

    qb.orderBy('entry.created_at', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    const [data, total] = await qb.getManyAndCount();
    return paginate(data, total, page, limit);
  }

  recordCreditSale(
    customerId: string,
    businessId: string,
    amount: number,
    referenceId?: string,
    notes?: string,
    manager?: EntityManager,
  ) {
    return this.recordEntry(
      {
        customerId,
        businessId,
        type: KhataEntryType.CREDIT_SALE,
        amount,
        referenceId,
        notes,
      },
      manager,
    );
  }

  recordPayment(
    customerId: string,
    businessId: string,
    amount: number,
    referenceId?: string,
    notes?: string,
    manager?: EntityManager,
  ) {
    if (manager) {
      return this.executePaymentWithInvoiceLink(
        customerId,
        businessId,
        amount,
        referenceId,
        notes,
        manager,
      );
    }
    return this.dataSource.transaction((txManager) =>
      this.executePaymentWithInvoiceLink(
        customerId,
        businessId,
        amount,
        referenceId,
        notes,
        txManager,
      ),
    );
  }

  /**
   * `referenceId`, when present, doubles as an invoice id (see
   * backend-gaps.md #21) — if it resolves to one for this business, the
   * payment is also applied to that invoice's amountPaid/status, in the
   * same transaction as the khata entry below so they commit atomically.
   */
  private async executePaymentWithInvoiceLink(
    customerId: string,
    businessId: string,
    amount: number,
    referenceId: string | undefined,
    notes: string | undefined,
    manager: EntityManager,
  ): Promise<KhataEntry> {
    if (referenceId) {
      const invoiceExists = await manager.exists(Invoice, {
        where: { id: referenceId, businessId },
      });
      if (invoiceExists) {
        await this.invoiceService.applyPayment(
          referenceId,
          businessId,
          amount,
          manager,
        );
      }
    }

    return this.executeEntry(
      {
        customerId,
        businessId,
        type: KhataEntryType.PAYMENT,
        amount,
        referenceId,
        notes,
      },
      manager,
    );
  }

  recordRefund(
    customerId: string,
    businessId: string,
    amount: number,
    referenceId?: string,
    notes?: string,
    manager?: EntityManager,
  ) {
    return this.recordEntry(
      {
        customerId,
        businessId,
        type: KhataEntryType.REFUND,
        amount,
        referenceId,
        notes,
      },
      manager,
    );
  }

  recordAdjustment(
    customerId: string,
    businessId: string,
    amount: number,
    notes: string,
    manager?: EntityManager,
  ) {
    if (amount === 0) {
      throw new BadRequestException('Adjustment amount cannot be zero');
    }
    return this.recordEntry(
      {
        customerId,
        businessId,
        type: KhataEntryType.ADJUSTMENT,
        amount,
        notes,
        isSignedAmount: true,
      },
      manager,
    );
  }

  /**
   * Entry point every balance-changing operation goes through. If a
   * `manager` is passed (e.g. from InvoiceService), this runs as part of
   * that caller's transaction. Otherwise it opens its own — so this method
   * works correctly both standalone and nested.
   */
  private async recordEntry(
    params: RecordEntryParams,
    manager?: EntityManager,
  ): Promise<KhataEntry> {
    if (manager) {
      return this.executeEntry(params, manager);
    }
    return this.dataSource.transaction((txManager) =>
      this.executeEntry(params, txManager),
    );
  }

  /**
   * Locks the customer row for the transaction so balance_after is always
   * computed from a consistent read — two concurrent entries (a sale and
   * a payment landing at the same instant) queue up instead of racing.
   */
  private async executeEntry(
    params: RecordEntryParams,
    manager: EntityManager,
  ): Promise<KhataEntry> {
    const {
      customerId,
      businessId,
      type,
      amount,
      referenceId,
      notes,
      isSignedAmount,
    } = params;

    if (!isSignedAmount && amount <= 0) {
      throw new BadRequestException('Amount must be positive');
    }

    const customer = await manager.findOne(Customer, {
      where: { id: customerId, businessId },
      lock: { mode: 'pessimistic_write' },
    });

    if (!customer) {
      throw new NotFoundException('Customer not found');
    }

    const delta = isSignedAmount
      ? amount
      : type === KhataEntryType.CREDIT_SALE
        ? amount
        : -amount; // PAYMENT and REFUND both reduce outstanding

    const newBalance = Number(customer.outstanding) + delta;
    customer.outstanding = newBalance;

    if (type === KhataEntryType.CREDIT_SALE) {
      customer.totalCredit = Number(customer.totalCredit) + amount;
    }
    if (type === KhataEntryType.PAYMENT) {
      customer.totalPayments = Number(customer.totalPayments) + amount;
    }

    await manager.save(Customer, customer);

    const entry = manager.create(KhataEntry, {
      businessId,
      customerId,
      type,
      amount,
      balanceAfter: newBalance,
      referenceId: referenceId ?? null,
      notes,
    });

    return manager.save(KhataEntry, entry);
  }
}
