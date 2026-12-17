# API contract summary (tenant API)

Every tenant-facing endpoint (everything except `/api/admin/v1/**`,
which has its own surface documented separately in
`admin-backend-gaps.md`), grouped by module. For each route:

- **Auth** — `Bearer` (protected by the global `JwtAuthGuard` unless
  marked `@Public()`) or `Public`.
- **Permission** — the exact `@RequiresPermission('resource',
  'action')` catalog entry checked by `PermissionGuard`, or `—` if
  none. See `src/permissions/permission-catalog.ts` for the full
  catalog and `GET /permissions/catalog` for its public listing.
- **Entitlement/Feature** — `@RequiresEntitlement(ResourceType.X)`
  (a plan's numeric resource limit) and/or `@RequiresFeature(
  FeatureKey.X)` (a plan's on/off feature flag), checked against the
  **workspace owner's** plan when `:businessId`/`:familyId`/`:goalId`
  is in the route, else the caller's own. `—` if neither applies.
  Class-level decorators that apply to every route in a module are
  named once under that module's "Guards" line instead of repeated on
  every row.
- **Request/Response DTO** — the real class name bound via
  `@Body()`/`@Query()`, and the real class (or TypeORM entity) the
  response is typed as. `void` means the route returns `204 No
  Content`. `paginated(X)` means the shared `{ data: X[]; meta: {
  page, limit, total } }` envelope (`ApiPaginatedResponse`).
- **Notes** — role restrictions (`@RequireBusinessRole(...)`),
  family-privacy filtering (`@FamilyPrivacyResource(...)` — see
  `src/common/access-control/family-privacy.util.ts` for exactly what
  each resource key does for a child vs. adult viewer), or anything
  else access-control-relevant.

Every route's full request/response schema (including nested field
names and types) is in the generated OpenAPI spec at `/api/docs-json`
(Swagger UI at `/api/docs`) — this document is the access-control and
DTO-naming map on top of that, not a replacement for it. Verified
complete by `test/openapi-response-schemas.e2e-spec.ts` (every tenant
operation here has a real, non-empty response schema — see
`client/docs/backend-gaps.md` #10/#11).

---

## Auth

Base path: `auth`
Guards: Global `JwtAuthGuard` (every route protected unless `@Public()`); `@Throttle` 5 req/min class-wide (brute-force/OTP-guessing protection).

| Method | Path | Auth | Permission | Entitlement/Feature | Request DTO | Response DTO | Notes |
|---|---|---|---|---|---|---|---|
| POST | /auth/register | Public | — | — | `RegisterDto` | `RegistrationStepResponseDto` | |
| POST | /auth/login | Public | — | — | `LoginDto` | `{ accessToken, user }` (inline; also sets `refreshToken` httpOnly cookie) | |
| POST | /auth/verify-otp | Public | — | — | `VerifyOtpDto` | `RegistrationStepResponseDto` | |
| POST | /auth/choose-plan | Public | — | — | `ChoosePlanDto` | `RegistrationStepResponseDto` | |
| POST | /auth/set-password | Public | — | — | `SetPasswordDto` | `{ accessToken, user }` (inline; sets refresh cookie) | |
| POST | /auth/refresh | Public (cookie auth) | — | — | — (refresh token read from cookie) | `RefreshResponseDto` | `RefreshTokenGuard`; `@ApiCookieAuth('refreshToken')` |
| POST | /auth/forgot-password | Public | — | — | `ForgetPasswordDto` | `MessageResponseDto` | |
| POST | /auth/reset-password | Public | — | — | `UpdatePasswordDto` | `MessageResponseDto` | |
| POST | /auth/resend-otp | Public | — | — | `ResendOtpDto` | `RegistrationStepResponseDto` | |
| POST | /auth/change-password | Bearer | — | — | `ChangePasswordDto` | `MessageResponseDto` | Revokes every other session |
| POST | /auth/logout | Bearer | — | — | — | `MessageResponseDto` | Clears refresh cookie |
| GET | /auth/sessions | Bearer | — | — | — | `AccountSessionDto[]` | |
| DELETE | /auth/sessions/:id | Bearer | — | — | — | `MessageResponseDto` | 400 if revoking the caller's own current session |
| POST | /auth/delete-account | Bearer | — | — | `DeleteAccountDto` | `MessageResponseDto` | Starts 30-day grace period, suspends owned workspaces, revokes all sessions |
| GET | /auth/security-events | Bearer | — | — | `SecurityEventQueryDto` (query) | `paginated(SecurityEventDto)` | Own account only |

## Businesses

Base path: `businesses`
Guards: `JwtAuthGuard` (global). `BusinessAccessGuard` only on `:businessId/leave` (needs the param name `businessId`, not `id`).

| Method | Path | Auth | Permission | Entitlement/Feature | Request DTO | Response DTO | Notes |
|---|---|---|---|---|---|---|---|
| POST | /businesses | Bearer | — | `ResourceType.BUSINESS` | `CreateBusinessDto` | `Business` | 403 `PLAN_LIMIT_REACHED` if over plan limit |
| GET | /businesses | Bearer | — | — | — | `BusinessWithMyRoleDto[]` | Includes owned + active-staff-member businesses |
| GET | /businesses/:id | Bearer | — | — | — | `Business` | |
| PATCH | /businesses/:id | Bearer | — | — | `UpdateBusinessDto` | `Business` | |
| DELETE | /businesses/:id | Bearer | — | — | — | `void` | |
| POST | /businesses/:businessId/leave | Bearer | — | — | — | `void` | `BusinessAccessGuard`; 400 if the owner tries to leave |

## Families

Base path: `families`
Guards: `JwtAuthGuard` (global); class-level `FeatureGuard`. `@RequiresFeature(FeatureKey.FAMILY_MODULE)` is per-method (not class-level) deliberately — `findAll()`/`leave()` are reachable by non-owner members with no subscription of their own, so they skip the feature check; `create/findOne/update/remove` keep it since the caller IS the owner there. `FamilyAccessGuard` only on `:familyId/leave`.

| Method | Path | Auth | Permission | Entitlement/Feature | Request DTO | Response DTO | Notes |
|---|---|---|---|---|---|---|---|
| POST | /families | Bearer | — | `FeatureKey.FAMILY_MODULE`, `ResourceType.FAMILY` | `CreateFamilyDto` | `Family` | 403 `FEATURE_NOT_IN_PLAN` or `PLAN_LIMIT_REACHED` |
| GET | /families | Bearer | — | — | — | `FamilyWithMyRoleDto[]` | Includes owned + linked-member families |
| GET | /families/:id | Bearer | — | `FeatureKey.FAMILY_MODULE` | — | `Family` | |
| PATCH | /families/:id | Bearer | — | `FeatureKey.FAMILY_MODULE` | `UpdateFamilyDto` | `Family` | |
| DELETE | /families/:id | Bearer | — | `FeatureKey.FAMILY_MODULE` | — | `void` | |
| POST | /families/:familyId/leave | Bearer | — | — | — | `void` | `FamilyAccessGuard`, `@AllowChildWrite()`; 400 if owner or the family's only admin |

## Staff

Base path: `businesses/:businessId/staff`
Guards: `BusinessAccessGuard` (class-level — confirms caller owns/manages `:businessId`).

| Method | Path | Auth | Permission | Entitlement/Feature | Request DTO | Response DTO | Notes |
|---|---|---|---|---|---|---|---|
| POST | /businesses/:businessId/staff | Bearer | `staff:create` | `ResourceType.STAFF` | `CreateStaffDto` | `Staff` | |
| POST | /businesses/:businessId/staff/invite | Bearer | `staff:create` | `ResourceType.STAFF` | `InviteStaffDto` | `StaffInviteCreatedDto` | 400 if neither email nor phone given |
| POST | /businesses/:businessId/staff/:id/invite/resend | Bearer | `staff:edit` | — | — | `StaffInviteCreatedDto` | 400 if already accepted or no email on file |
| GET | /businesses/:businessId/staff | Bearer | `staff:view` | — | — | `Staff[]` | |
| GET | /businesses/:businessId/staff/:id | Bearer | `staff:view` | — | — | `Staff` | |
| PATCH | /businesses/:businessId/staff/:id | Bearer | `staff:edit` | — | `UpdateStaffDto` | `Staff` | |
| DELETE | /businesses/:businessId/staff/:id | Bearer | `staff:delete` | — | — | `void` | |

## Permissions

Three controllers under the "Permissions" tag.

### `PermissionController` — base path `staff/:staffId/permissions`
Guards: `StaffAccessGuard` + `BusinessRoleGuard`, `@RequireBusinessRole('OWNER')` — **every route OWNER-only**, deliberately not delegable via any `@RequiresPermission` grant (editing permissions is itself the privilege-escalation path these guards close; no staff member can ever reach this controller, even with a `staff:edit` grant).

| Method | Path | Auth | Permission | Entitlement/Feature | Request DTO | Response DTO | Notes |
|---|---|---|---|---|---|---|---|
| POST | /staff/:staffId/permissions | Bearer | — | — | `CreatePermissionDto` | `Permission` | OWNER only |
| POST | /staff/:staffId/permissions/bulk | Bearer | — | — | `BulkUpsertPermissionDto` | `Permission[]` | OWNER only |
| GET | /staff/:staffId/permissions | Bearer | — | — | — | `Permission[]` | OWNER only |
| PATCH | /staff/:staffId/permissions/:id | Bearer | — | — | `UpdatePermissionDto` | `Permission` | OWNER only |
| DELETE | /staff/:staffId/permissions/:id | Bearer | — | — | — | `void` | OWNER only |
| PUT | /staff/:staffId/permissions | Bearer | — | — | `ReplacePermissionsDto` | `Permission[]` | OWNER only; full grant-list replace; 400 on unknown resource:action; writes audit log with before/after |
| POST | /staff/:staffId/permissions/reset-to-role-defaults | Bearer | — | — | — | `Permission[]` | OWNER only; 400 if the staff member's role has no known preset |

### `MePermissionsController` — base path `me/permissions`

| Method | Path | Auth | Permission | Entitlement/Feature | Request DTO | Response DTO | Notes |
|---|---|---|---|---|---|---|---|
| GET | /me/permissions | Bearer | — | — | `MePermissionsQueryDto` (query: `businessId`) | `Record<string, string[]>` (dynamic resourceKey→actions map) | OWNER gets every catalog resource:action |

### `PermissionCatalogController` — base path `permissions`

| Method | Path | Auth | Permission | Entitlement/Feature | Request DTO | Response DTO | Notes |
|---|---|---|---|---|---|---|---|
| GET | /permissions/catalog | Public | — | — | — | `PermissionCatalogResponseDto` | No auth required |

## Family Members

Base path: `families/:familyId/members`
Guards: class-level `@RequiresFeature(FeatureKey.FAMILY_MODULE)`; `FamilyAccessGuard` + `FeatureGuard`.

| Method | Path | Auth | Permission | Entitlement/Feature | Request DTO | Response DTO | Notes |
|---|---|---|---|---|---|---|---|
| POST | /families/:familyId/members | Bearer | — | `FeatureKey.FAMILY_MODULE` | `CreateFamilyMemberDto` | `FamilyMember` | |
| GET | /families/:familyId/members | Bearer | — | `FeatureKey.FAMILY_MODULE` | — | `FamilyMember[]` | `@FamilyPrivacyResource('member')` — privacy-filtered by `FamilyPrivacyInterceptor` |
| GET | /families/:familyId/members/:id | Bearer | — | `FeatureKey.FAMILY_MODULE` | — | `FamilyMember` | `@FamilyPrivacyResource('member')` |
| PATCH | /families/:familyId/members/:id | Bearer | — | `FeatureKey.FAMILY_MODULE` | `UpdateFamilyMemberDto` | `FamilyMember` | |
| DELETE | /families/:familyId/members/:id | Bearer | — | `FeatureKey.FAMILY_MODULE` | — | `void` | |
| POST | /families/:familyId/members/:id/invite | Bearer | — | `FeatureKey.FAMILY_MODULE` | — | `MessageResponseDto` | "Invite to link account"; 400 if already has an account or no email/phone on file |

## Invites

Base path: `invite`
Guards: none class-level (mixed public/authenticated per route) — a single unified token flow for both staff invites and family-member "invite to link account".

| Method | Path | Auth | Permission | Entitlement/Feature | Request DTO | Response DTO | Notes |
|---|---|---|---|---|---|---|---|
| GET | /invite/:token | Public | — | — | — | `InviteDetailsDto` | Resolves token to workspace/role/inviter context |
| POST | /invite/:token/accept | Bearer | — | — | — | `InviteAcceptedDto` | 403 `WRONG_IDENTITY`, 409 `ALREADY_MEMBER` |
| POST | /invite/:token/decline | Public | — | — | — | `MessageResponseDto` | |

## Search

Base path: (mixed — `businesses/:businessId/search` and `families/:familyId/search`)
Guards: class-level `BusinessAccessGuard` + `FamilyAccessGuard` (dual, each a no-op when its own route param is absent) + `FeatureGuard`.

| Method | Path | Auth | Permission | Entitlement/Feature | Request DTO | Response DTO | Notes |
|---|---|---|---|---|---|---|---|
| GET | /businesses/:businessId/search | Bearer | — | — | `SearchQueryDto` (query: `q`) | `SearchResultsDto` | Products/customers/invoices/suppliers/purchases |
| GET | /families/:familyId/search | Bearer | — | `FeatureKey.FAMILY_MODULE` | `SearchQueryDto` (query: `q`) | `SearchResultsDto` | Privacy-filtered per family-privacy rules (child never gets income/loan/bill results) |

## Products

Base path: `businesses/:businessId/products`
Guards: `BusinessAccessGuard` (class-level — caller must own/manage `:businessId`)

| Method | Path | Auth | Permission | Entitlement/Feature | Request DTO | Response DTO | Notes |
|---|---|---|---|---|---|---|---|
| POST | /businesses/:businessId/products | Bearer | `products:create` | `ResourceType.PRODUCT` | `CreateProductDto` | `Product` | 409 if SKU already exists |
| GET | /businesses/:businessId/products | Bearer | `products:view` | — | `ProductQueryDto` (query) | `paginated(Product)` | `?lowStock=true` switches to low-stock list (same response shape) |
| GET | /businesses/:businessId/products/:id | Bearer | `products:view` | — | — | `Product` | |
| PATCH | /businesses/:businessId/products/:id | Bearer | `products:edit` | — | `UpdateProductDto` | `Product` | 409 if SKU collision |
| DELETE | /businesses/:businessId/products/:id | Bearer | `products:delete` | — | — | `void` | 409 if product has stock/invoice/purchase history — deactivate instead |

## Categories

Base path: `businesses/:businessId/categories`
Guards: `BusinessAccessGuard` (class-level)

| Method | Path | Auth | Permission | Entitlement/Feature | Request DTO | Response DTO | Notes |
|---|---|---|---|---|---|---|---|
| POST | /businesses/:businessId/categories | Bearer | `categories:create` | — | `CreateCategoryDto` | `Category` | |
| GET | /businesses/:businessId/categories | Bearer | `categories:view` | — | `CategoryQueryDto` (query) | `paginated(Category)`, or plain `Category[]` when `?tree=true` | Tree view is unpaginated (bounded size) |
| GET | /businesses/:businessId/categories/:id | Bearer | `categories:view` | — | — | `Category` | |
| PATCH | /businesses/:businessId/categories/:id | Bearer | `categories:edit` | — | `UpdateCategoryDto` | `Category` | 400 on invalid parent (self/cycle/not found) |
| DELETE | /businesses/:businessId/categories/:id | Bearer | `categories:delete` | — | — | `void` | |

## Customers

Base path: `businesses/:businessId/customers`
Guards: `BusinessAccessGuard` (class-level)

| Method | Path | Auth | Permission | Entitlement/Feature | Request DTO | Response DTO | Notes |
|---|---|---|---|---|---|---|---|
| POST | /businesses/:businessId/customers | Bearer | `customers:create` | — | `CreateCustomerDto` | `Customer` | |
| GET | /businesses/:businessId/customers | Bearer | `customers:view` | — | — | `Customer[]` | Not paginated (documented as intentional, backend-gaps.md #12) |
| GET | /businesses/:businessId/customers/:id | Bearer | `customers:view` | — | — | `Customer` | |
| PATCH | /businesses/:businessId/customers/:id | Bearer | `customers:edit` | — | `UpdateCustomerDto` | `Customer` | |
| DELETE | /businesses/:businessId/customers/:id | Bearer | `customers:delete` | — | — | `void` | |
| POST | /businesses/:businessId/customers/:id/purchases | Bearer | `customers:edit` | — | `RecordTransactionDto` | `void` | Records a cash purchase against the customer's ledger |
| POST | /businesses/:businessId/customers/:id/credit-purchases | Bearer | `customers:edit` | — | `RecordTransactionDto` | `void` | Records a credit purchase |
| POST | /businesses/:businessId/customers/:id/payments | Bearer | `customers:edit` | — | `RecordTransactionDto` | `void` | Records a payment against the customer's balance |

## Suppliers

Base path: `businesses/:businessId/suppliers`
Guards: `BusinessAccessGuard` (class-level)

| Method | Path | Auth | Permission | Entitlement/Feature | Request DTO | Response DTO | Notes |
|---|---|---|---|---|---|---|---|
| POST | /businesses/:businessId/suppliers | Bearer | `suppliers:create` | — | `CreateSupplierDto` | `Supplier` | |
| GET | /businesses/:businessId/suppliers | Bearer | `suppliers:view` | — | `PaginationQueryDto` (query) | `paginated(Supplier)` | |
| GET | /businesses/:businessId/suppliers/:id | Bearer | `suppliers:view` | — | — | `Supplier` | |
| GET | /businesses/:businessId/suppliers/:id/ledger | Bearer | `suppliers:view` | — | `PaginationQueryDto` (query) | `paginated(SupplierLedgerEntryDto)` | |
| PATCH | /businesses/:businessId/suppliers/:id | Bearer | `suppliers:edit` | — | `UpdateSupplierDto` | `Supplier` | |
| DELETE | /businesses/:businessId/suppliers/:id | Bearer | `suppliers:delete` | — | — | `void` | |
| POST | /businesses/:businessId/suppliers/:id/adjustment | Bearer | `suppliers:edit` | — | `RecordSupplierAdjustmentDto` | `void` | **OWNER/ADMIN business role only** (`BusinessRoleGuard`); 400 if amount is zero |

## Invoices

Base path: `businesses/:businessId/invoices`
Guards: `BusinessAccessGuard` (class-level)

| Method | Path | Auth | Permission | Entitlement/Feature | Request DTO | Response DTO | Notes |
|---|---|---|---|---|---|---|---|
| POST | /businesses/:businessId/invoices | Bearer | `invoices:create` | `ResourceType.INVOICE_MONTHLY` | `CreateInvoiceDto` | `Invoice` | Prices/tax/totals computed server-side; stock deducted per line; CREDIT invoices write a khata entry — all in one transaction. 400 on no customer for CREDIT/insufficient stock/bad discount; 409 on invoice-number collision (retry) |
| GET | /businesses/:businessId/invoices | Bearer | `invoices:view` | — | `InvoiceQueryDto` (query) | `paginated(Invoice)` | |
| GET | /businesses/:businessId/invoices/:id | Bearer | `invoices:view` | — | — | `Invoice` | |
| PATCH | /businesses/:businessId/invoices/:id/status | Bearer | `invoices:edit` | — | `UpdateInvoiceStatusDto` | `Invoice` | Lifecycle-restricted transitions; cancelling restocks every line and reverses any unpaid khata balance, all in one transaction. 400 on invalid transition |

## Invoice Items

Base path: `businesses/:businessId` (nested under `invoices/:invoiceId/items` and `reports/product-sales`)
Guards: `BusinessAccessGuard` (class-level)

| Method | Path | Auth | Permission | Entitlement/Feature | Request DTO | Response DTO | Notes |
|---|---|---|---|---|---|---|---|
| GET | /businesses/:businessId/invoices/:invoiceId/items | Bearer | `invoices:view` | — | — | `InvoiceItem[]` | |
| GET | /businesses/:businessId/reports/product-sales | Bearer | `reports:view` | `FeatureKey.REPORTS` | `from`/`to` (query strings) | `ProductSalesSummaryRowDto[]` | 400 on invalid from/to |

## Purchases

Base path: `businesses/:businessId/purchases`
Guards: `BusinessAccessGuard` (class-level)

| Method | Path | Auth | Permission | Entitlement/Feature | Request DTO | Response DTO | Notes |
|---|---|---|---|---|---|---|---|
| POST | /businesses/:businessId/purchases | Bearer | `purchases:create` | — | `CreatePurchaseDto` | `Purchase` | 400 if discount exceeds subtotal+tax, or initial payment exceeds total |
| GET | /businesses/:businessId/purchases | Bearer | `purchases:view` | — | `PurchaseQueryDto` (query) | `paginated(Purchase)` | |
| GET | /businesses/:businessId/purchases/:id | Bearer | `purchases:view` | — | — | `Purchase` | |
| PATCH | /businesses/:businessId/purchases/:id/status | Bearer | `purchases:edit` | — | `UpdatePurchaseStatusDto` | `Purchase` | 400 on invalid status transition |
| POST | /businesses/:businessId/purchases/:id/payments | Bearer | `purchases:edit` | — | `RecordPurchasePaymentDto` | `Purchase` | 400 if already fully paid or payment exceeds remaining balance |

## Purchase Items

Base path: `businesses/:businessId` (nested under `purchases/:purchaseId/items` and `reports/product-costs`)
Guards: `BusinessAccessGuard` (class-level)

| Method | Path | Auth | Permission | Entitlement/Feature | Request DTO | Response DTO | Notes |
|---|---|---|---|---|---|---|---|
| GET | /businesses/:businessId/purchases/:purchaseId/items | Bearer | `purchases:view` | — | — | `PurchaseItem[]` | |
| GET | /businesses/:businessId/reports/product-costs | Bearer | `reports:view` | `FeatureKey.REPORTS` | — | `ProductCostSummaryRowDto[]` | **OWNER/ADMIN business role only** (`BusinessRoleGuard`) — average-cost data is margin-sensitive |

## Stock Transactions

Base path: `businesses/:businessId/products/:productId/stock-transactions` (per-product) and `businesses/:businessId/stock-transactions` (flat, cross-product)
Guards: `BusinessAccessGuard` (class-level, both controllers)

| Method | Path | Auth | Permission | Entitlement/Feature | Request DTO | Response DTO | Notes |
|---|---|---|---|---|---|---|---|
| GET | /businesses/:businessId/products/:productId/stock-transactions | Bearer | `stock:view` | — | `PaginationQueryDto` (query) | `paginated(StockTransaction)` | |
| POST | /businesses/:businessId/products/:productId/stock-transactions/stock-in | Bearer | `stock:create` | — | `RecordStockDto` | `StockTransaction` | 400 if quantity not positive |
| POST | /businesses/:businessId/products/:productId/stock-transactions/stock-out | Bearer | `stock:create` | — | `RecordStockDto` | `StockTransaction` | 400 if quantity not positive or insufficient stock |
| POST | /businesses/:businessId/products/:productId/stock-transactions/adjustment | Bearer | `stock:create` | — | `RecordStockAdjustmentDto` | `StockTransaction` | 400 if quantity is zero |
| GET | /businesses/:businessId/stock-transactions | Bearer | `stock:view` | — | `StockTransactionQueryDto` (query) | `paginated(FlatStockTransactionDto)` | Flat, cross-product version of the per-product list (backend-gaps.md #5); same underlying service/entity |

## Khata Entries

Base path: `businesses/:businessId/customers/:customerId/khata`
Guards: `BusinessAccessGuard` (class-level)

| Method | Path | Auth | Permission | Entitlement/Feature | Request DTO | Response DTO | Notes |
|---|---|---|---|---|---|---|---|
| GET | /businesses/:businessId/customers/:customerId/khata | Bearer | `khata:view` | — | `PaginationQueryDto` (query) | `paginated(KhataEntry)` | |
| POST | /businesses/:businessId/customers/:customerId/khata/credit-sale | Bearer | `khata:create` | — | `RecordEntryDto` | `KhataEntry` | |
| POST | /businesses/:businessId/customers/:customerId/khata/payment | Bearer | `khata:create` | — | `RecordEntryDto` | `KhataEntry` | 400 if `referenceId` resolves to a cancelled/draft/already-fully-paid invoice, or amount exceeds what's due |
| POST | /businesses/:businessId/customers/:customerId/khata/refund | Bearer | `khata:create` | — | `RecordEntryDto` | `KhataEntry` | |
| POST | /businesses/:businessId/customers/:customerId/khata/adjustment | Bearer | `khata:create` | — | `RecordAdjustmentDto` | `KhataEntry` | 400 if adjustment amount is zero |

## Expenses

Base path: `businesses/:businessId/expenses`
Guards: `BusinessAccessGuard` (class-level)

| Method | Path | Auth | Permission | Entitlement/Feature | Request DTO | Response DTO | Notes |
|---|---|---|---|---|---|---|---|
| POST | /businesses/:businessId/expenses | Bearer | — | — | `CreateExpenseDto` | `Expense` | **No permission catalog entry exists for `expenses`** — unlike every sibling module, any caller who passes `BusinessAccessGuard` (owner or any active staff member) can perform every operation below, with no finer-grained gating. Flagged, not fixed in this pass. |
| GET | /businesses/:businessId/expenses | Bearer | — | — | `from`/`to` (query strings) | `Expense[]` | |
| GET | /businesses/:businessId/expenses/summary | Bearer | — | — | `from`/`to` (query strings) | `CategorySummaryRowDto[]` | |
| GET | /businesses/:businessId/expenses/:id | Bearer | — | — | — | `Expense` | |
| PATCH | /businesses/:businessId/expenses/:id | Bearer | — | — | `UpdateExpenseDto` | `Expense` | |
| DELETE | /businesses/:businessId/expenses/:id | Bearer | — | — | — | `void` | |

## Family Income

Base path: `families/:familyId/incomes`
Guards: `FamilyAccessGuard` + class-level `FeatureGuard` requiring `FeatureKey.FAMILY_MODULE`. No `@RequiresPermission` anywhere in the family finance modules below — access is purely role/privacy-based via `FamilyViewer` (admin/adult/child), not the business permission catalog.

| Method | Path | Auth | Permission | Entitlement/Feature | Request DTO | Response DTO | Notes |
|---|---|---|---|---|---|---|---|
| POST | /families/:familyId/incomes | Bearer | — | — | `CreateFamilyIncomeDto` | `FamilyIncome` | |
| GET | /families/:familyId/incomes | Bearer | — | — | `from`/`to` query strings | `FamilyIncome[]` | `@FamilyPrivacyResource('income')` — child gets `[]`; adult sees all rows, another member's `amount` → `null`+`amountHidden:true` under `PRIVATE` mode |
| GET | /families/:familyId/incomes/summary | Bearer | — | `FeatureKey.REPORTS` (additional, method-level) | `from`/`to` query strings | `MemberSummaryRowDto[]` | Per-member totals; child gets `[]`; another member's `total` redacted under `PRIVATE` same as above |
| GET | /families/:familyId/incomes/:id | Bearer | — | — | — | `FamilyIncome` | `@FamilyPrivacyResource('income')` — 404 for a child (filtered to nothing) |
| PATCH | /families/:familyId/incomes/:id | Bearer | — | — | `UpdateFamilyIncomeDto` | `FamilyIncome` | |
| DELETE | /families/:familyId/incomes/:id | Bearer | — | — | — | `void` | |

## Family Expenses

Base path: `families/:familyId/expenses`
Guards: `FamilyAccessGuard` + class-level `FeatureGuard` requiring `FeatureKey.FAMILY_MODULE`.

| Method | Path | Auth | Permission | Entitlement/Feature | Request DTO | Response DTO | Notes |
|---|---|---|---|---|---|---|---|
| POST | /families/:familyId/expenses | Bearer | — | — | `CreateFamilyExpenseDto` | `FamilyExpense` | |
| GET | /families/:familyId/expenses | Bearer | — | — | `from`/`to` query strings | `FamilyExpense[]` | `@FamilyPrivacyResource('expense')` — child gets `[]`; adult sees shared + own only, another member's personal expense rows dropped entirely (not redacted) |
| GET | /families/:familyId/expenses/summary | Bearer | — | `FeatureKey.REPORTS` (additional, method-level) | `from`/`to` query strings | `FamilyCategorySummaryRowDto[]` | Category totals; same shared-or-own row rule as above, child gets `[]` |
| GET | /families/:familyId/expenses/:id | Bearer | — | — | — | `FamilyExpense` | `@FamilyPrivacyResource('expense')` |
| PATCH | /families/:familyId/expenses/:id | Bearer | — | — | `UpdateFamilyExpenseDto` | `FamilyExpense` | |
| DELETE | /families/:familyId/expenses/:id | Bearer | — | — | — | `void` | |

## Budgets

Base path: `families/:familyId/budgets`
Guards: `FamilyAccessGuard` + class-level `FeatureGuard` requiring `FeatureKey.FAMILY_MODULE`.

| Method | Path | Auth | Permission | Entitlement/Feature | Request DTO | Response DTO | Notes |
|---|---|---|---|---|---|---|---|
| POST | /families/:familyId/budgets | Bearer | — | — | `CreateBudgetDto` | `Budget` | |
| GET | /families/:familyId/budgets | Bearer | — | — | — | `Budget[]` | `@FamilyPrivacyResource('budget')` — child gets `[]`; adult sees family-wide (`memberId: null`) + their own scoped budgets |
| GET | /families/:familyId/budgets/:id | Bearer | — | — | — | `Budget` | `@FamilyPrivacyResource('budget')` |
| GET | /families/:familyId/budgets/:id/progress | Bearer | — | — | — | `BudgetProgressDto` | Computed spend-vs-limit; visibility check is manual in the service (not the generic interceptor) — 404 if the budget isn't visible to this viewer, but the `spent` figure itself is always the true total regardless of who's asking |
| PATCH | /families/:familyId/budgets/:id | Bearer | — | — | `UpdateBudgetDto` | `Budget` | |
| DELETE | /families/:familyId/budgets/:id | Bearer | — | — | — | `void` | |

## Bills

Base path: `families/:familyId/bills`
Guards: `FamilyAccessGuard` + class-level `FeatureGuard` requiring `FeatureKey.FAMILY_MODULE`.

| Method | Path | Auth | Permission | Entitlement/Feature | Request DTO | Response DTO | Notes |
|---|---|---|---|---|---|---|---|
| POST | /families/:familyId/bills | Bearer | — | — | `CreateBillDto` | `Bill` | |
| GET | /families/:familyId/bills | Bearer | — | — | — | `Bill[]` | `@FamilyPrivacyResource('bill')` — bills are family-wide by nature (no per-member ownership); visible to admin/adult, entirely empty `[]` for a child |
| GET | /families/:familyId/bills/:id | Bearer | — | — | — | `Bill` | `@FamilyPrivacyResource('bill')` |
| PATCH | /families/:familyId/bills/:id | Bearer | — | — | `UpdateBillDto` | `Bill` | |
| POST | /families/:familyId/bills/:id/mark-paid | Bearer | — | — | `MarkBillPaidDto` | `Bill` | |
| DELETE | /families/:familyId/bills/:id | Bearer | — | — | — | `void` | |

## Loans

Base path: `families/:familyId/loans`
Guards: `FamilyAccessGuard` + class-level `FeatureGuard` requiring `FeatureKey.FAMILY_MODULE`.

| Method | Path | Auth | Permission | Entitlement/Feature | Request DTO | Response DTO | Notes |
|---|---|---|---|---|---|---|---|
| POST | /families/:familyId/loans | Bearer | — | — | `CreateLoanDto` | `Loan` | |
| GET | /families/:familyId/loans | Bearer | — | — | — | `Loan[]` | `@FamilyPrivacyResource('loan')` — child gets `[]`; adult sees only their own loans (`memberId` match), admin sees all |
| GET | /families/:familyId/loans/:id | Bearer | — | — | — | `Loan` | `@FamilyPrivacyResource('loan')` |
| PATCH | /families/:familyId/loans/:id | Bearer | — | — | `UpdateLoanDto` | `Loan` | |
| POST | /families/:familyId/loans/:id/payments | Bearer | — | — | `RecordLoanPaymentDto` | `Loan` | |
| DELETE | /families/:familyId/loans/:id | Bearer | — | — | — | `void` | |

## Savings Goals

Base path: `families/:familyId/savings-goals`
Guards: `FamilyAccessGuard` + class-level `FeatureGuard` requiring `FeatureKey.FAMILY_MODULE`.

| Method | Path | Auth | Permission | Entitlement/Feature | Request DTO | Response DTO | Notes |
|---|---|---|---|---|---|---|---|
| POST | /families/:familyId/savings-goals | Bearer | — | — | `CreateSavingsGoalDto` | `SavingsGoal` | |
| GET | /families/:familyId/savings-goals | Bearer | — | — | — | `SavingsGoal[]` | `@FamilyPrivacyResource('savingsGoal')` — a child sees shared goals (`ownerId: null`) + their own only; admin/adult see everything |
| GET | /families/:familyId/savings-goals/:id | Bearer | — | — | — | `SavingsGoal & { contributions: [] }` for a child, `SavingsGoal` otherwise | `@FamilyPrivacyResource('savingsGoal')` 404s a goal the viewer can't see at all; on top of that, the handler blanks the embedded `contributions` array for a child viewer even on a visible (shared) goal — a contribution reveals one member's amount/date |
| PATCH | /families/:familyId/savings-goals/:id | Bearer | — | — | `UpdateSavingsGoalDto` | `SavingsGoal` | |
| PATCH | /families/:familyId/savings-goals/:id/status | Bearer | — | — | `UpdateSavingsGoalStatusDto` | `SavingsGoal` | |
| DELETE | /families/:familyId/savings-goals/:id | Bearer | — | — | — | `void` | |

## Goal Contributions

Base path: `goals/:goalId/contributions`
Guards: `GoalAccessGuard` (not `FamilyAccessGuard` — resolves `:goalId` to its family/viewer directly; 404s outright if the goal itself isn't visible to this viewer) + class-level `FeatureGuard` requiring `FeatureKey.FAMILY_MODULE`.

| Method | Path | Auth | Permission | Entitlement/Feature | Request DTO | Response DTO | Notes |
|---|---|---|---|---|---|---|---|
| GET | /goals/:goalId/contributions | Bearer | — | — | — | `GoalContribution[]` | `@FamilyPrivacyResource('goalContribution')` — a child gets `[]` even on an otherwise-visible shared goal (reveals one member's amount/date); admin/adult see all contributions on a goal they can already see |
| POST | /goals/:goalId/contributions | Bearer | — | — | `CreateGoalContributionDto` | `GoalContribution` | |
| DELETE | /goals/:goalId/contributions/:id | Bearer | — | — | — | `void` | |

## Allowances

Base path: `families/:familyId/allowances`
Guards: `FamilyAccessGuard` + class-level `FeatureGuard` requiring `FeatureKey.FAMILY_MODULE`.

| Method | Path | Auth | Permission | Entitlement/Feature | Request DTO | Response DTO | Notes |
|---|---|---|---|---|---|---|---|
| POST | /families/:familyId/allowances | Bearer | — | — | `CreateAllowanceDto` | `Allowance` | |
| GET | /families/:familyId/allowances | Bearer | — | — | — | `Allowance[]` | `@FamilyPrivacyResource('allowance')` — a child sees only their own allowance (`childId` match); admin/adult see all |
| GET | /families/:familyId/allowances/:id | Bearer | — | — | — | `Allowance` | `@FamilyPrivacyResource('allowance')` |
| PATCH | /families/:familyId/allowances/:id | Bearer | — | — | `UpdateAllowanceDto` | `Allowance` | |
| DELETE | /families/:familyId/allowances/:id | Bearer | — | — | — | `void` | |

## Subscription & Billing

Base path: `subscriptions` (plural — platform-admin-only CRUD) and `subscription` (singular — self-service billing: checkout, payments, downgrade, me)
Guards: `subscriptions/*` protected by global `JwtAuthGuard`; `create`/`upgrade` additionally require `PlatformAdminGuard`. `subscription/*` (singular) protected by global `JwtAuthGuard` only.

| Method | Path | Auth | Permission | Entitlement/Feature | Request DTO | Response DTO | Notes |
|---|---|---|---|---|---|---|---|
| GET | /subscriptions | Bearer | — | — | — | `Subscription` | Caller's own subscription |
| POST | /subscriptions | Bearer | — | — | `CreateSubscriptionDto` | `Subscription` | `PlatformAdminGuard` — platform admin only |
| PATCH | /subscriptions/upgrade | Bearer | — | — | `UpdateSubscriptionDto` | `Subscription` | `PlatformAdminGuard` — platform admin only; manual override, real upgrades should come via billing webhook |
| DELETE | /subscriptions | Bearer | — | — | — | `Subscription` | Cancels caller's own subscription |
| GET | /subscription/me | Bearer | — | — | — | `SubscriptionMeResponseDto` | Plan, status, usage vs limits, features map, scheduled downgrade |
| POST | /subscription/checkout | Bearer | — | — | `CreateCheckoutDto` | `CheckoutResponseDto` | Amount always computed server-side |
| POST | /subscription/payments/:id/check-status | Bearer | — | — | — | `CheckStatusResponseDto` | Re-verifies a PENDING/EXPIRED payment with the gateway; 404 if not caller's own |
| GET | /subscription/payments | Bearer | — | — | `PaymentHistoryQueryDto` (query) | `PaginatedPaymentHistoryDto` | Caller's own payment history |
| GET | /subscription/payments/:id | Bearer | — | — | — | `PaymentHistoryEntryDto` | 404 if not caller's own |
| POST | /subscription/downgrade | Bearer | — | — | `ScheduleDowngradeDto` | `ScheduleDowngradeResponseDto` | No payment required; 400 if target plan isn't cheaper |
| POST | /subscription/downgrade/cancel | Bearer | — | — | — | `MessageResponseDto` | 400 if nothing scheduled |
| GET | /payments/callback/esewa | Public | — | — | — (query `orderId`) | `void` (302 redirect) | `@ApiExcludeController()` — browser redirect target, never JSON; redirects to frontend `/billing/success` or `/billing/failed` |
| GET | /payments/callback/khalti | Public | — | — | — (query `orderId`) | `void` (302 redirect) | Same as esewa |

## Plans

Base path: `plans`
Guards: `@Public()` at class level — no auth at all.

| Method | Path | Auth | Permission | Entitlement/Feature | Request DTO | Response DTO | Notes |
|---|---|---|---|---|---|---|---|
| GET | /plans | Public | — | — | — | `PublicPlanDto[]` | Active plans only, cheapest first |

## Notifications

Base path: `notifications`
Guards: none beyond global `JwtAuthGuard` (Bearer).

| Method | Path | Auth | Permission | Entitlement/Feature | Request DTO | Response DTO | Notes |
|---|---|---|---|---|---|---|---|
| GET | /notifications | Bearer | — | — | `QueryNotificationDto` (query) | `paginated(Notification)` | |
| GET | /notifications/unread-count | Bearer | — | — | — | `UnreadCountResponseDto` | |
| PATCH | /notifications/:id/read | Bearer | — | — | — | `MessageResponseDto` | |
| POST | /notifications/read-all | Bearer | — | — | — | `MessageResponseDto` | |

## Reports

Base path: `businesses/:businessId/reports` and `families/:familyId/reports`
Guards: `BusinessAccessGuard`/`FamilyAccessGuard` (dual, no-op per absent param), `BusinessRoleGuard`, class-level `@RequiresFeature(FeatureKey.REPORTS)` (applies to every route below on top of anything else listed).

| Method | Path | Auth | Permission | Entitlement/Feature | Request DTO | Response DTO | Notes |
|---|---|---|---|---|---|---|---|
| GET | /businesses/:businessId/reports/sales-summary | Bearer | `reports:view` | — | `SalesSummaryQueryDto` (query) | `SalesSummaryDto` | |
| GET | /businesses/:businessId/reports/product-performance | Bearer | `reports:view` | — | `ReportsDateRangeDto` (query) | `ProductPerformanceDto` | |
| GET | /businesses/:businessId/reports/profit-estimate | Bearer | `reports:view` | — | `ReportsDateRangeDto` (query) | `ProfitEstimateDto` | **OWNER/ADMIN only** — margin-sensitive, derives from average-cost data |
| GET | /businesses/:businessId/reports/receivables-aging | Bearer | `reports:view` | — | — | `ReceivablesAgingDto` | |
| GET | /businesses/:businessId/reports/payables-by-supplier | Bearer | `reports:view` | — | — | `PayablesBySupplierDto` | |
| GET | /businesses/:businessId/reports/expenses-by-category | Bearer | `reports:view` | — | `ReportsDateRangeDto` (query) | `ExpensesByCategoryDto` | |
| GET | /families/:familyId/reports/monthly-summary | Bearer | — | `FeatureKey.FAMILY_MODULE` (additional) | `ReportsDateRangeDto` (query) | `FamilyMonthlySummaryDto` | Privacy-filtered by viewer/privacyMode |
| GET | /families/:familyId/reports/income | Bearer | — | `FeatureKey.FAMILY_MODULE` (additional) | `ReportsDateRangeDto` (query) | `IncomeReportDto` | Privacy-filtered |
| GET | /families/:familyId/reports/expenses-by-category | Bearer | — | `FeatureKey.FAMILY_MODULE` (additional) | `ReportsDateRangeDto` (query) | `FamilyExpensesByCategoryDto` | Privacy-filtered |
| GET | /families/:familyId/reports/budget-vs-actual | Bearer | — | `FeatureKey.FAMILY_MODULE` (additional) | — | `BudgetVsActualDto` | Privacy-filtered |
| GET | /families/:familyId/reports/debt-overview | Bearer | — | `FeatureKey.FAMILY_MODULE` (additional) | — | `DebtOverviewDto` | Privacy-filtered |

## Dashboards

Base path: `businesses/:businessId/dashboard` and `families/:familyId/dashboard`
Guards: Business dashboard — `BusinessAccessGuard`. Family dashboard — `FamilyAccessGuard`, class-level `@RequiresFeature(FeatureKey.FAMILY_MODULE)`.

| Method | Path | Auth | Permission | Entitlement/Feature | Request DTO | Response DTO | Notes |
|---|---|---|---|---|---|---|---|
| GET | /businesses/:businessId/dashboard | Bearer | `reports:view` | — | `DashboardQueryDto` (query) | `DashboardSummaryDto` | Single aggregate: sales, cash vs credit, trend, receivables/payables, top products |
| GET | /families/:familyId/dashboard | Bearer | — | `FeatureKey.FAMILY_MODULE` (class-level) | `FamilyDashboardQueryDto` (query) | `FamilyDashboardResponseDto` \| `FamilyDashboardChildResponseDto` (oneOf) | Privacy-filtered; a child viewer gets the structurally smaller child DTO (allowance + goals only), not redacted fields |

## Audit Logs

Base path: `businesses/:businessId/audit-logs` and `families/:familyId/audit-logs`
Guards: `BusinessAccessGuard`/`FamilyAccessGuard` (dual, no-op per absent param) at class level.

| Method | Path | Auth | Permission | Entitlement/Feature | Request DTO | Response DTO | Notes |
|---|---|---|---|---|---|---|---|
| GET | /businesses/:businessId/audit-logs | Bearer | — | — | `QueryAuditLogDto` (query) | `paginated(AuditLog)` | `@RequireBusinessRole('OWNER','ADMIN')` — logs reveal what other staff did |
| GET | /families/:familyId/audit-logs | Bearer | — | — | `QueryAuditLogDto` (query) | `paginated(AuditLog)` | Visible to any confirmed family member — no role enum exists on FamilyMember to restrict further |

## Health

Base path: `/` (root)
Guards: `@Public()` — no auth.

| Method | Path | Auth | Permission | Entitlement/Feature | Request DTO | Response DTO | Notes |
|---|---|---|---|---|---|---|---|
| GET | / | Public | — | — | — | `string` | Health check |
