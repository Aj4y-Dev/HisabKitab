import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';

import {
  FamilyMember,
  FamilyMemberStatus,
} from './entities/family-member.entity';
import { Family } from 'src/families/entities/family.entity';
import { CreateFamilyMemberDto } from './dto/create-family-member.dto';
import { UpdateFamilyMemberDto } from './dto/update-family-member.dto';
import { MailService } from 'src/common/mail/mail.service';
import {
  INVITE_TOKEN_TTL_MS,
  buildInviteAcceptUrl,
  generateInviteToken,
  hashInviteToken,
} from 'src/common/utils/invite-token.util';

@Injectable()
export class FamilyMembersService {
  constructor(
    @InjectRepository(FamilyMember)
    private readonly familyMemberRepository: Repository<FamilyMember>,
    @InjectRepository(Family)
    private readonly familyRepository: Repository<Family>,
    private readonly mailService: MailService,
  ) {}

  async create(
    familyId: string,
    createFamilyMemberDto: CreateFamilyMemberDto,
  ): Promise<FamilyMember> {
    const familyMember = this.familyMemberRepository.create({
      ...createFamilyMemberDto,
      family_id: familyId,
    });

    return this.familyMemberRepository.save(familyMember);
  }

  async findAll(familyId: string): Promise<FamilyMember[]> {
    return this.familyMemberRepository.find({
      where: { family_id: familyId },
    });
  }

  async findOne(id: string, familyId: string): Promise<FamilyMember> {
    const familyMember = await this.familyMemberRepository.findOne({
      where: { id, family_id: familyId },
    });

    if (!familyMember) {
      throw new NotFoundException(`Family member ${id} not found`);
    }

    return familyMember;
  }

  async update(
    id: string,
    familyId: string,
    updateFamilyMemberDto: UpdateFamilyMemberDto,
  ): Promise<FamilyMember> {
    const familyMember = await this.findOne(id, familyId);

    Object.assign(familyMember, updateFamilyMemberDto);

    return this.familyMemberRepository.save(familyMember);
  }

  async remove(id: string, familyId: string): Promise<void> {
    const familyMember = await this.findOne(id, familyId);

    await this.familyMemberRepository.remove(familyMember);
  }

  /**
   * Links a tracked-only member to a real User account — the
   * invite-to-claim counterpart of StaffService.linkAccount, called by
   * the unified invite flow (src/invite) once the invitee is
   * authenticated.
   */
  async linkAccount(
    id: string,
    familyId: string,
    accountId: string,
  ): Promise<FamilyMember> {
    const member = await this.findOne(id, familyId);

    if (member.account_id) {
      throw new ConflictException(
        'This family member is already linked to an account',
      );
    }

    member.account_id = accountId;
    member.status = FamilyMemberStatus.ACTIVE;
    return this.familyMemberRepository.save(member);
  }

  /**
   * backend-gaps.md #30: invites a "tracked only" member (no
   * `account_id` — gap #6) to claim an account of their own, via the
   * same unified token flow staff invites use (gap #34,
   * src/invite). `400` if the member has neither email nor phone on
   * file, or already has an account.
   */
  async inviteToClaimAccount(
    id: string,
    familyId: string,
  ): Promise<{ message: string }> {
    const member = await this.findOne(id, familyId);

    if (member.account_id) {
      throw new BadRequestException('This member already has a linked account');
    }
    if (!member.email && !member.phone) {
      throw new BadRequestException(
        'Add an email or phone number before inviting.',
      );
    }

    const family = await this.familyRepository.findOneOrFail({
      where: { id: familyId },
    });

    const rawToken = generateInviteToken();
    member.status = FamilyMemberStatus.INVITED;
    member.inviteTokenHash = hashInviteToken(rawToken);
    member.inviteTokenExpires = new Date(Date.now() + INVITE_TOKEN_TTL_MS);
    await this.familyMemberRepository.save(member);

    if (member.email) {
      await this.mailService.sendFamilyMemberInvite(
        member.email,
        buildInviteAcceptUrl(rawToken),
        family.name,
        member.role ?? 'member',
      );
    }
    // Same as the staff flow — no SMS provider exists in this codebase,
    // so a phone-only invite is recorded but not actually delivered.

    return { message: 'Invite sent.' };
  }
}
