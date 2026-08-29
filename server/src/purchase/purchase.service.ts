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
import { SupplierService } from 'src/supplier/supplier.service';
import { StockTransactionService } from 'src/stock-transaction/stock-transaction.service';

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

      const paymentStatus = dto.paymentStatus ?? PurchasePaymentStatus.UNPAID;

      const purchase = manager.create(Purchase, {
        businessId,
        supplierId: dto.supplierId,
        purchaseDate: dto.purchaseDate,
        subtotal,
        tax,
        discount,
        total,
        paymentStatus,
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

      // Stock increases per line, same transaction — if any stock update
      // fails, the whole purchase (and every prior line's stock bump)
      // rolls back with it.
      for (const l of lineData) {
        await this.stockTransactionService.recordStockIn(
          l.productId,
          businessId,
          l.quantity,
          `Purchase from supplier (${savedPurchase.id})`,
          undefined,
          manager,
        );
      }

      if (paymentStatus === PurchasePaymentStatus.UNPAID) {
        await this.supplierService.recordPurchase(
          dto.supplierId,
          businessId,
          total,
        );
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

  async findAll(businessId: string): Promise<Purchase[]> {
    return this.purchaseRepo.find({
      where: { businessId },
      order: { purchaseDate: 'DESC' },
    });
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
    const purchase = await this.findOne(id, businessId);

    if (purchase.status === PurchaseStatus.CANCELLED) {
      throw new BadRequestException('Cancelled purchases cannot be modified');
    }

    purchase.status = status;
    return this.purchaseRepo.save(purchase);
  }

  async recordPayment(
    id: string,
    businessId: string,
    amount: number,
  ): Promise<Purchase> {
    const purchase = await this.findOne(id, businessId);

    if (purchase.paymentStatus === PurchasePaymentStatus.PAID) {
      throw new BadRequestException('Purchase is already fully paid');
    }

    await this.supplierService.recordPayment(
      purchase.supplierId,
      businessId,
      amount,
    );

    purchase.paymentStatus = PurchasePaymentStatus.PARTIAL;
    return this.purchaseRepo.save(purchase);
  }
}
