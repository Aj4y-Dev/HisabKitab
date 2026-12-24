# HisabKitab

HisabKitab is a multi-tenant, dual-workspace SaaS platform designed for Nepalese small businesses and households. It combines **business accounting and operations** (inventory, purchasing, transactional invoicing, and informal credit-ledger/`khata` management) with **personal and family finance** (income, expenses, budgets, bills, loans, savings goals, and allowances), supported by subscription billing via **eSewa** and **Khalti**, automated background jobs, and an isolated **platform-admin control panel**.

Currency formatting follows Nepalese Rupees (**NPR**), and user-facing tenant dates support both **AD** and **BS (Bikram Sambat)** calendars.

---

## Table of Contents

1. [Key Capabilities](#key-capabilities)
2. [System Architecture](#system-architecture)
3. [Use Case Diagram](#use-case-diagram)
4. [Detailed Working Mechanisms](#detailed-working-mechanisms)
   - [4.1 Request Guard Pipeline & Dual Identity Model](#41-request-guard-pipeline--dual-identity-model)
   - [4.2 Authorization, RBAC & Family Privacy](#42-authorization-rbac--family-privacy)
   - [4.3 Business Operations: Invoicing, Stock & Khata Ledger](#43-business-operations-invoicing-stock--khata-ledger)
   - [4.4 Onboarding & Unified Invitation Flow](#44-onboarding--unified-invitation-flow)
   - [4.5 Family Finance Workspace](#45-family-finance-workspace)
   - [4.6 Subscription Plans, Entitlements & Payment Lifecycle](#46-subscription-plans-entitlements--payment-lifecycle)
   - [4.7 Scheduled Jobs & Account Purge Lifecycle](#47-scheduled-jobs--account-purge-lifecycle)
   - [4.8 Frontend Architecture, Host Split, Mock Mode & Codegen](#48-frontend-architecture-host-split-mock-mode--codegen)
5. [Engineering & Database Safeguards](#engineering--database-safeguards)
6. [Project Structure](#project-structure)
7. [Prerequisites & Local Setup](#prerequisites--local-setup)
8. [Environment Variables](#environment-variables)
9. [Scripts & Testing](#scripts--testing)
10. [Further Documentation](#further-documentation)

---

## Key Capabilities

| Domain | Capabilities |
| --- | --- |
| **Business Workspace** | Products, categories, customers, suppliers, purchases & supplier payables, stock transactions, transactional invoicing, `khata` credit ledger, expenses, staff management & fine-grained permissions, global search, business reports, activity audit log, and printable views (`/print/**`). |
| **Family Workspace** | Family members (tracked-only or account-linked), income, personal/shared expenses, budgets, bills, loans, savings goals & contributions, allowances, dashboards, family reports, and server-side role-based privacy redaction. |
| **Identity & Billing** | Multi-step OTP registration, multi-device session management, security event log, account self-deletion with 30-day grace period, 4 subscription tiers (`free`, `basic`, `pro`, `enterprise`), live entitlement/feature enforcement, eSewa/Khalti checkout, payment history, and scheduled downgrades. |
| **Platform Admin** | Completely isolated identity with mandatory TOTP MFA, 5-role RBAC (`SUPER_ADMIN`, `SUPPORT`, `BILLING`, `MODERATOR`, `ANALYST`), tenant account & workspace moderation, billing overrides & refunds, plan management, append-only redacted audit logs, admin lifecycle management, and scheduled job inspection/manual triggers. |

---

## System Architecture

The repository consists of two applications:

- **`server/`** — NestJS 11 REST API, TypeORM 1.1, PostgreSQL (Neon-compatible), `@nestjs/schedule` background worker, and Nodemailer SMTP integration.
- **`client/`** — Next.js 16 (App Router) + React 19 + TypeScript application serving the public marketing site, tenant dashboards, chrome-less print layouts, and the platform-admin panel under `/admin/**`.

```mermaid
flowchart LR
    Browser["Browser"] --> Proxy["Next.js Host Router (src/proxy.ts)"]
    Proxy --> TenantUI["Tenant App (/dashboard, /print, /billing)"]
    Proxy --> AdminUI["Admin Panel (/admin/**)"]

    TenantUI -->|"Bearer JWT + httpOnly refreshToken"| GuardPipe["NestJS API: Throttler -> Validation -> JwtAuthGuard -> AccountStatusGuard"]
    AdminUI -->|"Admin Bearer JWT + admin_refresh_token"| AdminPipe["NestJS Admin API (/api/admin/v1/**): IP Allowlist -> AdminJwtGuard -> AdminPermissionGuard"]

    TenantUI -.->|"NEXT_PUBLIC_API_MOCKING=enabled"| MSW["MSW Service Worker + localStorage DB"]
    AdminUI -.->|"NEXT_PUBLIC_API_MOCKING=enabled"| MSW

    GuardPipe --> Domain["Business, Family, Billing & Invite Modules"]
    AdminPipe --> AdminMod["Admin Accounts, Workspaces, Billing, RBAC & Audit Modules"]

    Domain --> PG[("PostgreSQL (UTC)")]
    AdminMod --> PG
    Domain --> SMTP["SMTP Mail Server"]
    Domain --> Gateways["eSewa / Khalti Gateways"]

    Scheduler["SchedulerService (8 Cron Jobs)"] -->|"JobRunnerService + job_locks"| PG
    Scheduler --> Gateways
    Scheduler --> SMTP
```

**Core architectural conventions:**
- **UTC Enforcement:** Both the Node.js process (`process.env.TZ = 'UTC'`) and every PostgreSQL session (`-c timezone=UTC`) force UTC so `timestamptz` columns remain unambiguous across environments.
- **Global Pipes & Throttling:** `ValidationPipe` (`whitelist`, `forbidNonWhitelisted`, `transform`) and `ThrottlerGuard` (default 100 req/min; tightened to 5 req/min on auth endpoints and 5 req/5 min on MFA verification) are registered in `AppModule` so both production and e2e test harnesses run identical request handling.
- **Dual-Origin CORS & OpenAPI:** `FRONTEND_URL` and `ADMIN_FRONTEND_URL` are independently configurable. Swagger exposes two isolated specs: `/api/docs` (tenant API) and `/api/admin/docs` (restricted exclusively to `admin-*` modules). When enabled in production (`SWAGGER_ENABLED=true`), both routes require HTTP Basic Auth (`SWAGGER_USER` / `SWAGGER_PASSWORD`).

---

## Use Case Diagram

```mermaid
flowchart LR
    Guest["Unauthenticated Visitor"]
    Owner["Business Owner / Manager"]
    Staff["Business Staff"]
    FamilyUser["Family Member (Admin / Adult / Child)"]
    Admin["Platform Admin"]
    PayGW["eSewa / Khalti Gateway"]

    subgraph System["HisabKitab Platform"]
        direction TB

        subgraph UC_Auth["Identity & Onboarding"]
            UC_Reg(["Register with Email OTP & Choose Plan"])
            UC_Login(["Login / Refresh / Manage Sessions"])
            UC_Invite(["Accept or Decline Workspace Invite"])
            UC_Delete(["Self-Delete Account (30-Day Grace)"])
        end

        subgraph UC_Biz["Business Operations"]
            UC_Catalog(["Manage Products, Categories & Stock"])
            UC_Party(["Manage Customers & Suppliers"])
            UC_Inv(["Create Transactional Invoices & Print"])
            UC_Khata(["Record Khata Credit Sales & Payments"])
            UC_Purch(["Record Purchases & Supplier Payables"])
            UC_BizRep(["View Business Reports & Global Search"])
            UC_Staff(["Invite Staff & Configure Permissions"])
        end

        subgraph UC_Fam["Family Finance"]
            UC_FamTx(["Track Income, Expenses, Budgets & Bills"])
            UC_FamGoal(["Manage Loans, Allowances & Savings Goals"])
            UC_FamPriv(["View Privacy-Filtered Family Dashboard & Reports"])
        end

        subgraph UC_Bill["Subscriptions & Billing"]
            UC_Checkout(["Checkout Plan Upgrade / Schedule Downgrade"])
            UC_Verify(["Verify Payment Callback & View Receipts"])
        end

        subgraph UC_Adm["Platform Administration (/api/admin/v1)"]
            UC_AdmAuth(["Two-Step Password + TOTP MFA Login"])
            UC_AdmAcc(["Suspend, Restore & Force-Logout Accounts"])
            UC_AdmWs(["Moderate Businesses & Families"])
            UC_AdmBill(["Override Subscriptions, Refund Payments & Manage Plans"])
            UC_AdmSys(["Manage Admins, Inspect Audit Logs & Trigger Jobs"])
        end
    end

    Guest --> UC_Reg
    Guest --> UC_Login
    Guest --> UC_Invite

    Owner --> UC_Catalog
    Owner --> UC_Party
    Owner --> UC_Inv
    Owner --> UC_Khata
    Owner --> UC_Purch
    Owner --> UC_BizRep
    Owner --> UC_Staff
    Owner --> UC_Checkout
    Owner --> UC_Delete

    Staff --> UC_Catalog
    Staff --> UC_Party
    Staff --> UC_Inv
    Staff --> UC_Khata
    Staff --> UC_BizRep

    FamilyUser --> UC_FamTx
    FamilyUser --> UC_FamGoal
    FamilyUser --> UC_FamPriv
    FamilyUser --> UC_Checkout

    Admin --> UC_AdmAuth
    Admin --> UC_AdmAcc
    Admin --> UC_AdmWs
    Admin --> UC_AdmBill
    Admin --> UC_AdmSys

    PayGW --> UC_Verify
    UC_Checkout -.-> PayGW
```

---

## Detailed Working Mechanisms

### 4.1 Request Guard Pipeline & Dual Identity Model

Tenant users and platform administrators are **completely separate identity domains**. A valid JWT from one domain is cryptographically rejected by the other.

| Property | Tenant Identity | Platform Admin Identity |
| --- | --- | --- |
| **Database Tables** | `users`, `account_sessions` | `platform_admins`, `admin_sessions` |
| **JWT Secrets** | `JWT_ACCESS_SECRET` / `JWT_REFRESH_SECRET` | `ADMIN_JWT_ACCESS_SECRET` / `ADMIN_JWT_REFRESH_SECRET` |
| **Access Token Storage (Client)** | `hisabkitab-access-token` (`localStorage`) | `hisabkitab-admin-access-token` (`localStorage`) |
| **Refresh Cookie** | `refreshToken` (`httpOnly`, `SameSite=Lax`, 7d) | `admin_refresh_token` (`httpOnly`, `SameSite=Lax`, 7d) |
| **Route Gate** | Global `JwtAuthGuard` (opt-out via `@Public()` or `@AdminRoute()`) + `AccountStatusGuard` | `@AdminRoute()` + `AdminIpAllowlistGuard` + `AdminJwtGuard` + `AdminPermissionGuard` |
| **MFA & Lockout** | None (email OTP for registration & reset) | Mandatory TOTP MFA (`otplib`, AES-256-GCM at rest); 5 failures = 15m lock |
| **Idle Timeout** | Session-backed refresh expiration (7d) | `ADMIN_SESSION_IDLE_TIMEOUT_MINUTES` (default 30m) |
| **Password Recovery** | Self-service OTP (`/auth/forgot-password` → `/auth/reset-password`) | No self-service reset; `SUPER_ADMIN` triggers recovery/reset |

**Tenant Authentication & Session Revocation**
- On login or registration completion, the server creates an `account_sessions` row (supporting concurrent multi-device logins).
- `AccountStatusGuard` runs immediately after `JwtAuthGuard` and checks session/account status so revoked sessions or suspended accounts are blocked within ~30 seconds rather than waiting for the 15-minute access token to expire.
- The frontend Axios instance ([`client/src/api/axios-instance.ts`](client/src/api/axios-instance.ts)) attaches the domain-specific bearer token, deduplicates concurrent `401` refreshes into a single in-flight request (tracked separately for tenant vs. admin), retries the failed request, and redirects to `/login` or `/admin/login` if refresh fails.

**Admin Two-Step MFA Authentication**

```mermaid
sequenceDiagram
    actor Admin
    participant UI as Admin UI (/admin/login)
    participant API as AdminAuthController
    participant DB as PostgreSQL

    Admin->>UI: Submit email + password
    UI->>API: POST /api/admin/v1/auth/login
    API->>DB: Verify password hash & lockout status
    API-->>UI: 200 OK (5m pending-audience JWT, no session created)

    alt First-time MFA enrollment
        UI->>API: POST /api/admin/v1/auth/setup-mfa (pending JWT)
        API->>DB: Store AES-256-GCM encrypted TOTP secret
        API-->>UI: Return secret + otpauth QR URL
    end

    Admin->>UI: Enter 6-digit TOTP code
    UI->>API: POST /api/admin/v1/auth/verify-mfa (pending JWT + code)
    API->>DB: Verify TOTP & create admin_sessions row
    API-->>UI: 200 OK (authenticated JWT + httpOnly admin_refresh_token)
```

Pending-audience tokens are rejected by every route except `setup-mfa` and `verify-mfa`, and authenticated tokens cannot call pending MFA endpoints.

---

### 4.2 Authorization, RBAC & Family Privacy

**Business Workspace Guards**
Routes under `/businesses/:businessId/**` stack:
1. `BusinessAccessGuard` — Verifies the caller owns the business (`OWNER`) or is an `ACTIVE` staff member, attaching `request.businessRole` and `request.staffId`.
2. `EntitlementGuard` / `FeatureGuard` — Checks subscription numeric limits (`@RequiresEntitlement`) or feature flags (`@RequiresFeature`).
3. `BusinessRoleGuard` — Restricts margin-sensitive endpoints (e.g., `reports/profit-estimate`) to `OWNER` or `ADMIN`.
4. `PermissionGuard` — Enforces per-staff permissions (e.g., `invoices:create`, `purchases:view`, `reports:view`).

**Family Workspace Privacy Enforcement**
Family routes verify membership via `FamilyAccessGuard` and enforce row- and field-level privacy **server-side** in [`server/src/common/access-control/family-privacy.util.ts`](server/src/common/access-control/family-privacy.util.ts) before serialization (hidden values are never sent to the browser):

| Resource | `admin` | `adult` | `child` |
| --- | --- | --- | --- |
| **Income / Member `monthly_income`** | All, unredacted | All rows; other members' amounts set to `null` (`amountHidden: true`) when `privacyMode === PRIVATE` | Empty list (`monthly_income` redacted for others) |
| **Expenses** | All | Shared expenses + own personal expenses (others dropped) | Empty list |
| **Budgets** | All | Family-wide (`memberId = null`) + own budgets | Empty list |
| **Bills** | All | All (family-wide) | Empty list |
| **Loans** | All | Own loans only | Empty list |
| **Savings Goals** | All | All | Shared goals (`ownerId = null`) + own goals |
| **Goal Contributions** | All on accessible goals | All on accessible goals | Empty list |
| **Allowances** | All | All | Own allowance only |

**Platform Admin RBAC Matrix** (seeded idempotently by [`server/scripts/seed-admin-rbac.ts`](server/scripts/seed-admin-rbac.ts)):

| Resource / Action | `SUPER_ADMIN` | `SUPPORT` | `BILLING` | `MODERATOR` | `ANALYST` |
| --- | :---: | :---: | :---: | :---: | :---: |
| `accounts` (list / read) | `*:*` | Yes | Yes | Yes | Yes |
| `accounts` (suspend, reactivate, force_logout, send_password_reset, resend_verification, impersonate, delete, restore) | `*:*` | Yes | — | — | — |
| `workspaces` (list / read) | `*:*` | Yes | — | Yes | Yes |
| `workspaces` (suspend / reactivate) | `*:*` | — | — | Yes | — |
| `subscriptions` (list, read, override, extend_trial, cancel) | `*:*` | — | Yes | — | — |
| `payments` (list, read, refund) | `*:*` | — | Yes | — | — |
| `plans` (list / read) | `*:*` | — | Yes | — | — |
| `plans` (create, update, deactivate) | `*:*` | — | — | — | — |
| `tickets` (list, read, reply, assign, change_status) | `*:*` | Yes | — | Yes | — |
| `dashboard:read` | `*:*` | Yes | Yes | — | Yes |
| `audit:read` | `*:*` | Yes | — | Yes | Yes |
| `system:read` | `*:*` | — | — | — | Yes |
| `system:run_job` & `admins:*` | `*:*` | — | — | — | — |

Every mutating `@AdminRoute()` endpoint is intercepted globally by `AdminAuditInterceptor` and appended to `admin_audit_logs` with sensitive keys (`password`, `secret`, `token`, `mfa`, `otp`, `refreshToken`) redacted from `before`/`after` snapshots.

---

### 4.3 Business Operations: Invoicing, Stock & Khata Ledger

**Transactional Invoice Creation (`POST /businesses/:businessId/invoices`)**
1. Validates credit sales must reference a `customerId`.
2. Opens a PostgreSQL transaction and acquires a per-business advisory lock: `SELECT pg_advisory_xact_lock(hashtext($1))`. This serializes invoice-number generation across concurrent requests and multiple server instances without a separate counter table.
3. Fetches each `Product` record and computes unit prices, line discounts, taxes, and totals **strictly server-side** (client-supplied prices are ignored).
4. Deducts stock via `StockTransactionService` and rejects the transaction on insufficient stock or negative total.
5. For non-credit invoices, sets status to `PAID` (`amountPaid = total`). For `CREDIT` invoices, sets status to `ISSUED` (`amountPaid = 0`) and writes a `CREDIT_SALE` entry in `khata_entries` inside the same transaction.

**Invoice Status State Machine**

```mermaid
stateDiagram-v2
    [*] --> DRAFT
    [*] --> ISSUED: Credit Invoice
    [*] --> PAID: Non-Credit Invoice
    DRAFT --> ISSUED
    DRAFT --> CANCELLED
    ISSUED --> PARTIALLY_PAID
    ISSUED --> PAID
    ISSUED --> CANCELLED
    PARTIALLY_PAID --> PAID
    PARTIALLY_PAID --> CANCELLED
    PAID --> [*]
    CANCELLED --> [*]
```

**Khata Ledger & Linked Invoice Payments**
- `KhataService.recordPayment` supports an optional `referenceId` pointing to an invoice ID. When present, the customer ledger entry and the invoice's `amountPaid`/status update commit atomically in a single transaction.
- **Purchasing & Supplier Payables:** Purchases record items, tax/discounts, initial payments, and follow-up payable settlements against suppliers.
- **Reports & Search:** Business reports include `sales-summary`, `product-performance`, `profit-estimate` (`OWNER`/`ADMIN` only), `receivables-aging`, `payables-by-supplier`, and `expenses-by-category` (gated by `reports_enabled`). Global workspace search runs at `GET /businesses/:businessId/search` and `GET /families/:familyId/search`.
- **Print Views:** Chrome-less print layouts under `/print/**` render A4/receipt invoices, customer/supplier statements, reports, and standalone payment receipts using the browser's print dialog.

---

### 4.4 Onboarding & Unified Invitation Flow

**Multi-Step Tenant Registration**
Registration is token-driven rather than passing raw `userId` values:
1. `POST /auth/register` — Creates pending registration and dispatches an email OTP.
2. `POST /auth/verify-otp` — Verifies the email OTP (`POST /auth/resend-otp` supports resending).
3. `POST /auth/choose-plan` — Selects the initial plan (defaults/starts with a 14-day `free` trial).
4. `POST /auth/set-password` — Finalizes account credentials, creates the initial `account_sessions` row, and returns the access token + `refreshToken` cookie.

**Unified Invitation Flow (`/invite/:token`)**
A single top-level invite API serves both **business staff invites** and **family tracked-member account-linking invites**:
- Invite tokens are single-use and stored hashed (`invite_token_hash`). Hashes are preserved after accept/decline so re-opening a used link returns its exact state (`accepted`, `declined`, `expired`) rather than appearing invalid.
- `GET /invite/:token` (`@Public()`) returns workspace, role, inviter, and invite state before the user authenticates.
- `POST /invite/:token/accept` (authenticated) links the caller's account to the `Staff` or `FamilyMember` record. Rejects with `403 WRONG_IDENTITY` if the invite specifies a different email/phone, or `409 ALREADY_MEMBER` if the user already belongs to that workspace.
- `POST /invite/:token/decline` (`@Public()`) marks the invite as `DECLINED`.

---

### 4.5 Family Finance Workspace

A single user account can own businesses, families, or both. Within a family workspace (`/dashboard/f/[familyId]`):
- Supports both **account-linked members** and **tracked-only members** (e.g., dependents without logins), who can later be invited to claim their row via `/invite/:token`.
- Tracks `family-income`, `family-expense` (personal or shared), `budget` (family-wide or member-scoped), `bill` (with automated daily overdue sweeps), `loan`, `savings-goal` & `goal-contribution`, and `allowance`.
- Provides `monthly-summary`, `income`, `expenses-by-category`, `budget-vs-actual`, and `debt-overview` reports (gated by both `reports_enabled` and `family_module_enabled`), all filtered by `FamilyPrivacyInterceptor` / `family-privacy.util.ts`.

---

### 4.6 Subscription Plans, Entitlements & Payment Lifecycle

Seeded idempotently via `pnpm run seed:plans` (prices in NPR):

| Plan | Monthly | Yearly | Businesses / Families (account-wide) | Staff / Products / Monthly Invoices (per business) | `family_module_enabled` | `reports_enabled` | `export_enabled` |
| --- | ---: | ---: | --- | --- | :---: | :---: | :---: |
| `free` | 0 | 0 | 1 / 1 | 2 / 50 / 20 | Yes | No | No |
| `basic` | 999 | 9,999 | 1 / 1 | 5 / 200 / 100 | Yes | Yes | No |
| `pro` | 2,499 | 24,999 | 3 / 3 | 20 / 2,000 / 1,000 | Yes | Yes | Yes |
| `enterprise` | 7,999 | 79,999 | Unlimited | Unlimited | Yes | Yes | Yes |

- **Live Entitlement Fallback:** `EntitlementService.getEffectivePlan` evaluates `expiresAt` in real time, preventing stale access in the window before the hourly `expireSubscriptions` job updates database status.
- **Scheduled Downgrades:** `POST /subscription/downgrade` schedules a move to a lower-priced plan effective at the end of the current paid period (`POST /subscription/downgrade/cancel` reverts it).

**eSewa & Khalti Payment Verification Flow**

```mermaid
sequenceDiagram
    actor User
    participant Client as Next.js Client
    participant API as Checkout / Callback Controllers
    participant PaySvc as PaymentsService
    participant GW as eSewa / Khalti
    participant DB as PostgreSQL

    User->>Client: Select plan & gateway
    Client->>API: POST /subscription/checkout (planId, cycle, gateway)
    API->>DB: Lookup authoritative price (never trust client amount)
    API-->>Client: Return gateway redirect/form instructions
    Client->>GW: Redirect user to gateway checkout

    GW->>API: GET /payments/callback/{esewa,khalti}?orderId=...
    Note over API,GW: Only our opaque orderId is used as lookup key
    API->>PaySvc: handleCallback(gateway, orderId)
    PaySvc->>GW: Server-to-server status verification (NO DB lock held)
    GW-->>PaySvc: Verified payment state

    PaySvc->>DB: BEGIN TX -> Lock Payment row -> Verify PENDING/EXPIRED
    DB-->>PaySvc: Mark COMPLETED & activate subscription
    PaySvc-->>API: Outcome (success / reason)
    API-->>Client: 302 Redirect -> /billing/success?orderId=... or /billing/failed?reason=...
```

- Missing credentials for either gateway fail that gateway closed (`503`) without blocking application boot.
- Users can manually trigger reconciliation for interrupted checkouts via `POST /subscription/payments/:id/check-status`.
- Refunded payments (`POST /api/admin/v1/payments/:id/refund`) are retained (and later anonymized on account purge) for accounting integrity.

---

### 4.7 Scheduled Jobs & Account Purge Lifecycle

Background tasks are registered in [`server/src/jobs/scheduler.service.ts`](server/src/jobs/scheduler.service.ts) and gated by `JOBS_ENABLED` (defaults to `true`, and `false` under `NODE_ENV=test`). Every job executes through `JobRunnerService`, which acquires a **row-based lease lock** in `job_locks` (chosen over Postgres advisory locks so locking survives Neon's pooled connections) and logs outcomes (`SUCCESS` / `FAILED` / `SKIPPED`) in `job_runs`.

| Job Name | Schedule | Lease | Behavior |
| --- | --- | --- | --- |
| `reconcilePendingPayments` | Every 15 min | 30 min (renews per item) | Re-verifies unresolved `PENDING`/`EXPIRED` payments against eSewa/Khalti |
| `expireSubscriptions` | Hourly (`0 * * * *`) | 10 min | Flips elapsed subscriptions to expired status |
| `billOverdueSweep` | Daily 00:20 UTC | 10 min | Marks overdue family bills |
| `trialEndingReminders` | Daily 09:00 Asia/Kathmandu | 10 min | Sends trial-ending emails and in-app notifications |
| `sendPurgeReminders` | Daily 09:05 Asia/Kathmandu | 10 min | Notifies soft-deleted accounts prior to permanent deletion |
| `cleanup` | Daily 02:00 Asia/Kathmandu | 10 min | Removes expired tokens and stale transient records |
| `usageSnapshots` | Daily 02:15 Asia/Kathmandu | 10 min | Captures daily resource usage snapshots |
| `purgeDeletedAccounts` | Daily 02:30 Asia/Kathmandu | 30 min (renews per item) | Hard-deletes owned businesses/families past `ACCOUNT_PURGE_DAYS` (default 30) and anonymizes billing/audit records |

**Account Deletion Lifecycle:** Self-deletion (`POST /auth/delete-account`) or admin soft-delete immediately suspends all owned workspaces, notifies members, and revokes all sessions. Accounts can be restored by support during the 30-day grace period; afterward, `purgeDeletedAccounts` permanently deletes workspace data while anonymizing (never deleting) `payments`, `subscriptions`, `subscription_events`, and `audit_logs`. `SUPER_ADMIN` can trigger any job manually via `POST /api/admin/v1/system/jobs/:name/run` (with optional `dryRun: true` supported by `purgeDeletedAccounts`).

---

### 4.8 Frontend Architecture, Host Split, Mock Mode & Codegen

- **Feature-First Structure:** Pages under `client/src/app/**` compose domain hooks/components from `client/src/features/<domain>/` and shared design-system primitives from `client/src/components/ui/` (e.g., `DataTable`, `ConfirmDialog`, `StatusBadge`, `EmptyState`, `PageHeader`). Pages do not call `fetch`/`axios` directly.
- **Production Host Split ([`client/src/proxy.ts`](client/src/proxy.ts)):** Both tenant and admin UIs ship from a single Next.js build. In production:
  - `/admin/**` returns `404` on any host other than `NEXT_PUBLIC_ADMIN_HOST`.
  - Non-`/admin` requests arriving on `NEXT_PUBLIC_ADMIN_HOST` redirect to `/admin`.
  - `/dev/**` (internal component showcase) always returns `404`.
  - [`client/next.config.ts`](client/next.config.ts) refuses to run a production build if `NEXT_PUBLIC_ADMIN_HOST` is unset or if `NEXT_PUBLIC_API_MOCKING=enabled` without `ALLOW_MOCK_PREVIEW=true`.
- **MSW Mock System:** When `NEXT_PUBLIC_API_MOCKING=enabled`, `client/src/instrumentation-client.ts` boots an MSW Service Worker before hydration (`<MockGate>` blocks rendering until ready) backed by `localStorage` persistence (`src/mocks/mock-db.ts`). A dev-only scenario toolbar toggles `normal` / `empty` / `errors` / `slow` modes and family/admin role views. Mock handlers strictly match absolute origins (`TENANT_API_BASE` / `ADMIN_API_BASE`)—enforced by Playwright hygiene tests.
- **OpenAPI Codegen:** Tenant hooks and MSW mocks in `client/src/api/generated/` are generated from `/api/docs-json` via Orval (`pnpm run api:fetch-spec` → `pnpm run api:generate`). A post-generation script (`scripts/patch-generated-mocks.mjs`) re-anchors Orval's MSW paths to absolute origins. Admin API types are maintained in `client/src/api/admin-types.ts`.
- **Security Headers & Performance:** `next.config.ts` sets CSP (allowing eSewa/Khalti form/frame origins), `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, and `Permissions-Policy`. Heavy sidebar routes (e.g., Recharts-powered Admin Dashboard) set `prefetch: false`.

---

## Engineering & Database Safeguards

- **Migrations Only:** `synchronize` is permanently `false` in both `app.module.ts` and `data-source.ts`. All schema changes go through the 27+ TypeORM migrations under `server/src/migrations/`.
- **Database Safety Guards:**
  - `server/scripts/lib/db-safety.ts` blocks seed and migration scripts from targeting hosts not listed in `KNOWN_SAFE_DB_HOSTS` unless explicitly confirmed (`DB_SAFETY_CONFIRM=1`).
  - `server/test/global-setup.ts` refuses to run e2e tests if `DATABASE_URL_TEST` is unset or shares a host with `DATABASE_URL`, and pins Jest `maxWorkers` to `1`.
- **Relation FK Safety:** Entities with dual scalar + relation mappings (`fooId` + `foo`) must be updated using `setRelation(entity, 'foo', 'fooId', value)` from `src/common/utils/relation.util.ts` so TypeORM does not silently ignore scalar reassignments. This is enforced automatically by both a custom ESLint rule (`local/no-stale-relation-fk`) and a TypeScript type-checker unit test (`src/common/utils/relation-safety.static-check.spec.ts`).

---

## Project Structure

```text
HisabKitab/
├── client/                         # Next.js 16 + React 19 + TypeScript frontend
│   ├── openapi/                    # Fetched & sanitized tenant OpenAPI specs
│   ├── scripts/                    # OpenAPI sanitizer, MSW patcher, contrast check
│   ├── src/
│   │   ├── api/                    # axios-instance, errors, generated/, manual & admin types
│   │   ├── app/
│   │   │   ├── (site)/             # Public marketing site (home, pricing, features, blog, faq, contact)
│   │   │   ├── (auth)/             # Login, register, reset-password, onboarding, dashboard/{b,f,settings}
│   │   │   ├── admin/              # Platform admin panel (login, mfa, invite, dashboard resources)
│   │   │   ├── billing/            # Payment redirect, success & failed pages
│   │   │   ├── invite/[token]/     # Unified staff & family member invite acceptance
│   │   │   └── print/              # Chrome-less printable invoices, statements, receipts & reports
│   │   ├── components/             # ui/, dashboard/, admin/, auth/, home/
│   │   ├── features/               # Domain React Query hooks & components
│   │   ├── lib/                    # Auth/workspace contexts, query provider, guarded navigation
│   │   ├── mocks/                  # MSW handlers, fixtures, localStorage DB, scenario toolbar
│   │   └── utils/                  # NPR formatting, AD/BS conversion, CSV export
│   └── tests/                      # Playwright route & mock-hygiene tests
└── server/                         # NestJS 11 + TypeORM backend
    ├── eslint-rules/               # Custom no-stale-relation-fk ESLint rule
    ├── scripts/                    # Seed scripts, backfill, ledger reconciliation, DB safety guard
    ├── src/
    │   ├── admin-*/                # Platform admin API (/api/admin/v1/**)
    │   ├── auth/                   # Tenant JWT auth, sessions, AccountStatusGuard, security events
    │   ├── common/                 # access-control, crypto, mail, pagination, utils
    │   ├── config/                 # jwt, admin-jwt, payment-gateways config loaders
    │   ├── entitlements/           # Plan limit & feature-flag guards/service
    │   ├── jobs/                   # Cron scheduler, JobRunnerService, JobLockService (8 jobs)
    │   ├── migrations/             # TypeORM migrations
    │   ├── payments/               # eSewa/Khalti gateways, checkout, callback, reconciliation
    │   └── <domain>/               # Business, family, invite, permissions, search, reports, audit modules
    └── test/                       # Jest e2e suite (isolated DATABASE_URL_TEST)
```

---

## Prerequisites & Local Setup

- **Node.js** `>=20.12`
- **pnpm** `10.32.1`
- **PostgreSQL** (local instance or Neon). Configure a separate database for `DATABASE_URL_TEST` before running backend e2e tests.

### 1. Backend (`server/`)

```bash
cd server
pnpm install
cp .env.example .env
# Edit .env with DATABASE_URL, JWT/Admin secrets, ADMIN_MFA_ENCRYPTION_KEY, SMTP, etc.

pnpm run migration:run
pnpm run seed:admin-rbac
pnpm run seed:plans

# Optional: seed the first SUPER_ADMIN (reads SEED_ADMIN_EMAIL/PASSWORD/FULL_NAME)
pnpm run seed:super-admin

pnpm run start:dev   # http://localhost:4000
```

### 2. Frontend (`client/`)

```bash
cd client
pnpm install
cp .env.example .env.local
# Set NEXT_PUBLIC_API_URL=http://localhost:4000
# Set NEXT_PUBLIC_API_MOCKING=enabled (mock mode) or disabled (live backend)

pnpm run dev         # http://localhost:3000
```

---

## Environment Variables

Authoritative templates live in [`server/.env.example`](server/.env.example) and [`client/.env.example`](client/.env.example).

| App | Group | Variables |
| --- | --- | --- |
| **Server** | Database | `DATABASE_URL`, `DATABASE_URL_TEST` (e2e only, distinct host), `KNOWN_SAFE_DB_HOSTS` |
| **Server** | Tenant Auth | `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `JWT_ACCESS_EXPIRES_IN` (15m), `JWT_REFRESH_EXPIRES_IN` (7d) |
| **Server** | Admin Auth | `ADMIN_JWT_ACCESS_SECRET`, `ADMIN_JWT_REFRESH_SECRET`, `ADMIN_JWT_ACCESS_EXPIRES_IN` (15m), `ADMIN_JWT_REFRESH_EXPIRES_IN` (7d), `ADMIN_SESSION_IDLE_TIMEOUT_MINUTES` (30), `ADMIN_MFA_ENCRYPTION_KEY` (64-char hex), `ADMIN_IP_ALLOWLIST` (optional) |
| **Server** | Mail & URLs | `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM`, `SENDER_EMAIL`, `FRONTEND_URL`, `ADMIN_FRONTEND_URL`, `API_BASE_URL` |
| **Server** | Payments | `ESEWA_MERCHANT_CODE`, `ESEWA_SECRET_KEY`, `ESEWA_FORM_URL`, `ESEWA_STATUS_URL`, `KHALTI_SECRET_KEY`, `KHALTI_INITIATE_URL`, `KHALTI_LOOKUP_URL` |
| **Server** | Jobs & Seeds | `JOBS_ENABLED`, `ACCOUNT_PURGE_DAYS` (30), `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD`, `SEED_ADMIN_FULL_NAME` |
| **Server** | Swagger (prod) | `SWAGGER_ENABLED`, `SWAGGER_USER`, `SWAGGER_PASSWORD` |
| **Client** | Runtime & Build | `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_API_MOCKING` (`enabled`/`disabled`), `ALLOW_MOCK_PREVIEW` (optional override for prod mock preview), `NEXT_PUBLIC_ADMIN_HOST` (required for prod build) |

---

## Scripts & Testing

### Server (`server/`)

| Command | Purpose |
| --- | --- |
| `pnpm run start:dev` | Start NestJS API in watch mode |
| `pnpm run build` / `pnpm run start:prod` | Compile and run production build |
| `pnpm run test` | Run Jest unit tests (includes TypeScript relation-safety static check) |
| `pnpm run test:e2e` | Run e2e test suite against `DATABASE_URL_TEST` (`maxWorkers=1`) |
| `pnpm run lint` | Lint and auto-fix TypeScript sources |
| `pnpm run migration:generate src/migrations/<Name>` | Generate a TypeORM migration from entity diffs |
| `pnpm run migration:run` / `migration:revert` | Apply or revert database migrations |
| `pnpm run seed:admin-rbac` | Idempotently seed the 5 admin roles and permissions |
| `pnpm run seed:plans` | Idempotently seed the 4 plans, entitlements, and features |
| `pnpm run seed:super-admin` | Create initial `SUPER_ADMIN` from `SEED_ADMIN_*` env vars |
| `pnpm run backfill:subscriptions` | Backfill subscriptions for existing accounts |

### Client (`client/`)

| Command | Purpose |
| --- | --- |
| `pnpm run dev` | Start Next.js development server |
| `pnpm run build` / `pnpm run start` | Build and serve production app |
| `pnpm run lint` | Run ESLint |
| `pnpm run test:routes` | Run Playwright route and mock-handler hygiene tests |
| `pnpm run api:fetch-spec` | Fetch tenant OpenAPI spec from `http://localhost:4000/api/docs-json` |
| `pnpm run api:sanitize-spec` | Sanitize OpenAPI spec quirks prior to generation |
| `pnpm run api:generate` | Run sanitize, Orval generation, and MSW origin patcher |
| `pnpm run check:badge-contrast` | Verify status badge accessibility contrast |

---

## Further Documentation

- **Backend:** [`server/docs/backend-overview.md`](server/docs/backend-overview.md) · [`server/docs/admin-mfa-enrollment.md`](server/docs/admin-mfa-enrollment.md) · [`server/docs/api-contract-summary.md`](server/docs/api-contract-summary.md) · [`server/docs/payments-manual-test.md`](server/docs/payments-manual-test.md)
- **Frontend:** [`client/docs/frontend-overview.md`](client/docs/frontend-overview.md) · [`client/docs/admin-overview.md`](client/docs/admin-overview.md) · [`client/docs/mock-scenarios.md`](client/docs/mock-scenarios.md)
