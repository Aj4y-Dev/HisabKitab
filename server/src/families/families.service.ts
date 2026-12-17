import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Not, Repository } from 'typeorm';
import { Family, FamilyStatus, PrivacyMode } from './entities/family.entity';
import {
  FamilyMember,
  FamilyMemberRole,
} from 'src/family-members/entities/family-member.entity';
import { CreateFamilyDto } from './dto/create-family.dto';
import { UpdateFamilyDto } from './dto/update-family.dto';
import { throwWorkspaceSuspended } from 'src/common/access-control/workspace-suspended.util';
import type { FamilyViewer } from 'src/common/access-control/family-access.service';

export type FamilyWithMyRole = Family & { myRole: string };

@Injectable()
export class FamilyService {
  constructor(
    @InjectRepository(Family)
    private readonly familyRepo: Repository<Family>,
    @InjectRepository(FamilyMember)
    private readonly familyMemberRepo: Repository<FamilyMember>,
  ) {}

  async create(accountId: string, dto: CreateFamilyDto): Promise<Family> {
    const family = this.familyRepo.create({
      ...dto,
      accountId,
    });
    return this.familyRepo.save(family);
  }

  /**
   * backend-gaps.md #39: the owned list plus every family the caller
   * is a linked FamilyMember of — previously only owned families were
   * ever returned, so a non-owner member had no way to see a family
   * they belong to in their own "my workspaces" list. `myRole`
   * mirrors FamilyAccessGuard's own `request.familyRole` convention
   * exactly ('OWNER', or the member's own role: 'admin'/'adult'/
   * 'child').
   */
  async findAll(accountId: string): Promise<FamilyWithMyRole[]> {
    const owned = await this.familyRepo.find({
      where: { accountId },
      order: { createdAt: 'DESC' },
    });
    const ownedIds = new Set(owned.map((f) => f.id));

    const memberships = await this.familyMemberRepo.find({
      where: { account_id: accountId },
    });
    const memberFamilyIds = [
      ...new Set(memberships.map((m) => m.family_id)),
    ].filter((id) => !ownedIds.has(id));
    const roleByFamilyId = new Map(
      memberships.map((m) => [m.family_id, m.role ?? FamilyMemberRole.ADULT]),
    );
    const memberFamilies = memberFamilyIds.length
      ? await this.familyRepo.find({ where: { id: In(memberFamilyIds) } })
      : [];

    const rows: FamilyWithMyRole[] = [
      ...owned.map((f) => ({ ...f, myRole: 'OWNER' })),
      ...memberFamilies.map((f) => ({
        ...f,
        myRole: roleByFamilyId.get(f.id) ?? FamilyMemberRole.ADULT,
      })),
    ];
    rows.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
    return rows;
  }

  async findOne(id: string, accountId: string): Promise<Family> {
    const family = await this.familyRepo.findOne({
      where: { id, accountId },
    });

    if (!family) {
      throw new NotFoundException('Family not found');
    }

    // Phase 2 account status guard — see the matching check in
    // BusinessAccessService. This is the one place every direct
    // family CRUD operation (update/remove/updatePrivacyMode all call
    // findOne first) already loads the Family row. Phase 2.5 adds
    // FamilyAccessService/FamilyAccessGuard so sub-resources (budgets,
    // bills, loans, savings goals, allowances, family income/expense,
    // members) get the same check — see that service for the
    // equivalent.
    if (family.status === FamilyStatus.SUSPENDED) {
      throwWorkspaceSuspended('family');
    }

    return family;
  }

  async update(
    id: string,
    accountId: string,
    dto: UpdateFamilyDto,
  ): Promise<Family> {
    const family = await this.findOne(id, accountId);
    Object.assign(family, dto);
    return this.familyRepo.save(family);
  }

  async remove(id: string, accountId: string): Promise<void> {
    const family = await this.findOne(id, accountId);
    await this.familyRepo.remove(family);
  }

  async updatePrivacyMode(
    id: string,
    accountId: string,
    privacyMode: PrivacyMode,
  ): Promise<Family> {
    const family = await this.findOne(id, accountId);
    family.privacyMode = privacyMode;
    return this.familyRepo.save(family);
  }

  /**
   * backend-gaps.md #39: self-service "leave this family" for a
   * non-owner. `viewer` is exactly what FamilyAccessGuard already
   * resolved for this same :familyId — reused rather than re-queried.
   * The owner (viewer.role === 'admin' with no FamilyMember row, i.e.
   * memberId === null) can never leave — there's no transfer-ownership
   * feature; delete the family instead. A co-admin FamilyMember (role
   * === ADMIN, a linked non-owner account) can leave UNLESS they're
   * the only one — the owner's own built-in admin standing doesn't
   * count here, since the whole point is making sure someone is still
   * actively holding the role day-to-day. Hard-deletes the row, same
   * as FamilyMembersService.remove()'s owner-initiated removal — this
   * is the self-service trigger for the identical action, not a new
   * removal semantic.
   */
  async leave(familyId: string, viewer: FamilyViewer): Promise<void> {
    if (viewer.role === 'admin' && viewer.memberId === null) {
      throw new BadRequestException(
        'The owner cannot leave their own family — delete it instead.',
      );
    }

    const member = await this.familyMemberRepo.findOne({
      where: { id: viewer.memberId ?? '', family_id: familyId },
    });
    if (!member) {
      throw new NotFoundException('You are not a member of this family');
    }

    if (member.role === FamilyMemberRole.ADMIN) {
      const otherAdmins = await this.familyMemberRepo.count({
        where: {
          family_id: familyId,
          role: FamilyMemberRole.ADMIN,
          id: Not(member.id),
        },
      });
      if (otherAdmins === 0) {
        throw new BadRequestException(
          'You are the last admin of this family — transfer the admin role to another member before leaving.',
        );
      }
    }

    await this.familyMemberRepo.delete({ id: member.id, family_id: familyId });
  }
}
