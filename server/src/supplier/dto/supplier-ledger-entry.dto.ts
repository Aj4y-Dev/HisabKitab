// Response shape for GET .../suppliers/:supplierId/ledger (backend-gaps.md
// #4) — same paginated shape as the customer khata ledger. `type` is
// lowercased from the real SupplierTransactionType ('purchase' | 'payment'
// | 'adjustment' — the gap doc's draft only listed the first two before
// ADJUSTMENT existed). `reference` falls back to the linked purchase id
// (truncated) since Purchase has no human-readable purchase number today.
export class SupplierLedgerEntryDto {
  id!: string;
  date!: string;
  type!: 'purchase' | 'payment' | 'adjustment';
  reference!: string;
  debit!: number;
  credit!: number;
  runningBalance!: number;
}
