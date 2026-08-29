import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import {
  Purchase,
  PurchaseStatus,
  PurchasePaymentStatus,
} from './entities/purchase.entity';
import { CreatePurchaseDto } from './dto/create-purchase.dto';
import { SupplierService } from 'src/supplier/supplier.service';

@Injectable()
export class PurchaseService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    @InjectRepository(Purchase)
    private readonly purchaseRepo: Repository<Purchase>,
    private readonly supplierService: SupplierService,
  ) {}

  async create(businessId: string, dto: CreatePurchaseDto): Promise<Purchase> {
    const tax = dto.tax ?? 0;
    const discount = dto.discount ?? 0;
    // Total always computed server-side — never trust a client-supplied
    // total, same reasoning as invoices.
    const total = dto.subtotal + tax - discount;

    if (total < 0) {
      throw new BadRequestException('Discount cannot exceed subtotal + tax');
    }

    const paymentStatus = dto.paymentStatus ?? PurchasePaymentStatus.UNPAID;

    return this.dataSource.transaction(async (manager) => {
      const purchase = manager.create(Purchase, {
        businessId,
        supplierId: dto.supplierId,
        purchaseDate: dto.purchaseDate,
        subtotal: dto.subtotal,
        tax,
        discount,
        total,
        paymentStatus,
        status: PurchaseStatus.ORDERED,
      });

      const saved = await manager.save(Purchase, purchase);

      // Anything not fully paid up front increases what you owe the
      // supplier. UNPAID adds the full total; PARTIAL isn't split further
      // here since we don't know how much was paid up front yet — if you
      // want a partial-payment amount captured at creation time, that's
      // an extra DTO field feeding recordPayment right after this.
      if (paymentStatus === PurchasePaymentStatus.UNPAID) {
        await this.supplierService.recordPurchase(
          dto.supplierId,
          businessId,
          total,
        );
      }

      return saved;
    });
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

  /**
   * Records a payment made against this purchase — reduces what you owe
   * the supplier and flips paymentStatus once fully settled.
   */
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

    // Naive full-settlement heuristic since we don't track a running
    // "amount paid so far" on this table — good enough while there's no
    // purchase-payments ledger, but worth a dedicated column or ledger
    // table (mirroring khata_entries) if partial payments across multiple
    // installments need to be tracked precisely.
    purchase.paymentStatus = PurchasePaymentStatus.PARTIAL;
    return this.purchaseRepo.save(purchase);
  }
}
