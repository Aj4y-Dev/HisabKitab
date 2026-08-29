import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { InvoiceItem } from './entities/invoice-item.entity';

@Injectable()
export class InvoiceItemService {
  constructor(
    @InjectRepository(InvoiceItem)
    private readonly invoiceItemRepo: Repository<InvoiceItem>,
  ) {}

  async findAllForInvoice(invoiceId: string): Promise<InvoiceItem[]> {
    return this.invoiceItemRepo.find({
      where: { invoiceId },
      relations: { product: true },
    });
  }

  /**
   * Per-product sales report: total units sold and total revenue over a
   * date range, scoped to a business. Useful for a "best sellers" dashboard
   * widget without hand-rolling the aggregation in every caller.
   */
  async getProductSalesSummary(
    businessId: string,
    from?: Date,
    to?: Date,
  ): Promise<
    {
      productId: string;
      productName: string;
      totalQuantity: number;
      totalRevenue: number;
    }[]
  > {
    const qb = this.invoiceItemRepo
      .createQueryBuilder('item')
      .innerJoin('item.invoice', 'invoice')
      .innerJoin('item.product', 'product')
      .where('invoice.business_id = :businessId', { businessId })
      .select('item.product_id', 'productId')
      .addSelect('product.name', 'productName')
      .addSelect('SUM(item.quantity)', 'totalQuantity')
      .addSelect('SUM(item.line_total)', 'totalRevenue')
      .groupBy('item.product_id')
      .addGroupBy('product.name')
      .orderBy('SUM(item.line_total)', 'DESC');

    if (from) {
      qb.andWhere('invoice.created_at >= :from', { from });
    }
    if (to) {
      qb.andWhere('invoice.created_at <= :to', { to });
    }

    const raw = await qb.getRawMany();

    return raw.map((r) => ({
      productId: r.productId,
      productName: r.productName,
      totalQuantity: Number(r.totalQuantity),
      totalRevenue: Number(r.totalRevenue),
    }));
  }
}
