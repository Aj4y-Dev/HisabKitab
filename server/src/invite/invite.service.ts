import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Staff, StaffStatus } from 'src/staff/entities/staff.entity';
import {
  FamilyMember,
  FamilyMemberStatus,
} from 'src/family-members/entities/family-member.entity';
import { User } from 'src/auth/entities/auth.entity';
import { StaffService } from 'src/staff/staff.service';
import { FamilyMembersService } from 'src/family-members/family-members.service';
import { hashInviteToken } from 'src/common/utils/invite-token.util';
import { InviteDetailsDto, InviteState } from './dto/invite-details.dto';
import { InviteAcceptedDto } from './dto/invite-accepted.dto';

function computeState(
  status: StaffStatus | FamilyMemberStatus | null,
  expiresAt: Date | null,
): InviteState {
  if (status === StaffStatus.ACTIVE || status === FamilyMemberStatus.ACTIVE) {
    return 'accepted';
  }
  if (
    status === StaffStatus.DECLINED ||
    status === FamilyMemberStatus.DECLINED
  ) {
    return 'declined';
  }
  if (!expiresAt || expiresAt.getTime() < Date.now()) {
    return 'expired';
  }
  return 'pending';
}

/**
 * backend-gaps.md #34: generalizes staff invites (gap #2) and the
 * family-member "invite to link account" action (gap #30) behind one
 * `/invite/:token` flow with a `type` discriminant — the token itself
 * lives on whichever row it was issued for (`Staff.inviteTokenHash` or
 * `FamilyMember.inviteTokenHash`), not a separate shared table; this
 * service is just the one place that knows to check both.
 */
@Injectable()
export class InviteService {
  constructor(
    @InjectRepository(Staff)
    private readonly staffRepo: Repository<Staff>,
    @InjectRepository(FamilyMember)
    private readonly familyMemberRepo: Repository<FamilyMember>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    private readonly staffService: StaffService,
    private readonly familyMembersService: FamilyMembersService,
  ) {}

  private async findStaffByHash(hash: string): Promise<Staff | null> {
    return this.staffRepo
      .createQueryBuilder('staff')
      .addSelect(['staff.inviteTokenHash', 'staff.inviteTokenExpires'])
      .leftJoinAndSelect('staff.business', 'business')
      .leftJoinAndSelect('business.account', 'account')
      .where('staff.inviteTokenHash = :hash', { hash })
      .getOne();
  }

  private async findMemberByHash(hash: string): Promise<FamilyMember | null> {
    return this.familyMemberRepo
      .createQueryBuilder('member')
      .addSelect(['member.inviteTokenHash', 'member.inviteTokenExpires'])
      .leftJoinAndSelect('member.family', 'family')
      .leftJoinAndSelect('family.account', 'account')
      .where('member.inviteTokenHash = :hash', { hash })
      .getOne();
  }

  async resolve(token: string): Promise<InviteDetailsDto> {
    const hash = hashInviteToken(token);

    const staff = await this.findStaffByHash(hash);
    if (staff) {
      return {
        token,
        type: 'staff',
        state: computeState(staff.status, staff.inviteTokenExpires),
        workspaceId: staff.businessId,
        workspaceName: staff.business.name,
        inviterName: staff.business.account.fullName,
        role: staff.role ?? 'staff',
        invitedIdentity: null,
        expiresAt: staff.inviteTokenExpires?.toISOString() ?? '',
      };
    }

    const member = await this.findMemberByHash(hash);
    if (member) {
      return {
        token,
        type: 'family_member',
        state: computeState(member.status, member.inviteTokenExpires),
        workspaceId: member.family_id,
        workspaceName: member.family.name,
        inviterName: member.family.account.fullName,
        role: member.role ?? 'member',
        invitedIdentity: null,
        expiresAt: member.inviteTokenExpires?.toISOString() ?? '',
      };
    }

    return {
      token,
      type: 'staff',
      state: 'invalid',
      workspaceId: '',
      workspaceName: '',
      inviterName: '',
      role: '',
      invitedIdentity: null,
      expiresAt: '',
    };
  }

  /**
   * The caller must already be authenticated (controller requires it).
   * Rejects with a specific reason for every non-"pending" state
   * instead of a generic failure — `wrong-identity` (the invite names
   * a different email/phone than the caller's own account) and
   * `already-member` (the caller already has a separate membership in
   * this exact workspace) are both checked here, not in `resolve`,
   * since neither can be known without knowing who's asking.
   */
  async accept(token: string, accountId: string): Promise<InviteAcceptedDto> {
    const hash = hashInviteToken(token);
    const user = await this.userRepo.findOneOrFail({
      where: { id: accountId },
    });

    const staff = await this.findStaffByHash(hash);
    if (staff) {
      this.assertPending(staff.status, staff.inviteTokenExpires);
      this.assertIdentityMatches(staff.email, staff.phone, user);

      const alreadyMember = await this.staffRepo.exists({
        where: { businessId: staff.businessId, accountId: user.id },
      });
      if (alreadyMember) {
        throw new ConflictException({
          message: 'You already have a membership in this business',
          code: 'ALREADY_MEMBER',
        });
      }

      await this.staffService.linkAccount(staff.id, staff.businessId, user.id);
      return {
        type: 'staff',
        workspaceId: staff.businessId,
        workspaceName: staff.business.name,
        role: staff.role ?? 'staff',
      };
    }

    const member = await this.findMemberByHash(hash);
    if (member) {
      this.assertPending(member.status, member.inviteTokenExpires);
      this.assertIdentityMatches(member.email, member.phone, user);

      const alreadyMember = await this.familyMemberRepo.exists({
        where: { family_id: member.family_id, account_id: user.id },
      });
      if (alreadyMember) {
        throw new ConflictException({
          message: 'You already have a membership in this family',
          code: 'ALREADY_MEMBER',
        });
      }

      await this.familyMembersService.linkAccount(
        member.id,
        member.family_id,
        user.id,
      );
      return {
        type: 'family_member',
        workspaceId: member.family_id,
        workspaceName: member.family.name,
        role: member.role ?? 'member',
      };
    }

    throw new BadRequestException('Invalid or expired invite link');
  }

  /** No auth required — declining an invite you never created an account for must stay reachable. */
  async decline(token: string): Promise<{ message: string }> {
    const hash = hashInviteToken(token);

    const staff = await this.findStaffByHash(hash);
    if (staff) {
      this.assertPending(staff.status, staff.inviteTokenExpires);
      staff.status = StaffStatus.DECLINED;
      await this.staffRepo.save(staff);
      return { message: 'Invite declined.' };
    }

    const member = await this.findMemberByHash(hash);
    if (member) {
      this.assertPending(member.status, member.inviteTokenExpires);
      member.status = FamilyMemberStatus.DECLINED;
      await this.familyMemberRepo.save(member);
      return { message: 'Invite declined.' };
    }

    throw new BadRequestException('Invalid or expired invite link');
  }

  private assertPending(
    status: StaffStatus | FamilyMemberStatus | null,
    expiresAt: Date | null,
  ): void {
    const state = computeState(status, expiresAt);
    if (state === 'accepted') {
      throw new BadRequestException('This invite has already been accepted');
    }
    if (state === 'declined') {
      throw new BadRequestException('This invite has already been declined');
    }
    if (state === 'expired') {
      throw new BadRequestException('This invite has expired');
    }
  }

  private assertIdentityMatches(
    invitedEmail: string | null | undefined,
    invitedPhone: string | null | undefined,
    user: User,
  ): void {
    if (!invitedEmail && !invitedPhone) {
      return;
    }

    const emailMatches =
      !!invitedEmail &&
      !!user.email &&
      invitedEmail.toLowerCase() === user.email.toLowerCase();
    const phoneMatches =
      !!invitedPhone && !!user.phone && invitedPhone === user.phone;

    if (!emailMatches && !phoneMatches) {
      throw new ForbiddenException({
        message: `This invite is for ${invitedEmail ?? invitedPhone}`,
        code: 'WRONG_IDENTITY',
        invitedIdentity: invitedEmail ?? invitedPhone ?? null,
      });
    }
  }
}
