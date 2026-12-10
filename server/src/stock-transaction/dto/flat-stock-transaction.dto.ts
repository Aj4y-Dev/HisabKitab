import { StockTransactionType } from '../entities/stock-transaction.entity';

// Response shape for GET /businesses/:businessId/stock-transactions
// (backend-gaps.md #5) — the flat, cross-product version of the existing
// per-product list. `quantity` is derived (newStock - prevStock) rather
// than taken from the stored column directly, since the stored value is
// always positive while this is documented as signed. `reference` is
// always null — there's no structured invoice/purchase reference id on
// this table today, only a free-text `reason` (which may embed one, e.g.
// "Invoice INV-000012"); `performedBy` is nullable in practice (SALE/
// RETURN transactions, written from the invoice flow, never set it).
export class FlatStockTransactionDto {
  id!: string;
  businessId!: string;
  productId!: string;
  productName!: string;
  type!: StockTransactionType;
  quantity!: number;
  prevStock!: number;
  newStock!: number;
  reason!: string | null;
  reference!: string | null;
  performedBy!: string | null;
  createdAt!: string;
}
