import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository, InjectDataSource } from '@nestjs/typeorm';
import { DataSource, EntityManager, Repository } from 'typeorm';
import { Supplier } from './entities/supplier.entity';
import {
  SupplierTransaction,
  SupplierTransactionType,
} from './entities/supplier-transaction.entity';
import { CreateSupplierDto } from './dto/create-supplier.dto';
import { UpdateSupplierDto } from './dto/update-supplier.dto';
import { SupplierLedgerEntryDto } from './dto/supplier-ledger-entry.dto';
import { PaginationQueryDto } from 'src/common/pagination/pagination-query.dto';
import {
  PaginatedResult,
  paginate,
} from 'src/common/pagination/paginated-result.interface';

interface RecordSupplierTxnParams {
  id: string;
  businessId: string;
  type: SupplierTransactionType;
  amount: number;
  purchaseId?: string | null;
  reason?: string | null;
  isSignedAmount?: boolean;
  allowNegativeBalance?: boolean;
}

@Injectable()
export class SupplierService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    @InjectRepository(Supplier)
    private readonly supplierRepo: Repository<Supplier>,
    @InjectRepository(SupplierTransaction)
    private readonly supplierTxnRepo: Repository<SupplierTransaction>,
  ) {}

  async create(businessId: string, dto: CreateSupplierDto): Promise<Supplier> {
    const supplier = this.supplierRepo.create({
      ...dto,
      businessId,
    });
    return this.supplierRepo.save(supplier);
  }

  async findAll(
    businessId: string,
    query: PaginationQueryDto,
  ): Promise<PaginatedResult<Supplier>> {
    const { page, limit, search } = query;
    const qb = this.supplierRepo
      .createQueryBuilder('supplier')
      .where('supplier.business_id = :businessId', { businessId });

    if (search) {
      qb.andWhere(
        '(supplier.name ILIKE :search OR supplier.company ILIKE :search)',
        { search: `%${search}%` },
      );
    }

    qb.skip((page - 1) * limit).take(limit);
    const [data, total] = await qb.getManyAndCount();
    return paginate(data, total, page, limit);
  }

  async findOne(id: string, businessId: string): Promise<Supplier> {
    const supplier = await this.supplierRepo.findOne({
      where: { id, businessId },
    });

    if (!supplier) {
      throw new NotFoundException('Supplier not found');
    }

    return supplier;
  }

  async update(
    id: string,
    businessId: string,
    dto: UpdateSupplierDto,
  ): Promise<Supplier> {
    const supplier = await this.findOne(id, businessId);
    Object.assign(supplier, dto);
    return this.supplierRepo.save(supplier);
  }

  async remove(id: string, businessId: string): Promise<void> {
    const supplier = await this.findOne(id, businessId);
    await this.supplierRepo.remove(supplier);
  }

  async findLedger(
    supplierId: string,
    businessId: string,
    query: PaginationQueryDto,
  ): Promise<PaginatedResult<SupplierLedgerEntryDto>> {
    await this.findOne(supplierId, businessId); // 404 if missing/wrong business

    const { page, limit, from, to } = query;
    const qb = this.supplierTxnRepo
      .createQueryBuilder('txn')
      .where('txn.supplier_id = :supplierId', { supplierId })
      .andWhere('txn.business_id = :businessId', { businessId });

    if (from) {
      qb.andWhere('txn.created_at >= :from', { from });
    }
    if (to) {
      qb.andWhere('txn.created_at <= :to', { to });
    }

    qb.orderBy('txn.created_at', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    const [rows, total] = await qb.getManyAndCount();

    const entries: SupplierLedgerEntryDto[] = rows.map((txn) => {
      const amount = Number(txn.amount);
      const isDebit =
        txn.type === SupplierTransactionType.PURCHASE ||
        (txn.type === SupplierTransactionType.ADJUSTMENT && amount > 0);

      return {
        id: txn.id,
        date: txn.createdAt.toISOString(),
        type: txn.type.toLowerCase() as 'purchase' | 'payment' | 'adjustment',
        reference:
          txn.reason ??
          (txn.purchaseId
            ? `Purchase ${txn.purchaseId.slice(0, 8)}`
            : 'Adjustment'),
        debit: isDebit ? Math.abs(amount) : 0,
        credit: isDebit ? 0 : Math.abs(amount),
        runningBalance: Number(txn.balanceAfter),
      };
    });

    return paginate(entries, total, page, limit);
  }

  /**
   * Records a purchase made on credit from this supplier — increases
   * what you owe them. Accepts an optional `manager` so callers (e.g.
   * PurchaseService.create) can join this into their own transaction —
   * same pattern as KhataService/StockTransactionService. Writes a
   * SupplierTransaction row so the balance change is auditable.
   */
  async recordPurchase(
    id: string,
    businessId: string,
    amount: number,
    manager?: EntityManager,
    purchaseId?: string,
  ): Promise<void> {
    await this.recordTransaction(
      {
        id,
        businessId,
        type: SupplierTransactionType.PURCHASE,
        amount,
        purchaseId,
      },
      manager,
    );
  }

  /**
   * Records a payment made to this supplier — reduces what you owe them.
   * Same manager-passthrough pattern as recordPurchase. Rejects anything
   * that would take `outstanding` negative — a payment should never owe
   * MORE than what's on the books; a deliberate credit balance has to go
   * through recordAdjustment instead, where it's explicit and reasoned.
   */
  async recordPayment(
    id: string,
    businessId: string,
    amount: number,
    manager?: EntityManager,
    purchaseId?: string,
  ): Promise<void> {
    await this.recordTransaction(
      {
        id,
        businessId,
        type: SupplierTransactionType.PAYMENT,
        amount,
        purchaseId,
      },
      manager,
    );
  }

  /**
   * Manual balance correction — platform/business admin only (see
   * RequireBusinessRole on the controller), always requires a reason.
   * This is the one path allowed to push `outstanding` negative (a
   * genuine credit owed back to us), since it's explicit and audited.
   */
  async recordAdjustment(
    id: string,
    businessId: string,
    amount: number,
    reason: string,
    manager?: EntityManager,
  ): Promise<void> {
    if (amount === 0) {
      throw new BadRequestException('Adjustment amount cannot be zero');
    }
    await this.recordTransaction(
      {
        id,
        businessId,
        type: SupplierTransactionType.ADJUSTMENT,
        amount,
        reason,
        isSignedAmount: true,
        allowNegativeBalance: true,
      },
      manager,
    );
  }

  private async recordTransaction(
    params: RecordSupplierTxnParams,
    manager?: EntityManager,
  ): Promise<void> {
    if (manager) {
      return this.executeTransaction(params, manager);
    }
    return this.dataSource.transaction((txManager) =>
      this.executeTransaction(params, txManager),
    );
  }

  private async executeTransaction(
    params: RecordSupplierTxnParams,
    manager: EntityManager,
  ): Promise<void> {
    const {
      id,
      businessId,
      type,
      amount,
      purchaseId,
      reason,
      isSignedAmount,
      allowNegativeBalance,
    } = params;

    if (!isSignedAmount && amount <= 0) {
      throw new BadRequestException('Amount must be positive');
    }

    const supplier = await manager.findOne(Supplier, {
      where: { id, businessId },
      lock: { mode: 'pessimistic_write' },
    });

    if (!supplier) {
      throw new NotFoundException('Supplier not found');
    }

    const delta = isSignedAmount
      ? amount
      : type === SupplierTransactionType.PURCHASE
        ? amount
        : -amount; // PAYMENT reduces outstanding

    const newBalance = Number(supplier.outstanding) + delta;

    if (newBalance < 0 && !allowNegativeBalance) {
      throw new BadRequestException(
        'This would take the supplier balance negative — use a recorded adjustment for a deliberate credit',
      );
    }

    supplier.outstanding = newBalance;
    await manager.save(Supplier, supplier);

    const txn = manager.create(SupplierTransaction, {
      businessId,
      supplierId: id,
      type,
      // PURCHASE/PAYMENT amounts are always positive (the type says the
      // direction); an ADJUSTMENT's sign is the only thing that says
      // which way it moved the balance, so it's kept as-is here — same
      // convention as KhataEntry.amount for CREDIT_SALE/PAYMENT vs
      // ADJUSTMENT.
      amount: isSignedAmount ? amount : Math.abs(amount),
      balanceAfter: newBalance,
      purchaseId: purchaseId ?? null,
      reason: reason ?? null,
    });

    await manager.save(SupplierTransaction, txn);
  }
}
