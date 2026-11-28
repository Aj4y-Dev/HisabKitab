# HisabKitab Backend — Feature Inventory

What the backend already does, module by module. Short bullets only, verified against the actual service code (not from memory).

## Auth
- Multi-step signup: register → email OTP verify → choose plan → set password → account active
- Login by email or phone + password
- Access token + refresh token (refresh token stored hashed, rotated on every refresh)
- Password reset via emailed token (hashed, 15-minute expiry)
- Resend OTP (blocked while a current OTP is still valid)
- Logout clears the stored refresh token
- `isSuperadmin` / `isModerator` flags exist on the user record (platform-level, not business-level)

## Businesses
- A business is owned by one account
- CRUD + a separate status field (ACTIVE / INACTIVE / SUSPENDED)

## Staff & Permissions
- Invite a staff member to a business (status INVITED → ACTIVE once linked to a real user account)
- Free-text role per staff member (not a fixed enum)
- Per-staff resource:action permission grants, with bulk upsert for a permissions-matrix UI
- `hasPermission()` check helper exists for use in a guard

## Product / Category / Stock
- Products belong to a business, optional category, SKU unique per business
- Low-stock listing (current stock ≤ minimum stock)
- All stock changes (in / out / adjustment) are ledgered — each change writes a stock-transaction row with before/after quantity

## Customer
- Per-customer running totals: total purchases, total credit, total payments, outstanding balance
- Cash sale, credit sale, and payment-against-credit all update those totals

## Khata Entry (customer ledger)
- Entry types: credit sale, payment, refund, manual adjustment
- Each entry recomputes the customer's balance and stores the resulting balance on the entry itself (running ledger, not just a total)

## Invoice / Invoice Item
- Line-item price and tax always come from the product's current price, not from the client
- Selling an item deducts stock in the same transaction as creating the invoice
- Paying by credit posts a matching khata credit-sale entry
- Status lifecycle: Draft → Issued → Partially Paid / Paid, or Cancelled
- Cancelling an invoice returns the stock and reverses the khata entry
- Report: per-product units sold + revenue over a date range

## Purchase / Purchase Item / Supplier
- Purchase lifecycle: Ordered → Received (stock added) → Cancelled (stock reversed if it had been received)
- Supplier ledger: purchase, payment, and manual-adjustment entries, with a running outstanding balance
- Purchase payments track amount paid and compute Partial/Paid status automatically
- Report: average cost per product across purchase history

## Subscription
- One subscription per account
- Plans: Free / Basic / Pro / Enterprise; billing: Monthly / Yearly
- Status: Trial / Active / Expired / Cancelled
- A 14-day trial auto-creation helper exists in the service, but nothing in signup currently calls it

## Expense (business)
- Business expenses with a category and date
- Report: category-wise totals over a date range

## Audit Logs
- One generic log-write path used for both business and family "workspaces"
- Records actor, action, entity type/id, IP, device
- Paginated query with filters (actor, action, entity, date range)
- Per-entity history lookup

## Families / Family Members
- A family is a household workspace owned by an account, with a privacy-mode setting
- Family members are people inside that family (e.g. parent, child)

## Family Income / Family Expense
- Per-member income and expense records
- Family expense supports splitting a cost across multiple members
- Reports: per-member income totals, per-category expense totals (both date-ranged)

## Budget
- A spending limit for a family, optionally scoped to one category and/or one member, over a date window
- Progress (spent / remaining / % used) is computed live from matching family-expense rows, not stored

## Bill
- Recurring (weekly/monthly/quarterly/yearly) or one-time household bills
- Marking a recurring bill paid automatically rolls it to its next due date; one-time bills just become paid
- An "overdue sweep" function exists but isn't wired to run on a schedule yet

## Loan
- Tracks principal and remaining balance per family loan
- Recording a payment reduces the remaining balance, auto-closes the loan at zero, and advances the due date by a month

## Savings Goal / Goal Contribution
- A family savings goal with a running current balance
- Each contribution atomically updates the goal's balance; removing a contribution reverses it
- Goal has its own status, updatable separately from the rest of the goal

## Allowance
- A parent → child allowance record
- Both parent and child must belong to the same family and must be different people
