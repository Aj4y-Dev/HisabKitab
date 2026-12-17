import { Not, Repository } from 'typeorm';
import { User } from 'src/auth/entities/auth.entity';
import {
  Business,
  BusinessStatus,
} from 'src/businesses/entities/business.entity';
import { Family, FamilyStatus } from 'src/families/entities/family.entity';
import { Staff } from 'src/staff/entities/staff.entity';
import { FamilyMember } from 'src/family-members/entities/family-member.entity';
import { NotificationsService } from 'src/notifications/notifications.service';
import {
  SYSTEM_ACTOR_ID,
  SYSTEM_SUSPENSION_REASON_ACCOUNT_DELETED,
} from 'src/common/constants/system-actor.const';
import {
  findActiveStaffAccountIds,
  findLinkedFamilyMemberAccountIds,
} from './affected-workspace-users.util';

export interface SuspendOwnedWorkspacesDeps {
  businessRepo: Repository<Business>;
  familyRepo: Repository<Family>;
  staffRepo: Repository<Staff>;
  familyMemberRepo: Repository<FamilyMember>;
  userRepo: Repository<User>;
  notificationsService: NotificationsService;
}

/**
 * Suspends every business/family an account owns and notifies their
 * staff/family members — used whenever an account is soft-deleted,
 * whether an admin triggered it (AdminAccountsService.softDelete) or
 * the account holder deleted their own account
 * (AuthService.deleteOwnAccount). Also reused, via `notifyOnly`, by
 * PurgeDeletedAccountsJob's 7-day-before-purge reminder (same
 * audience, notified again, nothing re-suspended).
 *
 * Never includes WHY the account was deleted or any admin note.
 */
export async function suspendOwnedWorkspacesAndNotify(
  deps: SuspendOwnedWorkspacesDeps,
  accountId: string,
  purgeDate: Date,
  notifyOnly = false,
): Promise<void> {
  const {
    businessRepo,
    familyRepo,
    staffRepo,
    familyMemberRepo,
    userRepo,
    notificationsService,
  } = deps;
  const purgeDateLabel = purgeDate.toISOString().slice(0, 10);

  const businesses = await businessRepo.find({
    where: notifyOnly
      ? { accountId }
      : { accountId, status: Not(BusinessStatus.SUSPENDED) },
  });
  for (const business of businesses) {
    if (!notifyOnly) {
      business.status = BusinessStatus.SUSPENDED;
      business.suspendedAt = new Date();
      business.suspendedReason = SYSTEM_SUSPENSION_REASON_ACCOUNT_DELETED;
      business.suspendedBy = SYSTEM_ACTOR_ID;
      await businessRepo.save(business);
    }

    const staffAccountIds = await findActiveStaffAccountIds(
      staffRepo,
      business.id,
    );
    for (const staffAccountId of staffAccountIds) {
      await notificationsService.create({
        recipientId: staffAccountId,
        eventType: 'WORKSPACE_SUSPENDED_ACCOUNT_DELETED',
        title: 'Business suspended',
        body: `This business is suspended and will be permanently deleted on ${purgeDateLabel} unless the owner's account is restored before then.`,
        workspaceType: 'BUSINESS',
        workspaceId: business.id,
      });
    }
  }

  const families = await familyRepo.find({
    where: notifyOnly
      ? { accountId }
      : { accountId, status: Not(FamilyStatus.SUSPENDED) },
  });
  for (const family of families) {
    if (!notifyOnly) {
      family.status = FamilyStatus.SUSPENDED;
      family.suspendedAt = new Date();
      family.suspendedReason = SYSTEM_SUSPENSION_REASON_ACCOUNT_DELETED;
      family.suspendedBy = SYSTEM_ACTOR_ID;
      await familyRepo.save(family);
    }

    const memberAccountIds = await findLinkedFamilyMemberAccountIds(
      familyMemberRepo,
      userRepo,
      family.id,
      accountId,
    );
    for (const memberAccountId of memberAccountIds) {
      await notificationsService.create({
        recipientId: memberAccountId,
        eventType: 'WORKSPACE_SUSPENDED_ACCOUNT_DELETED',
        title: 'Family suspended',
        body: `This family is suspended and will be permanently deleted on ${purgeDateLabel} unless the owner's account is restored before then.`,
        workspaceType: 'FAMILY',
        workspaceId: family.id,
      });
    }
  }
}
