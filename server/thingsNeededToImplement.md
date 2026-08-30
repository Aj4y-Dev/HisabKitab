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
