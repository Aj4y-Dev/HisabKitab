# HisabKitab Backend — Progress Tracker

Last updated: 2026-08-30

Stack: NestJS 11 + TypeORM 1.1 + PostgreSQL + `pg`. Auth via `@nestjs/passport` + `passport-jwt`.

---

## ✅ Completed Modules

### Core SME (Business) Domain

| Module              | Entity             | Status   | Notes                                                                                                                                                                                    |
| ------------------- | ------------------ | -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `business`          | `Business`         | ✅ Built | Owned by `User` via `account_id`. Full CRUD.                                                                                                                                             |
| `staff`             | `Staff`            | ✅ Built | Belongs to `Business` + optional `User` link (`account_id` nullable — supports invite-before-signup flow). `StaffStatus` enum: INVITED/ACTIVE/INACTIVE/REMOVED.                          |
| `permission`        | `Permission`       | ✅ Built | Per-staff `resource`/`action`/`granted` rows. `hasPermission()` helper for guard use. Bulk upsert endpoint.                                                                              |
| `customer`          | `Customer`         | ✅ Built | Ledger fields (`totalPurchases`, `totalCredit`, `totalPayments`, `outstanding`) — **now driven by `khata-entry`, not direct increment.**                                                 |
| `supplier`          | `Supplier`         | ✅ Built | Single `outstanding` balance (payables side). Atomic increment/decrement.                                                                                                                |
| `category`          | `Category`         | ✅ Built | Self-referential tree (`parent_id`), cycle-detection on reparenting, `findTree()` for nested picker.                                                                                     |
| `product`           | `Product`          | ✅ Built | SKU unique-per-business (partial index). `currentStock`/`minStock` — **stock changes now go through `stock-transaction`, not direct increment.**                                         |
| `khata-entry`       | `KhataEntry`       | ✅ Built | **The customer ledger.** Pessimistic row-lock pattern, `balanceAfter` snapshot per entry. Supports external `EntityManager` for nesting inside Invoice's transaction.                    |
| `stock-transaction` | `StockTransaction` | ✅ Built | **The inventory ledger.** Same lock pattern as Khata. Types: STOCK_IN, STOCK_OUT, SALE, RETURN, ADJUSTMENT.                                                                              |
| `invoice`           | `Invoice`          | ✅ Built | Server-computed pricing from `Product.sellingPrice`/`taxRate` — client cannot set `unitPrice`. Wraps invoice + items + stock deduction + khata entry (if CREDIT) in **one transaction**. |
| `invoice-item`      | `InvoiceItem`      | ✅ Built | Read-only (no create/update/delete endpoints — written only inside `InvoiceService.create()`). Includes product sales summary report.                                                    |
| `purchase`          | `Purchase`         | ✅ Built | Mirrors Invoice for the supplier side. `status` (order lifecycle) vs `paymentStatus` (paid/unpaid) kept separate.                                                                        |
| `purchase-item`     | `PurchaseItem`     | ✅ Built | Read-only, same reasoning as invoice-item. `unitCost` is client-supplied (not derived) since supplier pricing varies. Includes avg-cost report.                                          |
| `expense`           | `Expense`          | ✅ Built | Business-side operating expenses. Category summary endpoint.                                                                                                                             |

### Family Finance Domain

| Module              | Entity             | Status   | Notes                                                                                                                                                          |
| ------------------- | ------------------ | -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `families`          | `Family`           | ✅ Built | Owned by `User` via `account_id`.                                                                                                                              |
| `family-members`    | `FamilyMember`     | ✅ Built | ⚠️ **Uses flat snake_case columns** (`family_id`, `account_id`) unlike the rest of the codebase — no relation object to `Family`. See Known Issues below.      |
| `savings-goal`      | `SavingsGoal`      | ✅ Built | `current_balance` driven only by `goal-contribution`. Nullable `owner_id` = shared family goal.                                                                |
| `goal-contribution` | `GoalContribution` | ✅ Built | Atomic lock pattern updating `SavingsGoal.currentBalance`. Delete reverses the balance.                                                                        |
| `allowance`         | `Allowance`        | ✅ Built | Two `FamilyMember` FKs (`child_id`, `parent_id`) — recurring rule, not a payout log.                                                                           |
| `family-income`     | `FamilyIncome`     | ✅ Built | Per-member income entries + summary report.                                                                                                                    |
| `family-expense`    | `FamilyExpense`    | ✅ Built | Nullable `member_id` (shared expense) + `shared_with` jsonb (assumed: array of member IDs — **unconfirmed shape**).                                            |
| `budget`            | `Budget`           | ✅ Built | `getProgress()` computes spend live against `family-expense` by category/member/date range (not cached).                                                       |
| `bill`              | `Bill`             | ✅ Built | `markAsPaid()` rolls `next_due` forward by `frequency` for recurring bills. `markOverdueBills()` written but **not yet scheduled** (needs `@nestjs/schedule`). |
| `loan`              | `Loan`             | ✅ Built | Atomic lock on `remaining`. Auto-closes at zero balance.                                                                                                       |

### Cross-Cutting

| Module       | Entity     | Status   | Notes                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| ------------ | ---------- | -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `audit-logs` | `AuditLog` | ✅ Built | Polymorphic (`workspace_type`/`workspace_id`, `entity_type`/`entity_id`) — no FK relations by design. No update/delete endpoints ever. `@Audit()` decorator + `AuditInterceptor` (global) for opt-in auto-logging per route. `request-ip` + `ua-parser-js` wired for real IP/device capture. **Not yet applied to any actual controller routes** — decorator exists, but you're intentionally holding off until all features are done. |

---

## 🏗️ Architecture Patterns Established

These conventions are now consistent across every ledger-style table — worth following for anything new:

1. **Atomic balance updates**: any running total (`outstanding`, `currentStock`, `currentBalance`, `remaining`) is only ever changed via a `dataSource.transaction()` + `pessimistic_write` row lock, never a blind `increment()`/`decrement()` once a snapshot/history value depends on reading the current balance first.
2. **Optional external `EntityManager`**: ledger services (`KhataService`, `StockTransactionService`) accept an optional `manager` param so callers like `InvoiceService` can nest them inside a larger transaction — invoice + stock + ledger either all commit or all roll back together.
3. **Server-computed money fields**: anything a client could exploit by under-reporting (invoice `unitPrice`/`total`) is always derived server-side from the source-of-truth entity, never trusted from the request body.
4. **Decimal transformer**: every `decimal`/`numeric` column uses a shared `ValueTransformer` since `pg` returns them as strings, not numbers.
5. **Read-only line-item tables**: `invoice-item` and `purchase-item` have no write endpoints — they're only created transactionally by their parent service, preventing desync between the item, the ledger, and stock.
6. **Ownership-scoped queries**: every service method takes `businessId`/`familyId` alongside the record `id` and filters on both — never just `findOne({ id })`.

---

## ⚠️ Known Issues / Inconsistencies

- **`FamilyMember` entity uses flat snake_case properties** (`family_id`, `account_id`, `monthly_income`, `joined_at`) instead of the camelCase-with-`name:`-mapping convention used everywhere else (`Business`, `Customer`, `Staff`, etc.). This caused three separate build errors during the family-domain modules. **Not yet fixed** — worth a deliberate cleanup pass once the family domain is feature-complete, since fixing it now would require touching `allowance`, `goal-contribution`, `family-income`, `family-expense`, `budget`, `bill`, `loan`.
- **`Family` entity's actual shape was never independently verified** — assumed to follow the standard convention. Worth a `cat family.entity.ts` check.
- **`family_expenses.shared_with` (jsonb) shape is unconfirmed** — currently assumed to be `string[]` of member IDs, not per-member split amounts. Confirm before building any UI against it.
- **`PermissionController`'s route has no `:businessId` param** (only `:staffId`) — will need adjusting before `@Audit()` can be applied to it correctly.

---

## 🚧 Explicitly Deferred / Not Yet Built

- **Business-ownership guard** — flagged on nearly every module. Right now any authenticated user can hit `/businesses/:businessId/...` for a business they don't own/manage. This is the single highest-priority item before anything goes near production.
- **Payment-history ledgers for `bill` and `loan`** — `markAsPaid`/`recordPayment` update the running state but don't log individual payment events, unlike `khata-entry`/`stock-transaction`. Same table shape would apply if needed.
- **`@nestjs/schedule` + cron wiring** for `BillService.markOverdueBills()` — logic exists, nothing calls it yet.
- **`@Audit()` decorators on actual routes** — deliberately deferred until all features are implemented (per your call). Prioritized shortlist already drafted: staff/permission changes, khata entries, invoice/loan payments, business settings changes.
- **Purchase timing question unresolved**: stock currently increases at `purchase.create()` time. If your real workflow is "order now, stock arrives later," `recordStockIn` calls need to move from `create()` to the `RECEIVED` status transition instead.

---

## 📦 Packages Added This Phase

```bash
pnpm add request-ip ua-parser-js
pnpm add -D @types/request-ip
```

(For audit log IP/device capture — `app.set('trust proxy', 1)` also added to `main.ts` for accurate IPs behind a reverse proxy.)

---

## 🔜 Suggested Next Steps

1. Fix `FamilyMember`'s snake_case inconsistency (or formally decide to leave it and document why).
2. Build the business/family ownership guard — this unblocks safely shipping _everything_ built so far.
3. Confirm `family_expenses.shared_with` shape before any frontend work depends on it.
4. Apply `@Audit()` to the Tier 1/2 routes once ready (staff, permissions, khata, invoices, loan payments).
5. Decide the purchase stock-timing question (order-time vs receive-time).

Now i need to make a Notification real time and then proper error handling and the authentication and authorization part 
