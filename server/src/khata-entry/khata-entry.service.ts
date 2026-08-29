import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository, InjectDataSource } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { KhataEntry, KhataEntryType } from './entities/khata-entry.entity';
import { Customer } from 'src/customer/entities/customer.entity';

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
  ) {}

  async findAllForCustomer(
    customerId: string,
    businessId: string,
  ): Promise<KhataEntry[]> {
    return this.khataRepo.find({
      where: { customerId, businessId },
      order: { createdAt: 'DESC' },
    });
  }

  recordCreditSale(
    customerId: string,
    businessId: string,
    amount: number,
    referenceId?: string,
    notes?: string,
  ) {
    return this.recordEntry({
      customerId,
      businessId,
      type: KhataEntryType.CREDIT_SALE,
      amount,
      referenceId,
      notes,
    });
  }

  recordPayment(
    customerId: string,
    businessId: string,
    amount: number,
    referenceId?: string,
    notes?: string,
  ) {
    return this.recordEntry({
      customerId,
      businessId,
      type: KhataEntryType.PAYMENT,
      amount,
      referenceId,
      notes,
    });
  }

  recordRefund(
    customerId: string,
    businessId: string,
    amount: number,
    referenceId?: string,
    notes?: string,
  ) {
    return this.recordEntry({
      customerId,
      businessId,
      type: KhataEntryType.REFUND,
      amount,
      referenceId,
      notes,
    });
  }

  recordAdjustment(
    customerId: string,
    businessId: string,
    amount: number,
    notes: string,
  ) {
    if (amount === 0) {
      throw new BadRequestException('Adjustment amount cannot be zero');
    }
    return this.recordEntry({
      customerId,
      businessId,
      type: KhataEntryType.ADJUSTMENT,
      amount,
      notes,
      isSignedAmount: true,
    });
  }

  /**
   * The single choke point every balance-changing operation goes through.
   * Locks the customer row for the transaction so balance_after is always
   * computed from a consistent read — two concurrent entries can't race
   * each other into an inconsistent ledger.
   */
  private async recordEntry(params: RecordEntryParams): Promise<KhataEntry> {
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

    return this.dataSource.transaction(async (manager) => {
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
    });
  }
}
