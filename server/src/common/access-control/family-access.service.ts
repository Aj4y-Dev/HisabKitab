import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  Family,
  FamilyStatus,
  PrivacyMode,
} from 'src/families/entities/family.entity';
import {
  FamilyMember,
  FamilyMemberRole,
} from 'src/family-members/entities/family-member.entity';
import { throwWorkspaceSuspended } from './workspace-suspended.util';

/**
 * backend-gaps.md #28's `Viewer` — resolved server-side from the
 * authenticated caller's own session, never trusted from a request
 * param. `memberId` is null only for "admin" (the family's owning
 * account, which has no FamilyMember row of its own).
 */
export interface FamilyViewer {
  role: 'admin' | 'adult' | 'child';
  memberId: string | null;
}

export interface FamilyAccessContext {
  viewer: FamilyViewer;
  privacyMode: PrivacyMode;
}

/**
 * Mirrors BusinessAccessService exactly — see that file's comments for
 * the rationale. The one difference: FamilyMember has no ACTIVE-style
 * status enum (its `status` column is free-text and unused by any
 * existing code — grepped the whole codebase to confirm), so unlike
 * Staff, membership here is just "does a FamilyMember row linking this
 * user to this family exist at all."
 *
 * This was the worst gap the audit found: family sub-resources (budgets,
 * bills, loans, savings goals, allowances, family income/expense,
 * members) took :familyId straight from the URL with NO ownership check
 * of any kind — any authenticated user could read/write another
 * family's data by guessing/enumerating a familyId.
 */
@Injectable()
export class FamilyAccessService {
  constructor(
    @InjectRepository(Family)
    private readonly familyRepo: Repository<Family>,
    @InjectRepository(FamilyMember)
    private readonly familyMemberRepo: Repository<FamilyMember>,
  ) {}

  /**
   * Returns 'OWNER' or the family member's role string (may be null) if
   * the user has access to the family; throws NotFoundException if the
   * family doesn't exist, or ForbiddenException if the user has no
   * relationship to it.
   */
  async assertAccess(familyId: string, userId: string): Promise<string | null> {
    const family = await this.familyRepo.findOne({ where: { id: familyId } });

    if (!family) {
      throw new NotFoundException('Family not found');
    }

    if (family.status === FamilyStatus.SUSPENDED) {
      throwWorkspaceSuspended('family');
    }

    if (family.accountId === userId) {
      return 'OWNER';
    }

    const member = await this.familyMemberRepo.findOne({
      where: { family_id: familyId, account_id: userId },
    });

    if (!member) {
      throw new ForbiddenException('You do not have access to this family');
    }

    return member.role ?? null;
  }

  /**
   * Same membership check as `assertAccess`, but returns the typed
   * `Viewer` (role + memberId) gap #28's privacy filters
   * (family-privacy.util.ts) key off, instead of a bare role string. A
   * member with no role set defaults to "adult" (full access to shared
   * + own data) rather than "child" (near-total lockout) — the safer
   * default when a role was simply never assigned. Kept as a thin
   * wrapper over `resolveAccessContext` for callers (the dashboard
   * controller) that only need the viewer, not `privacyMode` too.
   */
  async resolveViewer(familyId: string, userId: string): Promise<FamilyViewer> {
    return (await this.resolveAccessContext(familyId, userId)).viewer;
  }

  /**
   * The single membership-check query FamilyAccessGuard now runs for
   * EVERY family-scoped request, stashing both halves of the result on
   * `request.familyViewer`/`request.familyPrivacyMode` — so
   * FamilyPrivacyInterceptor and any service that needs viewer-aware
   * behavior (a summary/aggregate endpoint, for instance) never issues
   * a second query just to re-derive what the guard already knows.
   */
  async resolveAccessContext(
    familyId: string,
    userId: string,
  ): Promise<FamilyAccessContext> {
    const family = await this.familyRepo.findOne({ where: { id: familyId } });

    if (!family) {
      throw new NotFoundException('Family not found');
    }

    if (family.status === FamilyStatus.SUSPENDED) {
      throwWorkspaceSuspended('family');
    }

    if (family.accountId === userId) {
      return {
        viewer: { role: 'admin', memberId: null },
        privacyMode: family.privacyMode,
      };
    }

    const member = await this.familyMemberRepo.findOne({
      where: { family_id: familyId, account_id: userId },
    });

    if (!member) {
      throw new ForbiddenException('You do not have access to this family');
    }

    const role =
      member.role === FamilyMemberRole.CHILD
        ? 'child'
        : member.role === FamilyMemberRole.ADMIN
          ? 'admin'
          : 'adult';

    return {
      viewer: { role, memberId: member.id },
      privacyMode: family.privacyMode,
    };
  }
}
