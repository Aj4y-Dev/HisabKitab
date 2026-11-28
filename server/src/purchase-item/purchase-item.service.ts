import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { PurchaseItem } from './entities/purchase-item.entity';

interface ProductCostSummaryRaw {
  productId: string;
  productName: string;
  avgUnitCost: string;
  totalQuantityPurchased: string;
}

@Injectable()
export class PurchaseItemService {
  constructor(
    @InjectRepository(PurchaseItem)
    private readonly purchaseItemRepo: Repository<PurchaseItem>,
  ) {}

  async findAllForPurchase(
    purchaseId: string,
    businessId: string,
  ): Promise<PurchaseItem[]> {
    // Filtering by purchase.businessId as well (not just purchaseId) closes
    // a cross-tenant IDOR — without it, any purchaseId from ANY business
    // was readable regardless of the :businessId in the URL.
    return this.purchaseItemRepo.find({
      where: { purchaseId, purchase: { businessId } },
      relations: { product: true },
    });
  }

  /**
   * Average cost per product across purchase history — useful for margin
   * analysis (compare against Product.sellingPrice) or flagging when a
   * supplier's price has drifted from what you're used to paying.
   */
  async getProductCostSummary(businessId: string): Promise<
    {
      productId: string;
      productName: string;
      avgUnitCost: number;
      totalQuantityPurchased: number;
    }[]
  > {
    const raw = await this.purchaseItemRepo
      .createQueryBuilder('item')
      .innerJoin('item.purchase', 'purchase')
      .innerJoin('item.product', 'product')
      .where('purchase.business_id = :businessId', { businessId })
      .select('item.product_id', 'productId')
      .addSelect('product.name', 'productName')
      .addSelect('AVG(item.unit_cost)', 'avgUnitCost')
      .addSelect('SUM(item.quantity)', 'totalQuantityPurchased')
      .groupBy('item.product_id')
      .addGroupBy('product.name')
      .getRawMany<ProductCostSummaryRaw>();

    return raw.map((r) => ({
      productId: r.productId,
      productName: r.productName,
      avgUnitCost: Number(r.avgUnitCost),
      totalQuantityPurchased: Number(r.totalQuantityPurchased),
    }));
  }
}
