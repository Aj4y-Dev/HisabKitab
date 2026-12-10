import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Invoice, InvoiceStatus } from 'src/invoice/entities/invoice.entity';
import { InvoiceItem } from 'src/invoice-item/entities/invoice-item.entity';
import { Product, ProductStatus } from 'src/product/entities/product.entity';
import { Customer } from 'src/customer/entities/customer.entity';
import { Supplier } from 'src/supplier/entities/supplier.entity';
import {
  Purchase,
  PurchasePaymentStatus,
  PurchaseStatus,
} from 'src/purchase/entities/purchase.entity';
import { DashboardQueryDto } from './dto/dashboard-query.dto';
import {
  DashboardRecentInvoiceDto,
  DashboardSalesTrendPointDto,
  DashboardSummaryDto,
  DashboardTopProductDto,
} from './dto/dashboard-summary.dto';

// Invoices in these statuses aren't real completed sales — DRAFT never
// shipped, CANCELLED was reversed (stock/khata already undone by
// InvoiceService.updateStatus) — so every sales-figure query excludes them.
const NON_SALE_STATUSES = [InvoiceStatus.DRAFT, InvoiceStatus.CANCELLED];
const DAY_MS = 24 * 60 * 60 * 1000;

@Injectable()
export class DashboardService {
  constructor(
    @InjectRepository(Invoice)
    private readonly invoiceRepo: Repository<Invoice>,
    @InjectRepository(InvoiceItem)
    private readonly invoiceItemRepo: Repository<InvoiceItem>,
    @InjectRepository(Product)
    private readonly productRepo: Repository<Product>,
    @InjectRepository(Customer)
    private readonly customerRepo: Repository<Customer>,
    @InjectRepository(Supplier)
    private readonly supplierRepo: Repository<Supplier>,
    @InjectRepository(Purchase)
    private readonly purchaseRepo: Repository<Purchase>,
  ) {}

  async getSummary(
    businessId: string,
    query: DashboardQueryDto,
  ): Promise<DashboardSummaryDto> {
    const to = query.to ? new Date(query.to) : new Date();
    const from = query.from
      ? new Date(query.from)
      : new Date(
          Date.UTC(to.getUTCFullYear(), to.getUTCMonth(), to.getUTCDate()),
        );
    const trendDays = query.trendDays ?? 30;

    if (from.getTime() > to.getTime()) {
      throw new BadRequestException('`from` must be on or before `to`');
    }

    const periodMs = to.getTime() - from.getTime();
    const previousFrom = new Date(from.getTime() - periodMs);

    const [
      salesTotal,
      previousSalesTotal,
      cash,
      credit,
      receivables,
      payables,
      salesTrend,
      needsAttention,
      recentInvoices,
      topProducts,
    ] = await Promise.all([
      this.sumInvoiceTotal(businessId, from, to),
      this.sumInvoiceTotal(businessId, previousFrom, from),
      this.sumInvoiceTotal(businessId, from, to, { excludeCredit: true }),
      this.sumInvoiceTotal(businessId, from, to, { onlyCredit: true }),
      this.sumColumn(this.customerRepo, businessId),
      this.sumColumn(this.supplierRepo, businessId),
      this.buildSalesTrend(businessId, to, trendDays),
      this.needsAttention(businessId),
      this.recentInvoices(businessId),
      this.topProducts(businessId, from, to),
    ]);

    const changePercent =
      previousSalesTotal === 0
        ? salesTotal === 0
          ? 0
          : 100
        : ((salesTotal - previousSalesTotal) / previousSalesTotal) * 100;

    return {
      range: { from: from.toISOString(), to: to.toISOString() },
      sales: {
        total: salesTotal,
        previousTotal: previousSalesTotal,
        changePercent: Math.round(changePercent * 100) / 100,
      },
      cashVsCredit: { cash, credit },
      receivables: { total: receivables },
      payables: { total: payables },
      salesTrend,
      needsAttention,
      recentInvoices,
      topProducts,
    };
  }

  private async sumInvoiceTotal(
    businessId: string,
    from: Date,
    to: Date,
    opts?: { excludeCredit?: boolean; onlyCredit?: boolean },
  ): Promise<number> {
    const qb = this.invoiceRepo
      .createQueryBuilder('invoice')
      .select('COALESCE(SUM(invoice.total), 0)', 'sum')
      .where('invoice.business_id = :businessId', { businessId })
      .andWhere('invoice.status NOT IN (:...excluded)', {
        excluded: NON_SALE_STATUSES,
      })
      .andWhere('invoice.created_at >= :from AND invoice.created_at < :to', {
        from,
        to,
      });

    if (opts?.excludeCredit) {
      qb.andWhere('invoice.payment_method != :credit', { credit: 'CREDIT' });
    }
    if (opts?.onlyCredit) {
      qb.andWhere('invoice.payment_method = :credit', { credit: 'CREDIT' });
    }

    const row = await qb.getRawOne<{ sum: string }>();
    return parseFloat(row?.sum ?? '0');
  }

  /** Sums the `outstanding` ledger-balance column on Customer or Supplier. */
  private async sumColumn(
    repo: Repository<Customer> | Repository<Supplier>,
    businessId: string,
  ): Promise<number> {
    const row = await repo
      .createQueryBuilder('row')
      .select('COALESCE(SUM(row.outstanding), 0)', 'sum')
      .where('row.business_id = :businessId', { businessId })
      .getRawOne<{ sum: string }>();
    return parseFloat(row?.sum ?? '0');
  }

  private async needsAttention(businessId: string) {
    const [
      lowStockCount,
      outOfStockCount,
      overdueCustomerCreditCount,
      unpaidSupplierPurchasesCount,
      draftInvoicesCount,
    ] = await Promise.all([
      this.productRepo
        .createQueryBuilder('product')
        .where('product.business_id = :businessId', { businessId })
        .andWhere('product.status = :status', {
          status: ProductStatus.ACTIVE,
        })
        .andWhere('product.current_stock > 0')
        .andWhere('product.current_stock <= product.min_stock')
        .getCount(),
      this.productRepo
        .createQueryBuilder('product')
        .where('product.business_id = :businessId', { businessId })
        .andWhere('product.status = :status', {
          status: ProductStatus.ACTIVE,
        })
        .andWhere('product.current_stock <= 0')
        .getCount(),
      this.customerRepo
        .createQueryBuilder('customer')
        .where('customer.business_id = :businessId', { businessId })
        .andWhere('customer.outstanding > 0')
        .getCount(),
      this.purchaseRepo
        .createQueryBuilder('purchase')
        .where('purchase.business_id = :businessId', { businessId })
        .andWhere('purchase.status != :cancelled', {
          cancelled: PurchaseStatus.CANCELLED,
        })
        .andWhere('purchase.payment_status != :paid', {
          paid: PurchasePaymentStatus.PAID,
        })
        .getCount(),
      this.invoiceRepo.count({
        where: { businessId, status: InvoiceStatus.DRAFT },
      }),
    ]);

    return {
      lowStockCount,
      outOfStockCount,
      overdueCustomerCreditCount,
      unpaidSupplierPurchasesCount,
      draftInvoicesCount,
    };
  }

  /**
   * Always `trendDays` long regardless of the requested from/to — ends at
   * `to`'s calendar day (UTC). Each point's `previousTotal` is the same
   * series shifted back exactly `trendDays`, for the comparison line.
   */
  private async buildSalesTrend(
    businessId: string,
    to: Date,
    trendDays: number,
  ): Promise<DashboardSalesTrendPointDto[]> {
    const endDay = new Date(
      Date.UTC(to.getUTCFullYear(), to.getUTCMonth(), to.getUTCDate()),
    );
    const startDay = new Date(endDay.getTime() - (trendDays - 1) * DAY_MS);
    const lookbackStart = new Date(startDay.getTime() - trendDays * DAY_MS);
    const rangeEnd = new Date(endDay.getTime() + DAY_MS); // exclusive upper bound

    const rows = await this.invoiceRepo
      .createQueryBuilder('invoice')
      .select("date_trunc('day', invoice.created_at)", 'day')
      .addSelect('COALESCE(SUM(invoice.total), 0)', 'total')
      .where('invoice.business_id = :businessId', { businessId })
      .andWhere('invoice.status NOT IN (:...excluded)', {
        excluded: NON_SALE_STATUSES,
      })
      .andWhere(
        'invoice.created_at >= :lookbackStart AND invoice.created_at < :rangeEnd',
        { lookbackStart, rangeEnd },
      )
      .groupBy("date_trunc('day', invoice.created_at)")
      .getRawMany<{ day: Date; total: string }>();

    const totalsByDay = new Map<string, number>();
    for (const row of rows) {
      totalsByDay.set(this.dayKey(new Date(row.day)), parseFloat(row.total));
    }

    const points: DashboardSalesTrendPointDto[] = [];
    for (let i = 0; i < trendDays; i++) {
      const day = new Date(startDay.getTime() + i * DAY_MS);
      const previousDay = new Date(day.getTime() - trendDays * DAY_MS);
      points.push({
        date: day.toISOString(),
        total: totalsByDay.get(this.dayKey(day)) ?? 0,
        previousTotal: totalsByDay.get(this.dayKey(previousDay)) ?? 0,
      });
    }
    return points;
  }

  private dayKey(date: Date): string {
    return date.toISOString().slice(0, 10);
  }

  private async recentInvoices(
    businessId: string,
  ): Promise<DashboardRecentInvoiceDto[]> {
    const invoices = await this.invoiceRepo
      .createQueryBuilder('invoice')
      .leftJoinAndSelect('invoice.customer', 'customer')
      .where('invoice.business_id = :businessId', { businessId })
      .orderBy('invoice.created_at', 'DESC')
      .take(5)
      .getMany();

    return invoices.map((invoice) => ({
      id: invoice.id,
      invoiceNumber: invoice.invoiceNumber,
      customerName: invoice.customer?.name ?? null,
      total: Number(invoice.total),
      status: invoice.status,
      createdAt: invoice.createdAt.toISOString(),
    }));
  }

  private async topProducts(
    businessId: string,
    from: Date,
    to: Date,
  ): Promise<DashboardTopProductDto[]> {
    const rows = await this.invoiceItemRepo
      .createQueryBuilder('item')
      .innerJoin('item.invoice', 'invoice')
      .innerJoin('item.product', 'product')
      .select('item.product_id', 'productId')
      .addSelect('product.name', 'name')
      .addSelect('SUM(item.quantity)', 'unitsSold')
      .addSelect('SUM(item.line_total)', 'revenue')
      .where('invoice.business_id = :businessId', { businessId })
      .andWhere('invoice.status NOT IN (:...excluded)', {
        excluded: NON_SALE_STATUSES,
      })
      .andWhere('invoice.created_at >= :from AND invoice.created_at < :to', {
        from,
        to,
      })
      .groupBy('item.product_id')
      .addGroupBy('product.name')
      .orderBy('SUM(item.line_total)', 'DESC')
      .take(5)
      .getRawMany<{
        productId: string;
        name: string;
        unitsSold: string;
        revenue: string;
      }>();

    return rows.map((row) => ({
      productId: row.productId,
      name: row.name,
      unitsSold: parseInt(row.unitsSold, 10),
      revenue: parseFloat(row.revenue),
    }));
  }
}
