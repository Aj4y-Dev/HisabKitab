// Plain response shapes for GET /businesses/:businessId/dashboard — no
// class-validator decorators needed (these are never request bodies), the
// @nestjs/swagger CLI plugin documents them from the TS types directly,
// same convention as the entity classes used elsewhere as response types.

export class DashboardRangeDto {
  from!: string;
  to!: string;
}

export class DashboardSalesDto {
  total!: number;
  previousTotal!: number;
  changePercent!: number;
}

export class DashboardCashVsCreditDto {
  cash!: number;
  credit!: number;
}

export class DashboardReceivablesDto {
  total!: number;
}

export class DashboardPayablesDto {
  total!: number;
}

export class DashboardSalesTrendPointDto {
  date!: string;
  total!: number;
  previousTotal!: number;
}

export class DashboardNeedsAttentionDto {
  lowStockCount!: number;
  outOfStockCount!: number;
  overdueCustomerCreditCount!: number;
  unpaidSupplierPurchasesCount!: number;
  draftInvoicesCount!: number;
}

export class DashboardRecentInvoiceDto {
  id!: string;
  invoiceNumber!: string;
  customerName!: string | null;
  total!: number;
  status!: string;
  createdAt!: string;
}

export class DashboardTopProductDto {
  productId!: string;
  name!: string;
  unitsSold!: number;
  revenue!: number;
}

export class DashboardSummaryDto {
  range!: DashboardRangeDto;
  sales!: DashboardSalesDto;
  cashVsCredit!: DashboardCashVsCreditDto;
  receivables!: DashboardReceivablesDto;
  payables!: DashboardPayablesDto;
  salesTrend!: DashboardSalesTrendPointDto[];
  needsAttention!: DashboardNeedsAttentionDto;
  recentInvoices!: DashboardRecentInvoiceDto[];
  topProducts!: DashboardTopProductDto[];
}
