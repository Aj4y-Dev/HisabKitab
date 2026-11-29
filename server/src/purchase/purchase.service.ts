import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, Repository } from 'typeorm';
import {
  Purchase,
  PurchaseStatus,
  PurchasePaymentStatus,
} from './entities/purchase.entity';
import { PurchaseItem } from 'src/purchase-item/entities/purchase-item.entity';
import { Product } from 'src/product/entities/product.entity';
import { CreatePurchaseDto } from './dto/create-purchase.dto';
import { PurchaseQueryDto } from './dto/purchase-query.dto';
import { SupplierService } from 'src/supplier/supplier.service';
import { StockTransactionService } from 'src/stock-transaction/stock-transaction.service';
import {
  PaginatedResult,
  paginate,
} from 'src/common/pagination/paginated-result.interface';

// Explicit status-transition table — stock only ever moves on the
// ORDERED -> RECEIVED edge (goods actually arrived) or gets reversed on
// RECEIVED -> CANCELLED (goods are being sent back / the receipt was
// wrong). ORDERED -> CANCELLED never touched stock, so it needs no
// reversal. CANCELLED is terminal.
const ALLOWED_PURCHASE_TRANSITIONS: Record<PurchaseStatus, PurchaseStatus[]> = {
  [PurchaseStatus.ORDERED]: [PurchaseStatus.RECEIVED, PurchaseStatus.CANCELLED],
  [PurchaseStatus.RECEIVED]: [PurchaseStatus.CANCELLED],
  [PurchaseStatus.CANCELLED]: [],
};

@Injectable()
export class PurchaseService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    @InjectRepository(Purchase)
    private readonly purchaseRepo: Repository<Purchase>,
    private readonly supplierService: SupplierService,
    private readonly stockTransactionService: StockTransactionService,
  ) {}

  async create(businessId: string, dto: CreatePurchaseDto): Promise<Purchase> {
    return this.dataSource.transaction(async (manager) => {
      // Confirm every product exists on this business before writing
      // anything — fail fast rather than partway through the loop below.
      const lineData = await Promise.all(
        dto.items.map((itemDto) =>
          this.buildLineItem(businessId, itemDto, manager),
        ),
      );

      const subtotal = lineData.reduce((sum, l) => sum + l.lineTotal, 0);
      const tax = dto.tax ?? 0;
      const discount = dto.discount ?? 0;
      const total = subtotal + tax - discount;

      if (total < 0) {
        throw new BadRequestException('Discount cannot exceed subtotal + tax');
      }

      const initialPayment = dto.initialPaymentAmount ?? 0;
      if (initialPayment > total) {
        throw new BadRequestException(
          'Initial payment cannot exceed the purchase total',
        );
      }

      const purchase = manager.create(Purchase, {
        businessId,
        supplierId: dto.supplierId,
        purchaseDate: dto.purchaseDate,
        subtotal,
        tax,
        discount,
        total,
        amountPaid: 0,
        paymentStatus: PurchasePaymentStatus.UNPAID,
        status: PurchaseStatus.ORDERED,
      });

      const savedPurchase = await manager.save(Purchase, purchase);

      const items = lineData.map((l) =>
        manager.create(PurchaseItem, {
          purchaseId: savedPurchase.id,
          productId: l.productId,
          quantity: l.quantity,
          unitCost: l.unitCost,
          lineTotal: l.lineTotal,
        }),
      );
      await manager.save(PurchaseItem, items);

      // Stock is NOT bumped here. A purchase starts life as ORDERED —
      // goods haven't arrived yet — so stock only increases once
      // updateStatus() moves it to RECEIVED (see below). Bumping stock at
      // order time meant stock was "received" before it physically was,
      // and cancelling an ORDERED purchase could never claw it back.

      // Always post the full purchase to the supplier ledger — this used
      // to be gated on a client-controlled `paymentStatus` field, which
      // let a client mark a purchase PAID on creation and skip the debt
      // ever being recorded. Any initial payment is applied as a
      // separate, real payment entry right after, same transaction.
      await this.supplierService.recordPurchase(
        dto.supplierId,
        businessId,
        total,
        manager,
        savedPurchase.id,
      );

      if (initialPayment > 0) {
        await this.applyPayment(savedPurchase, initialPayment, manager);
      }

      return manager.findOneOrFail(Purchase, {
        where: { id: savedPurchase.id },
        relations: { items: true },
      });
    });
  }

  private async buildLineItem(
    businessId: string,
    itemDto: { productId: string; quantity: number; unitCost: number },
    manager: EntityManager,
  ) {
    const product = await manager.findOne(Product, {
      where: { id: itemDto.productId, businessId },
    });

    if (!product) {
      throw new NotFoundException(`Product ${itemDto.productId} not found`);
    }

    return {
      productId: product.id,
      quantity: itemDto.quantity,
      unitCost: itemDto.unitCost,
      lineTotal: itemDto.quantity * itemDto.unitCost,
    };
  }

  async findAll(
    businessId: string,
    query: PurchaseQueryDto,
  ): Promise<PaginatedResult<Purchase>> {
    const { page, limit, status, supplierId, from, to } = query;
    const qb = this.purchaseRepo
      .createQueryBuilder('purchase')
      .where('purchase.business_id = :businessId', { businessId });

    if (status) {
      qb.andWhere('purchase.status = :status', { status });
    }
    if (supplierId) {
      qb.andWhere('purchase.supplier_id = :supplierId', { supplierId });
    }
    if (from) {
      qb.andWhere('purchase.created_at >= :from', { from });
    }
    if (to) {
      qb.andWhere('purchase.created_at <= :to', { to });
    }

    qb.orderBy('purchase.purchase_date', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    const [data, total] = await qb.getManyAndCount();
    return paginate(data, total, page, limit);
  }

  async findOne(id: string, businessId: string): Promise<Purchase> {
    const purchase = await this.purchaseRepo.findOne({
      where: { id, businessId },
      relations: { items: true },
    });

    if (!purchase) {
      throw new NotFoundException('Purchase not found');
    }

    return purchase;
  }

  async updateStatus(
    id: string,
    businessId: string,
    status: PurchaseStatus,
  ): Promise<Purchase> {
    return this.dataSource.transaction(async (manager) => {
      // Lock the purchase row (not joined to items — pessimistic locks
      // don't mix well with to-many joins in Postgres) so two concurrent
      // status changes on the same purchase queue up instead of racing.
      const purchase = await manager.findOne(Purchase, {
        where: { id, businessId },
        lock: { mode: 'pessimistic_write' },
      });

      if (!purchase) {
        throw new NotFoundException('Purchase not found');
      }

      const allowedNext = ALLOWED_PURCHASE_TRANSITIONS[purchase.status] ?? [];
      if (!allowedNext.includes(status)) {
        throw new BadRequestException(
          `Cannot change purchase status from ${purchase.status} to ${status}`,
        );
      }

      const items = await manager.find(PurchaseItem, {
        where: { purchaseId: purchase.id },
      });

      // Lock ordering: purchase (already locked above), then product
      // rows sorted by id. recordStockIn/recordStockOut each take a
      // pessimistic_write lock on the product they touch — two
      // concurrent status changes on different purchases that share
      // products, listed in opposite order on each purchase, would
      // otherwise deadlock (same hazard as InvoiceService.updateStatus).
      const sortedItems = [...items].sort((a, b) =>
        a.productId < b.productId ? -1 : a.productId > b.productId ? 1 : 0,
      );

      if (status === PurchaseStatus.RECEIVED) {
        // Goods have now actually arrived — this is the only point stock
        // increases for a purchase.
        for (const item of sortedItems) {
          await this.stockTransactionService.recordStockIn(
            item.productId,
            businessId,
            item.quantity,
            `Purchase ${purchase.id} received`,
            undefined,
            manager,
          );
        }
      } else if (
        status === PurchaseStatus.CANCELLED &&
        purchase.status === PurchaseStatus.RECEIVED
      ) {
        // Stock was added when this purchase was received — cancelling it
        // now (e.g. goods are being returned to the supplier) reverses
        // that. Cancelling straight from ORDERED needs no reversal since
        // stock was never touched.
        for (const item of sortedItems) {
          await this.stockTransactionService.recordStockOut(
            item.productId,
            businessId,
            item.quantity,
            `Purchase ${purchase.id} cancelled after receipt`,
            undefined,
            manager,
          );
        }
      }

      purchase.status = status;
      const saved = await manager.save(Purchase, purchase);
      saved.items = items;
      return saved;
    });
  }

  async recordPayment(
    id: string,
    businessId: string,
    amount: number,
  ): Promise<Purchase> {
    return this.dataSource.transaction(async (manager) => {
      // Lock the purchase row for the duration of this payment so two
      // concurrent payments against the same purchase can't both read
      // the same amountPaid and both "succeed" past the overpayment
      // check.
      const purchase = await manager.findOne(Purchase, {
        where: { id, businessId },
        lock: { mode: 'pessimistic_write' },
      });

      if (!purchase) {
        throw new NotFoundException('Purchase not found');
      }

      if (purchase.paymentStatus === PurchasePaymentStatus.PAID) {
        throw new BadRequestException('Purchase is already fully paid');
      }

      return this.applyPayment(purchase, amount, manager);
    });
  }

  /**
   * Shared by create()'s optional initial payment and the public
   * recordPayment() endpoint: posts `amount` to the supplier ledger
   * (manager-joined, so it's atomic with the purchase/payment-status
   * update), rejects anything that would overpay the purchase, and
   * computes PARTIAL vs PAID from the running amountPaid total instead
   * of blindly setting PARTIAL on every call.
   */
  private async applyPayment(
    purchase: Purchase,
    amount: number,
    manager: EntityManager,
  ): Promise<Purchase> {
    const remaining = Number(purchase.total) - Number(purchase.amountPaid);
    if (amount > remaining) {
      throw new BadRequestException(
        `Payment of ${amount} exceeds the remaining balance of ${remaining}`,
      );
    }

    await this.supplierService.recordPayment(
      purchase.supplierId,
      purchase.businessId,
      amount,
      manager,
      purchase.id,
    );

    purchase.amountPaid = Number(purchase.amountPaid) + amount;
    purchase.paymentStatus =
      purchase.amountPaid >= Number(purchase.total)
        ? PurchasePaymentStatus.PAID
        : PurchasePaymentStatus.PARTIAL;

    return manager.save(Purchase, purchase);
  }
}
