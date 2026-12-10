import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository, InjectDataSource } from '@nestjs/typeorm';
import { DataSource, Repository, EntityManager } from 'typeorm';
import {
  StockTransaction,
  StockTransactionType,
} from './entities/stock-transaction.entity';
import { Product } from 'src/product/entities/product.entity';
import { PaginationQueryDto } from 'src/common/pagination/pagination-query.dto';
import { StockTransactionQueryDto } from './dto/stock-transaction-query.dto';
import { FlatStockTransactionDto } from './dto/flat-stock-transaction.dto';
import {
  PaginatedResult,
  paginate,
} from 'src/common/pagination/paginated-result.interface';

interface RecordTransactionParams {
  productId: string;
  businessId: string;
  type: StockTransactionType;
  quantity: number;
  reason?: string;
  performedBy?: string;
  isSignedQuantity?: boolean;
}

@Injectable()
export class StockTransactionService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    @InjectRepository(StockTransaction)
    private readonly stockTxnRepo: Repository<StockTransaction>,
  ) {}

  async findAllForProduct(
    productId: string,
    businessId: string,
    query: PaginationQueryDto,
  ): Promise<PaginatedResult<StockTransaction>> {
    const { page, limit, from, to } = query;
    const qb = this.stockTxnRepo
      .createQueryBuilder('txn')
      .where('txn.product_id = :productId', { productId })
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

    const [data, total] = await qb.getManyAndCount();
    return paginate(data, total, page, limit);
  }

  /** GET /businesses/:businessId/stock-transactions (backend-gaps.md #5). */
  async findAllForBusiness(
    businessId: string,
    query: StockTransactionQueryDto,
  ): Promise<PaginatedResult<FlatStockTransactionDto>> {
    const { page, limit, from, to, productId, type, performedBy } = query;
    const qb = this.stockTxnRepo
      .createQueryBuilder('txn')
      .leftJoinAndSelect('txn.product', 'product')
      .where('txn.business_id = :businessId', { businessId });

    if (productId) {
      qb.andWhere('txn.product_id = :productId', { productId });
    }
    if (type) {
      qb.andWhere('txn.type = :type', { type });
    }
    if (performedBy) {
      qb.andWhere('txn.performed_by = :performedBy', { performedBy });
    }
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

    const data: FlatStockTransactionDto[] = rows.map((txn) => ({
      id: txn.id,
      businessId: txn.businessId,
      productId: txn.productId,
      productName: txn.product?.name ?? '',
      type: txn.type,
      quantity: txn.newStock - txn.prevStock,
      prevStock: txn.prevStock,
      newStock: txn.newStock,
      reason: txn.reason,
      reference: null,
      performedBy: txn.performedBy,
      createdAt: txn.createdAt.toISOString(),
    }));

    return paginate(data, total, page, limit);
  }

  recordStockIn(
    productId: string,
    businessId: string,
    quantity: number,
    reason?: string,
    performedBy?: string,
    manager?: EntityManager,
  ) {
    return this.recordTransaction(
      {
        productId,
        businessId,
        type: StockTransactionType.STOCK_IN,
        quantity,
        reason,
        performedBy,
      },
      manager,
    );
  }

  recordStockOut(
    productId: string,
    businessId: string,
    quantity: number,
    reason?: string,
    performedBy?: string,
    manager?: EntityManager,
  ) {
    return this.recordTransaction(
      {
        productId,
        businessId,
        type: StockTransactionType.STOCK_OUT,
        quantity,
        reason,
        performedBy,
      },
      manager,
    );
  }

  recordSale(
    productId: string,
    businessId: string,
    quantity: number,
    reason?: string,
    manager?: EntityManager,
  ) {
    return this.recordTransaction(
      {
        productId,
        businessId,
        type: StockTransactionType.SALE,
        quantity,
        reason,
      },
      manager,
    );
  }

  recordReturn(
    productId: string,
    businessId: string,
    quantity: number,
    reason?: string,
    manager?: EntityManager,
  ) {
    return this.recordTransaction(
      {
        productId,
        businessId,
        type: StockTransactionType.RETURN,
        quantity,
        reason,
      },
      manager,
    );
  }

  recordAdjustment(
    productId: string,
    businessId: string,
    quantity: number,
    reason: string,
    performedBy?: string,
    manager?: EntityManager,
  ) {
    if (quantity === 0) {
      throw new BadRequestException('Adjustment quantity cannot be zero');
    }
    return this.recordTransaction(
      {
        productId,
        businessId,
        type: StockTransactionType.ADJUSTMENT,
        quantity,
        reason,
        performedBy,
        isSignedQuantity: true,
      },
      manager,
    );
  }

  /**
   * Accepts an optional external `manager` so callers (e.g. invoice line
   * items, once those exist) can join this into a larger transaction —
   * same pattern as KhataService.
   */
  private async recordTransaction(
    params: RecordTransactionParams,
    manager?: EntityManager,
  ): Promise<StockTransaction> {
    if (manager) {
      return this.executeTransaction(params, manager);
    }
    return this.dataSource.transaction((txManager) =>
      this.executeTransaction(params, txManager),
    );
  }

  /**
   * Locks the product row for the transaction so new_stock is always
   * computed from a consistent read — a sale and a restock landing at the
   * same instant queue up instead of racing.
   */
  private async executeTransaction(
    params: RecordTransactionParams,
    manager: EntityManager,
  ): Promise<StockTransaction> {
    const {
      productId,
      businessId,
      type,
      quantity,
      reason,
      performedBy,
      isSignedQuantity,
    } = params;

    if (!isSignedQuantity && quantity <= 0) {
      throw new BadRequestException('Quantity must be positive');
    }

    const product = await manager.findOne(Product, {
      where: { id: productId, businessId },
      lock: { mode: 'pessimistic_write' },
    });

    if (!product) {
      throw new NotFoundException('Product not found');
    }

    const increasesStock =
      type === StockTransactionType.STOCK_IN ||
      type === StockTransactionType.RETURN;

    const delta = isSignedQuantity
      ? quantity
      : increasesStock
        ? quantity
        : -quantity; // STOCK_OUT and SALE both reduce stock

    const prevStock = product.currentStock;
    const newStock = prevStock + delta;

    if (newStock < 0) {
      throw new BadRequestException('Insufficient stock for this transaction');
    }

    product.currentStock = newStock;
    await manager.save(Product, product);

    const txn = manager.create(StockTransaction, {
      businessId,
      productId,
      type,
      quantity: Math.abs(quantity),
      prevStock,
      newStock,
      reason,
      performedBy: performedBy ?? null,
    });

    return manager.save(StockTransaction, txn);
  }
}
