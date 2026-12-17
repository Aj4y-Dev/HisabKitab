import {
  Injectable,
  NotFoundException,
  ConflictException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Staff, StaffStatus } from './entities/staff.entity';
import { Business } from 'src/businesses/entities/business.entity';
import { CreateStaffDto } from './dto/create-staff.dto';
import { UpdateStaffDto } from './dto/update-staff.dto';
import { InviteStaffDto } from './dto/invite-staff.dto';
import { StaffInviteCreatedDto } from './dto/staff-invite-response.dto';
import { MailService } from 'src/common/mail/mail.service';
import {
  INVITE_TOKEN_TTL_MS,
  buildInviteAcceptUrl,
  generateInviteToken,
  hashInviteToken,
} from 'src/common/utils/invite-token.util';

@Injectable()
export class StaffService {
  constructor(
    @InjectRepository(Staff)
    private readonly staffRepo: Repository<Staff>,
    @InjectRepository(Business)
    private readonly businessRepo: Repository<Business>,
    private readonly mailService: MailService,
  ) {}

  async create(businessId: string, dto: CreateStaffDto): Promise<Staff> {
    const staff = this.staffRepo.create({
      ...dto,
      businessId,
      status: dto.status ?? StaffStatus.INVITED,
    });
    return this.staffRepo.save(staff);
  }

  async findAll(businessId: string): Promise<Staff[]> {
    return this.staffRepo.find({
      where: { businessId },
      order: { joinedAt: 'DESC' },
    });
  }

  async findOne(id: string, businessId: string): Promise<Staff> {
    const staff = await this.staffRepo.findOne({
      where: { id, businessId },
    });

    if (!staff) {
      throw new NotFoundException('Staff member not found');
    }

    return staff;
  }

  async update(
    id: string,
    businessId: string,
    dto: UpdateStaffDto,
  ): Promise<Staff> {
    const staff = await this.findOne(id, businessId);
    Object.assign(staff, dto);
    return this.staffRepo.save(staff);
  }

  async remove(id: string, businessId: string): Promise<void> {
    const staff = await this.findOne(id, businessId);
    await this.staffRepo.remove(staff);
  }

  /**
   * Links a staff record to a real User account — e.g. after they accept
   * an invite email and complete registration/login.
   */
  async linkAccount(
    id: string,
    businessId: string,
    accountId: string,
  ): Promise<Staff> {
    const staff = await this.findOne(id, businessId);

    if (staff.accountId) {
      throw new ConflictException('Staff member already linked to an account');
    }

    // Safe: `staff` (above) is fetched with no `relations` option, and
    // Staff doesn't even have an `account` relation loaded anywhere in
    // this class — the `relations: { account: true }` the lint rule
    // is seeing belongs to invite()'s unrelated Business.account
    // lookup (a different entity entirely), not Staff.account.
    // eslint-disable-next-line local/no-stale-relation-fk
    staff.accountId = accountId;
    staff.status = StaffStatus.ACTIVE;
    return this.staffRepo.save(staff);
  }

  /**
   * backend-gaps.md #2: POST /businesses/:businessId/staff/invite.
   * Creates an INVITED Staff row (no accountId yet — see linkAccount,
   * run by acceptInvite below once the invitee is authenticated) and
   * emails them an accept link, if an email was given. `name` has no
   * real value yet at invite time, so it's seeded from whichever of
   * email/phone was given — editable later via the normal staff PATCH.
   */
  async invite(
    businessId: string,
    dto: InviteStaffDto,
  ): Promise<StaffInviteCreatedDto> {
    if (!dto.email && !dto.phone) {
      throw new BadRequestException('Either email or phone is required');
    }

    const business = await this.businessRepo.findOne({
      where: { id: businessId },
      relations: { account: true },
    });
    if (!business) {
      throw new NotFoundException('Business not found');
    }

    const rawToken = generateInviteToken();
    const staff = await this.staffRepo.save(
      this.staffRepo.create({
        businessId,
        name: dto.email ?? dto.phone!,
        email: dto.email,
        phone: dto.phone,
        role: dto.role,
        status: StaffStatus.INVITED,
        inviteTokenHash: hashInviteToken(rawToken),
        inviteTokenExpires: new Date(Date.now() + INVITE_TOKEN_TTL_MS),
      }),
    );

    if (dto.email) {
      await this.mailService.sendStaffInvite(
        dto.email,
        buildInviteAcceptUrl(rawToken),
        business.name,
        dto.role,
      );
    }
    // No SMS delivery exists in this codebase today — a phone-only
    // invite is recorded (so the staff list shows it pending) but isn't
    // actually delivered anywhere yet.

    return {
      id: staff.id,
      status: 'pending',
      invitedAt: staff.joinedAt.toISOString(),
    };
  }

  /** Regenerates and re-sends the invite token — refuses once accepted. */
  async resendInvite(
    id: string,
    businessId: string,
  ): Promise<StaffInviteCreatedDto> {
    const staff = await this.findOne(id, businessId);
    if (staff.status !== StaffStatus.INVITED || staff.accountId) {
      throw new BadRequestException(
        'This staff member has already accepted their invite',
      );
    }
    if (!staff.email) {
      throw new BadRequestException(
        'This invite has no email on file to resend to',
      );
    }

    const business = await this.businessRepo.findOneOrFail({
      where: { id: businessId },
    });

    const rawToken = generateInviteToken();
    staff.inviteTokenHash = hashInviteToken(rawToken);
    staff.inviteTokenExpires = new Date(Date.now() + INVITE_TOKEN_TTL_MS);
    await this.staffRepo.save(staff);

    await this.mailService.sendStaffInvite(
      staff.email,
      buildInviteAcceptUrl(rawToken),
      business.name,
      staff.role ?? 'staff',
    );

    return {
      id: staff.id,
      status: 'pending',
      invitedAt: staff.joinedAt.toISOString(),
    };
  }
}
