### first need to implemnt the audit section

i already created the audit section and now to implement it properly.
where to add it ?

Tier 1 — security-critical (who has access to what)

```
// staff/staff.controller.ts
@Audit({ action: AuditAction.CREATE, entityType: 'Staff', workspaceType: WorkspaceType.BUSINESS, workspaceParam: 'businessId' })
@Post()
create(...) { ... }

@Audit({ action: AuditAction.DELETE, entityType: 'Staff', workspaceType: WorkspaceType.BUSINESS, workspaceParam: 'businessId', entityIdParam: 'id' })
@Delete(':id')
remove(...) { ... }

// permissions/permissions.controller.ts — note this route has NO :businessId param,
// only :staffId. Since permissions doesn't currently carry workspaceType context
// in its URL at all, you'd need to either add businessId to the route path or
// look up the staff member's businessId inside the interceptor/service before
// logging — flag if you want that wired properly rather than skipped.
@Audit({ action: AuditAction.PERMISSION_CHANGE, entityType: 'Permission', workspaceType: WorkspaceType.BUSINESS, workspaceParam: 'staffId', entityIdParam: 'id' })
@Patch(':id')
update(...) { ... }
```

Tier 2 — money movement (the whole point of a khata app)

```
// khata-entry/khata-entry.controller.ts — creation routes, no entityIdParam
// since the id comes from the response body (per the interceptor's fallback)
@Audit({ action: AuditAction.CREATE, entityType: 'KhataEntry', workspaceType: WorkspaceType.BUSINESS, workspaceParam: 'businessId' })
@Post('credit-sale')
recordCreditSale(...) { ... }

@Audit({ action: AuditAction.CREATE, entityType: 'KhataEntry', workspaceType: WorkspaceType.BUSINESS, workspaceParam: 'businessId' })
@Post('payment')
recordPayment(...) { ... }

@Audit({ action: AuditAction.CREATE, entityType: 'KhataEntry', workspaceType: WorkspaceType.BUSINESS, workspaceParam: 'businessId' })
@Post('adjustment')
recordAdjustment(...) { ... } // adjustments especially — this is the one an owner would ask "who touched this and why" about

// invoice/invoice.controller.ts
@Audit({ action: AuditAction.CREATE, entityType: 'Invoice', workspaceType: WorkspaceType.BUSINESS, workspaceParam: 'businessId' })
@Post()
create(...) { ... }

// loan/loan.controller.ts
@Audit({ action: AuditAction.CREATE, entityType: 'Loan', workspaceType: WorkspaceType.FAMILY, workspaceParam: 'familyId' })
@Post(':id/payments')
recordPayment(...) { ... }
```

Tier 3 — configuration changes (who changed the rules)

```
// businesses/businesses.controller.ts
@Audit({ action: AuditAction.UPDATE, entityType: 'Business', workspaceType: WorkspaceType.BUSINESS, workspaceParam: 'id', entityIdParam: 'id' })
@Patch(':id')
update(...) { ... }
```

# HisabKitab — Need To Implement

Last updated: 2026-08-30. This is the sequel to `HisabKitab-Backend-Progress.md` — that one tracks what's _done_, this one tracks what's _left_, based on your full schema PDF.

---

## 1. Schema Gaps — Tables Not Yet Built

Diffing your full schema against what's implemented so far, three tables are missing entirely:

| Table           | Purpose                                                                                    | Priority                              |
| --------------- | ------------------------------------------------------------------------------------------ | ------------------------------------- |
| `notifications` | In-app/push/email notification log                                                         | High — covered in detail below        |
| `files`         | Centralized file/upload registry (replaces ad-hoc `logo_url`/`photo_url`/`images` strings) | Medium                                |
| `subscriptions` | Account billing plan (plan_type, status, billing_cycle, starts_at, expires_at)             | Medium-High if you're monetizing soon |

**On `files`:** right now `Business.logoUrl`, `Family.photoUrl`, `Product.images`, `Expense.attachmentUrl` etc. are all raw varchar/jsonb URL strings with no owning record. Once `files` exists, these should probably become `file_id` references instead — gives you a single place to enforce size limits, track storage usage per business, and clean up orphaned uploads when a record is deleted. Not urgent to migrate immediately, but worth deciding before you have thousands of untracked URLs to retrofit.

**On `subscriptions`:** ties into the SaaS side of HisabKitab (multi-tenant billing). You'll need this before charging anyone — Nepal-specific payment gateway integration (eSewa/Khalti, which you already use as `payment_method` values elsewhere) is the realistic path here, not Stripe.

---

## 2. Real-Time Notifications + Redis

This is the big one you asked about, so here's the full shape.

### 2.1 Why you need Redis specifically

A single Node process can hold WebSocket connections fine on its own. The problem starts the moment you run **more than one instance** of your NestJS app (which you will, for any real production load, behind a load balancer). If User A is connected to instance 1 and an event happens that's handled by instance 2 (e.g. a khata entry created via a request that landed on instance 2), instance 2 has no way to reach User A's socket — it's connected to a different process entirely.

Redis solves this via **pub/sub**: every instance subscribes to Redis channels, any instance can publish an event, and Redis fans it out to all subscribed instances, which then push to whichever of their own connected sockets need it. This is the standard `socket.io-redis` / `@socket.io/redis-adapter` pattern.

### 2.2 Recommended architecture

```
Request creates KhataEntry
        ↓
NotificationService.notify(...)
        ↓
1. Persist row in `notifications` table (source of truth, survives disconnects)
        ↓
2. Publish event to Redis channel: `notify:{workspaceType}:{workspaceId}`
        ↓
3. Every NestJS instance's WS Gateway is subscribed → whichever instance
   holds the recipient's live socket connection pushes it instantly
        ↓
4. If recipient has no live connection (offline), the DB row is still
   there — they see it as unread next time they open the app
```

### 2.3 Packages

```bash
pnpm add @nestjs/websockets @nestjs/platform-socket.io socket.io
pnpm add @socket.io/redis-adapter ioredis
pnpm add @nestjs/bullmq bullmq  # for async job processing, see §2.5
```

### 2.4 Core pieces to build

**`notifications` entity** — matches your schema exactly:

```typescript
export enum NotificationChannel {
  IN_APP = 'IN_APP',
  EMAIL = 'EMAIL',
  SMS = 'SMS',
  PUSH = 'PUSH',
}

@Entity('notifications')
export class Notification {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ name: 'workspace_type', type: 'varchar' }) workspaceType: string;
  @Column({ name: 'workspace_id', type: 'uuid' }) workspaceId: string;
  @Column({ name: 'recipient_id', type: 'uuid' }) recipientId: string;
  @Column({ name: 'event_type', type: 'varchar' }) eventType: string;
  @Column({ type: 'varchar' }) title: string;
  @Column({ type: 'text' }) body: string;
  @Column({ type: 'varchar' }) channel: NotificationChannel;
  @Column({ name: 'read_at', type: 'timestamp', nullable: true })
  readAt: Date | null;
  @CreateDateColumn({ name: 'created_at', type: 'timestamp' }) createdAt: Date;
}
```

**Redis-backed WebSocket Gateway** — the live-push layer:

- One `@WebSocketGateway()` class, JWT-authenticated on connection (verify token in the handshake, not after).
- On connect, join a room scoped to the user: `socket.join('user:{userId}')`.
- `@nestjs/platform-socket.io`'s adapter gets swapped for the Redis adapter in `main.ts` so rooms work correctly across instances.
- `NotificationService.notify()` does the DB insert, then emits to `user:{recipientId}` room — Redis adapter handles cross-instance delivery transparently, you don't manually publish/subscribe yourself, the adapter does it.

**Read/unread endpoints** — plain REST, no WebSocket needed:

```typescript
GET  /notifications?unreadOnly=true
PATCH /notifications/:id/read
PATCH /notifications/read-all
```

### 2.5 Use BullMQ for anything that isn't instant

Don't send SMS/email or push notifications synchronously inside a request — a slow SMS gateway response shouldn't block someone creating an invoice. Queue it:

```typescript
// Inside NotificationService.notify(), after the DB insert + WS emit:
await this.notificationQueue.add('send-sms', { notificationId: saved.id });
```

A separate `@Processor()` worker picks this up and handles actual SMS/email delivery with retries, backoff, and dead-letter handling for failures — all built into BullMQ, backed by Redis as the queue store. This is also where `BillService.markOverdueBills()` (already written, never scheduled — flagged in the last progress doc) should live: a repeating BullMQ job instead of `@nestjs/schedule`, since you'll want the same Redis-backed queue infrastructure either way.

### 2.6 What event types actually need this

Not everything needs a notification. Realistic candidates from your existing modules:

- `KHATA_PAYMENT_RECEIVED` — customer paid, notify business owner/staff
- `INVOICE_CREATED` — for higher-value invoices, notify owner
- `STOCK_LOW` — product hit `min_stock`, notify owner (trigger this inside `StockTransactionService.executeTransaction()` right after the stock update)
- `BILL_DUE_SOON` / `BILL_OVERDUE` — family finance side
- `LOAN_EMI_DUE` — same
- `GOAL_MILESTONE` — e.g. savings goal hit 50%/100%
- `STAFF_INVITED` / `PERMISSION_CHANGED` — security-relevant, pairs naturally with your audit log work

---

## 3. Security — What's Still Missing

You're a security researcher, so I'll be direct about severity rather than hedge.

### Critical — before any real users touch this

1. **Business/family ownership guard.** Flagged repeatedly across every module built so far and still not built. Right now any valid JWT can hit `/businesses/{anyId}/...` for a business they don't own. This is the single highest-severity open item in the entire codebase — an IDOR across nearly every endpoint you've built. Build a `BusinessOwnershipGuard`/`FamilyOwnershipGuard` that checks `req.user.id` against `Staff`/`Membership`/`FamilyMember` before any controller method runs, not per-service.
2. **Rate limiting on auth endpoints.** Login, OTP request/verify, password reset — all need brute-force protection. `@nestjs/throttler` with a Redis storage backend (`@nest-lab/throttler-storage-redis` or similar) so limits hold across multiple instances, not per-process.
3. **JWT refresh token strategy.** Confirm you're not just issuing long-lived access tokens. Standard pattern: short-lived access token (15 min) + refresh token (7-30 days) stored hashed in DB, rotated on use, revocable (delete row) on logout/password change/suspicious activity.

### High — before scaling past a handful of businesses

4. **File upload validation.** Once `files`/attachment uploads are real (invoices, expense receipts, product images), validate: MIME type via magic-byte sniffing (not just trusting the `Content-Type` header, which is client-supplied and spoofable), file size caps, and store outside the web root — ideally S3/cloud object storage with signed URLs rather than local disk, both for scaling and so a path traversal bug can't read arbitrary server files.
5. **Idempotency keys on money-moving endpoints.** `POST /invoices`, khata payment/credit-sale, loan payment — a network retry or double-tap on a slow connection currently creates duplicate financial records. Add an `Idempotency-Key` header pattern: client generates a UUID per logical action, server checks Redis for that key before processing, returns the cached result if seen before.
6. **Helmet + CORS lockdown.** `pnpm add helmet`, apply in `main.ts`. Lock CORS to your actual frontend origin(s), not `*`.
7. **Secrets rotation discipline.** Confirm `.env` is gitignored (should already be, but worth double-checking given how much back-and-forth this codebase has had), JWT secret is long/random, and there's a documented rotation process — not urgent code, but worth a checklist item.

### Medium — good practice, less urgent

8. **`npm audit`/Snyk in CI.** Catches known-vulnerable dependencies before they ship. Cheap to add, easy to forget.
9. **Structured logging with PII redaction.** As you build out more of the audit/notification system, make sure request logs don't accidentally dump full request bodies containing passwords, tokens, or PAN numbers into plaintext logs.
10. **Data retention policy for `audit_logs`.** Already flagged when we built it — `ip_address`/`device_info` are personal data. Decide a retention window now.

---

## 4. Scaling for a Large Number of Users

### Database

- **Pagination is missing on most list endpoints.** `ProductService.findAll()`, `CustomerService.findAll()`, `StaffService.findAll()`, etc. currently return the entire table via `find()`. Fine at 50 products; breaks at 50,000. Add `@Query('page') @Query('limit')` + `skip`/`take` to every list endpoint — `FamilyIncomeService`/`ExpenseService` already have the date-range filtering pattern to extend from.
- **Confirm indexes exist on every FK column used in `WHERE`.** TypeORM does _not_ auto-index foreign key columns by default — only the ones I explicitly added `@Index()` on (`khata_entries`, `stock_transactions`, `invoices.invoiceNumber`) are covered. `businessId`/`familyId` columns across every other table should get indexes too, since literally every query filters on them.
- **Invoice number generation won't scale.** Flagged when built — `count()`-then-insert works at low concurrency but retries under load. Once you have real concurrent invoice creation, switch to a Postgres `SEQUENCE` per business or a Redis `INCR`-based counter (atomic, fast, no DB round-trip).
- **Read replicas for reporting queries.** `getProductSalesSummary`, `getCategorySummary`, `getMemberSummary` etc. are aggregate queries that can get expensive at scale — routing these to a read replica (TypeORM supports multiple connections) keeps them from competing with transactional writes on the primary.
- **Archive old data.** `audit_logs` and `khata_entries`/`stock_transactions` grow forever by design. Plan a partitioning or archival strategy (e.g. move rows older than N years to cold storage) before it becomes a live-migration emergency.

### Application layer

- **Horizontal scaling is mostly fine already** since JWT auth is stateless — any instance can validate any request. The one exception is WebSockets, covered in §2.1 — that's the part that specifically needs Redis to scale past one instance.
- **Move heavy synchronous work to BullMQ workers**: invoice PDF generation (once you build that), bulk exports, notification fan-out for high-follower-count events. Same queue infrastructure as §2.5.
- **Cache expensive, slow-changing reads in Redis**: business settings, category trees, product catalogs for a storefront-style view — data that's read far more often than it's written.

### Redis's actual job list, summarized

Given how many places Redis showed up above, here's the full picture in one spot — this is likely one Redis instance/cluster doing several jobs, not five separate systems:

1. WebSocket pub/sub adapter (cross-instance notification delivery)
2. BullMQ queue store (async jobs: SMS/email, PDF generation, scheduled sweeps)
3. Rate limiter storage (auth throttling across instances)
4. Idempotency key cache (dedupe money-moving requests)
5. General read-through cache (expensive aggregate queries, slow-changing lookups)
6. Distributed counters (invoice numbering, if you go that route over a DB sequence)

---

## 5. Suggested Order of Operations

Given everything above, roughly in priority order:

1. **Business/family ownership guard** — blocks everything else being safe to expose.
2. **Redis setup + rate limiting on auth** — cheap, high-impact security win, and gets Redis into your stack for everything else to build on.
3. **Notifications module** (schema + REST endpoints) — ship the DB-backed version first, add WebSocket push second, BullMQ-driven SMS/email third. Don't build all three at once.
4. **Pagination sweep** across existing list endpoints — mechanical, low-risk, high value before real data volume hits.
5. **Files module** — once you're ready to move off raw URL strings.
6. **Idempotency keys** on invoice/khata/loan payment endpoints.
7. **Subscriptions module** — whenever you're ready to actually charge people.
8. **`@Audit()` decorator rollout** — per your earlier call, after everything else stabilizes.
