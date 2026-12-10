import {
  Injectable,
  NotFoundException,
  ConflictException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import * as crypto from 'crypto';
import { Staff, StaffStatus } from './entities/staff.entity';
import { Business } from 'src/businesses/entities/business.entity';
import { CreateStaffDto } from './dto/create-staff.dto';
import { UpdateStaffDto } from './dto/update-staff.dto';
import { InviteStaffDto } from './dto/invite-staff.dto';
import {
  InviteTokenInfoDto,
  StaffInviteCreatedDto,
} from './dto/staff-invite-response.dto';
import { MailService } from 'src/common/mail/mail.service';

const INVITE_TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000;

function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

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

    staff.accountId = accountId;
    staff.status = StaffStatus.ACTIVE;
    return this.staffRepo.save(staff);
  }

  private buildAcceptUrl(rawToken: string): string {
    return `${process.env.FRONTEND_URL}/invite/${rawToken}`;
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

    const rawToken = crypto.randomBytes(32).toString('hex');
    const staff = await this.staffRepo.save(
      this.staffRepo.create({
        businessId,
        name: dto.email ?? dto.phone!,
        email: dto.email,
        phone: dto.phone,
        role: dto.role,
        status: StaffStatus.INVITED,
        inviteTokenHash: hashToken(rawToken),
        inviteTokenExpires: new Date(Date.now() + INVITE_TOKEN_TTL_MS),
      }),
    );

    if (dto.email) {
      await this.mailService.sendStaffInvite(
        dto.email,
        this.buildAcceptUrl(rawToken),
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

    const rawToken = crypto.randomBytes(32).toString('hex');
    staff.inviteTokenHash = hashToken(rawToken);
    staff.inviteTokenExpires = new Date(Date.now() + INVITE_TOKEN_TTL_MS);
    await this.staffRepo.save(staff);

    await this.mailService.sendStaffInvite(
      staff.email,
      this.buildAcceptUrl(rawToken),
      business.name,
      staff.role ?? 'staff',
    );

    return {
      id: staff.id,
      status: 'pending',
      invitedAt: staff.joinedAt.toISOString(),
    };
  }

  /**
   * GET /invite/:token (public) — resolves a token to invite context so
   * the accept page can render it before the user logs in or registers.
   * Same "invalid or expired" message either way — no enumeration signal.
   */
  async resolveInviteToken(token: string): Promise<InviteTokenInfoDto> {
    const staff = await this.staffRepo
      .createQueryBuilder('staff')
      .addSelect(['staff.inviteTokenHash', 'staff.inviteTokenExpires'])
      .leftJoinAndSelect('staff.business', 'business')
      .leftJoinAndSelect('business.account', 'account')
      .where('staff.inviteTokenHash = :hashedToken', {
        hashedToken: hashToken(token),
      })
      .andWhere('staff.inviteTokenExpires > :now', { now: new Date() })
      .getOne();

    if (!staff) {
      throw new BadRequestException('Invalid or expired invite link');
    }

    return {
      businessName: staff.business.name,
      role: staff.role ?? 'staff',
      inviterName: staff.business.account.fullName,
      expiresAt: staff.inviteTokenExpires!.toISOString(),
    };
  }

  /**
   * POST /invite/:token/accept — the caller must already be authenticated
   * (controller requires it); links their account via linkAccount and
   * burns the token. Same "invalid or expired" rejection as
   * resolveInviteToken for a bad/used/expired token.
   */
  async acceptInvite(token: string, accountId: string): Promise<Staff> {
    const staff = await this.staffRepo
      .createQueryBuilder('staff')
      .addSelect(['staff.inviteTokenHash', 'staff.inviteTokenExpires'])
      .where('staff.inviteTokenHash = :hashedToken', {
        hashedToken: hashToken(token),
      })
      .andWhere('staff.inviteTokenExpires > :now', { now: new Date() })
      .getOne();

    if (!staff) {
      throw new BadRequestException('Invalid or expired invite link');
    }

    // linkAccount runs (and can reject with ConflictException) BEFORE the
    // token is burned, so a failed accept doesn't strand the invitee with
    // a dead link they never successfully used.
    const linked = await this.linkAccount(staff.id, staff.businessId, accountId);
    linked.inviteTokenHash = null;
    linked.inviteTokenExpires = null;
    return this.staffRepo.save(linked);
  }
}
