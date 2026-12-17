/**
 * The one correct way to reassign a ManyToOne relation in this
 * codebase — see docs/backend-overview.md's "Changing a relation"
 * convention for the full rationale. Most entities here map a relation
 * both ways: a plain scalar FK column (`budget.memberId`) and the
 * `@JoinColumn`-backed relation object (`budget.member`) pointing at
 * the same underlying column. Reassigning the scalar alone on an
 * entity that was loaded with that relation included is silently
 * ignored by TypeORM's `save()`, which resolves the FK from the
 * (now-stale) relation instead — this shipped as a real bug twice
 * independently before this helper existed
 * (AdminManagementService.changeRole, BillService.markAsPaid), then
 * four more times found by audit.
 *
 * `related` is either the full related entity (when the caller already
 * has it — e.g. just fetched it to validate the reassignment) or a
 * minimal `{ id }` stub (TypeORM only needs the primary key to persist
 * the FK correctly). Pass `null` to clear a nullable relation.
 *
 * ```ts
 * const member = await this.getMemberBelongingToFamily(dto.memberId, familyId);
 * Object.assign(budget, dto);
 * setRelation(budget, 'member', 'memberId', member);
 * ```
 */
export function setRelation<
  TEntity,
  TRelationKey extends keyof TEntity,
  TScalarKey extends keyof TEntity,
>(
  entity: TEntity,
  relationKey: TRelationKey,
  scalarKey: TScalarKey,
  related: ({ id: string } & Partial<TEntity[TRelationKey]>) | null,
): void {
  entity[relationKey] = related as TEntity[TRelationKey];
  entity[scalarKey] = (related ? related.id : null) as TEntity[TScalarKey];
}
