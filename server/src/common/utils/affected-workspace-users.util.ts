import { Repository, In, IsNull, Not } from 'typeorm';
import { Staff, StaffStatus } from 'src/staff/entities/staff.entity';
import { FamilyMember } from 'src/family-members/entities/family-member.entity';
import { User } from 'src/auth/entities/auth.entity';

/**
 * Active staff with their own login (Staff.accountId, distinct from
 * the business owner) — these are the people who'd actually notice a
 * business disappearing out from under them. Used by both
 * AdminAccountsService.softDelete (immediate notice) and
 * PurgeDeletedAccountsJob's 7-day reminder (same audience, again).
 */
export async function findActiveStaffAccountIds(
  staffRepo: Repository<Staff>,
  businessId: string,
): Promise<string[]> {
  const rows = await staffRepo.find({
    where: { businessId, status: StaffStatus.ACTIVE, accountId: Not(IsNull()) },
  });
  return [
    ...new Set(rows.map((r) => r.accountId).filter((id): id is string => !!id)),
  ];
}

/**
 * Family members who are "linked" to a real, still-existing (not
 * soft-deleted) account of their own — i.e. not just a named
 * dependent with no login, and excluding the family owner's own id
 * (they're notified separately, as the primary soft-delete target).
 */
export async function findLinkedFamilyMemberAccountIds(
  familyMemberRepo: Repository<FamilyMember>,
  userRepo: Repository<User>,
  familyId: string,
  ownerAccountId: string,
): Promise<string[]> {
  const members = await familyMemberRepo
    .createQueryBuilder('m')
    .where('m.family_id = :familyId', { familyId })
    .andWhere('m.account_id IS NOT NULL')
    .andWhere('m.account_id != :ownerAccountId', { ownerAccountId })
    .getMany();

  const candidateIds = [...new Set(members.map((m) => m.account_id))];
  if (candidateIds.length === 0) {
    return [];
  }

  const realUsers = await userRepo.find({
    where: { id: In(candidateIds), deletedAt: IsNull() },
  });
  return realUsers.map((u) => u.id);
}
