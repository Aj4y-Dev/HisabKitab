import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Family, FamilyStatus } from 'src/families/entities/family.entity';
import { FamilyMember } from 'src/family-members/entities/family-member.entity';
import { throwWorkspaceSuspended } from './workspace-suspended.util';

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
}
