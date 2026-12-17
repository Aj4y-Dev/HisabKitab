import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Not, Repository } from 'typeorm';
import * as bcrypt from 'bcrypt';
import * as crypto from 'crypto';
import { PlatformAdmin } from 'src/admin-auth/entities/platform-admin.entity';
import { AdminSession } from 'src/admin-auth/entities/admin-session.entity';
import { AdminRole } from 'src/admin-rbac/entities/admin-role.entity';
import { AdminRoleName } from 'src/admin-rbac/enums';
import {
  AdminAuthService,
  ADMIN_BCRYPT_ROUNDS,
} from 'src/admin-auth/admin-auth.service';
import { MailService } from 'src/common/mail/mail.service';
import { generateForgetToken } from 'src/common/utils/generate-forgetToken';
import { setRelation } from 'src/common/utils/relation.util';
import { paginate } from 'src/common/pagination/paginated-result.interface';
import { InviteAdminDto } from './dto/invite-admin.dto';
import { AcceptAdminInviteDto } from './dto/accept-admin-invite.dto';
import { ChangeAdminRoleDto } from './dto/change-admin-role.dto';
import {
  AdminListQueryDto,
  AdminStatusFilter,
} from './dto/admin-list-query.dto';

const INVITE_TOKEN_TTL_MS = 24 * 60 * 60 * 1000;

function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

/**
 * The full "admins" CRUD surface — invite a new admin, list/deactivate
 * admins, change role, reset MFA. Every action here is reachable only
 * via the `admins:*` permission family, which (same as reset-mfa
 * before it) is granted to no seeded role except SUPER_ADMIN's '*':'*'
 * wildcard — see scripts/seed-admin-rbac.ts. accept-invite is the one
 * public exception (no admin session exists yet at that point) — see
 * AdminManagementController's guard layout.
 */
@Injectable()
export class AdminManagementService {
  constructor(
    @InjectRepository(PlatformAdmin)
    private readonly adminRepo: Repository<PlatformAdmin>,
    @InjectRepository(AdminSession)
    private readonly sessionRepo: Repository<AdminSession>,
    @InjectRepository(AdminRole)
    private readonly roleRepo: Repository<AdminRole>,
    private readonly adminAuthService: AdminAuthService,
    private readonly mailService: MailService,
  ) {}

  private buildAcceptUrl(rawToken: string): string {
    return `${process.env.FRONTEND_URL}/admin/accept-invite?token=${rawToken}`;
  }

  /**
   * How many OTHER active admins hold this role — used to block
   * demoting/deactivating the last active SUPER_ADMIN. Excludes
   * `excludeAdminId` so the check reflects "if this action goes
   * through, would zero remain."
   */
  private async countOtherActiveAdminsWithRole(
    roleId: string,
    excludeAdminId: string,
  ): Promise<number> {
    return this.adminRepo.count({
      where: { roleId, isActive: true, id: Not(excludeAdminId) },
    });
  }

  async listAdmins(query: AdminListQueryDto) {
    const { page, limit, search, from, to, status, roleId } = query;
    const qb = this.adminRepo
      .createQueryBuilder('admin')
      .leftJoinAndSelect('admin.role', 'role')
      .addSelect('admin.passwordHash');

    if (status === AdminStatusFilter.ACTIVE) {
      qb.andWhere('admin.isActive = true');
    } else if (status === AdminStatusFilter.INACTIVE) {
      qb.andWhere('admin.isActive = false');
    }
    if (roleId) {
      qb.andWhere('admin.roleId = :roleId', { roleId });
    }
    if (search) {
      qb.andWhere(
        '(admin.email ILIKE :search OR admin.fullName ILIKE :search)',
        { search: `%${search}%` },
      );
    }
    if (from) {
      qb.andWhere('admin.createdAt >= :from', { from });
    }
    if (to) {
      qb.andWhere('admin.createdAt <= :to', { to });
    }

    qb.orderBy('admin.createdAt', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    const [rows, total] = await qb.getManyAndCount();
    const data = rows.map((a) => ({
      ...this.adminAuthService.toSafeProfile(a),
      // Lets the caller tell "invited, not yet accepted" apart from a
      // fully set-up admin — the only thing resendInvite actually
      // needs to decide whether it's still allowed to run. Never the
      // hash itself, just whether one exists.
      inviteAccepted: a.passwordHash !== null,
    }));
    return paginate(data, total, page, limit);
  }

  async inviteAdmin(dto: InviteAdminDto) {
    const existing = await this.adminRepo.findOne({
      where: { email: dto.email },
    });
    if (existing) {
      throw new BadRequestException('An admin with this email already exists.');
    }

    const role = await this.roleRepo.findOne({ where: { id: dto.roleId } });
    if (!role) {
      throw new BadRequestException('Invalid role.');
    }

    const rawToken = generateForgetToken();
    const admin = await this.adminRepo.save(
      this.adminRepo.create({
        email: dto.email,
        fullName: dto.fullName,
        roleId: role.id,
        passwordHash: null,
        isActive: true,
        mfaEnabled: false,
        inviteTokenHash: hashToken(rawToken),
        inviteTokenExpires: new Date(Date.now() + INVITE_TOKEN_TTL_MS),
      }),
    );

    await this.mailService.sendAdminInvite(
      dto.email,
      this.buildAcceptUrl(rawToken),
      role.name,
    );

    return {
      ...this.adminAuthService.toSafeProfile({ ...admin, role }),
      inviteAccepted: false,
    };
  }

  /**
   * Regenerates and re-sends the invite token — refuses once the
   * admin has actually set a password (accept-invite already ran),
   * same generic "there's nothing to resend" rather than any detail
   * about the original invite's state.
   */
  async resendInvite(targetAdminId: string) {
    const admin = await this.adminRepo
      .createQueryBuilder('admin')
      .leftJoinAndSelect('admin.role', 'role')
      .addSelect('admin.passwordHash')
      .where('admin.id = :id', { id: targetAdminId })
      .getOne();
    if (!admin) {
      throw new NotFoundException('Admin not found');
    }
    if (admin.passwordHash) {
      throw new BadRequestException('Admin has already accepted their invite.');
    }

    const rawToken = generateForgetToken();
    admin.inviteTokenHash = hashToken(rawToken);
    admin.inviteTokenExpires = new Date(Date.now() + INVITE_TOKEN_TTL_MS);
    await this.adminRepo.save(admin);

    await this.mailService.sendAdminInvite(
      admin.email,
      this.buildAcceptUrl(rawToken),
      admin.role.name,
    );

    return {
      ...this.adminAuthService.toSafeProfile(admin),
      inviteAccepted: false,
    };
  }

  /**
   * Public (see controller) — verifies the hash + expiry + that the
   * account is still active, sets the password, burns the token (one-
   * time use), and returns a 'pending' token so the new admin lands
   * directly in setup-mfa/verify-mfa, exactly like a first login.
   * Anything wrong gets the exact same generic rejection — no
   * enumeration signal between "no such token," "expired," and
   * "already used."
   */
  async acceptInvite(dto: AcceptAdminInviteDto) {
    // DTO validation (@IsNotEmpty) already guarantees this under the
    // real app's global ValidationPipe — this guard only matters if
    // something ever bypasses it, and turns that into the same clean
    // generic rejection rather than letting crypto's hash.update()
    // throw a raw TypeError on undefined.
    if (!dto.token) {
      throw new BadRequestException('Invalid or expired invite link.');
    }

    const admin = await this.adminRepo
      .createQueryBuilder('admin')
      .addSelect(['admin.inviteTokenHash', 'admin.inviteTokenExpires'])
      .where('admin.inviteTokenHash = :hashedToken', {
        hashedToken: hashToken(dto.token),
      })
      .andWhere('admin.inviteTokenExpires > :now', { now: new Date() })
      .getOne();

    if (!admin || !admin.isActive) {
      throw new BadRequestException('Invalid or expired invite link.');
    }

    admin.passwordHash = await bcrypt.hash(
      dto.newPassword,
      ADMIN_BCRYPT_ROUNDS,
    );
    admin.inviteTokenHash = null;
    admin.inviteTokenExpires = null;
    await this.adminRepo.save(admin);

    const preAuthToken = await this.adminAuthService.issuePendingToken(admin);

    return { preAuthToken, mfaSetupRequired: true };
  }

  async changeRole(
    targetAdminId: string,
    dto: ChangeAdminRoleDto,
    actingAdminId: string,
  ) {
    if (targetAdminId === actingAdminId) {
      throw new BadRequestException('Cannot change your own role.');
    }

    const target = await this.adminRepo.findOne({
      where: { id: targetAdminId },
      relations: { role: true },
    });
    if (!target) {
      throw new NotFoundException('Admin not found');
    }

    const newRole = await this.roleRepo.findOne({ where: { id: dto.roleId } });
    if (!newRole) {
      throw new BadRequestException('Invalid role.');
    }

    if (
      target.role.name === AdminRoleName.SUPER_ADMIN &&
      newRole.name !== AdminRoleName.SUPER_ADMIN
    ) {
      const othersCount = await this.countOtherActiveAdminsWithRole(
        target.roleId,
        targetAdminId,
      );
      if (othersCount === 0) {
        throw new BadRequestException(
          'Cannot change the role of the last active SUPER_ADMIN.',
        );
      }
    }

    // See docs/backend-overview.md's "Changing a relation" convention
    // — `target.role` was eager-loaded above (needed for the
    // SUPER_ADMIN guard check), so a scalar-only `roleId` write would
    // be silently ignored by save() in favor of the stale `target
    // .role`, while the response would've looked correct only because
    // toSafeProfile was handed `newRole` directly rather than
    // re-reading what was actually saved.
    setRelation(target, 'role', 'roleId', newRole);
    const saved = await this.adminRepo.save(target);

    return this.adminAuthService.toSafeProfile(saved);
  }

  /** Revokes every active session for the target — same immediate-cutover reasoning as suspendAccount/resetMfa. */
  async deactivateAdmin(targetAdminId: string, actingAdminId: string) {
    if (targetAdminId === actingAdminId) {
      throw new BadRequestException('Cannot deactivate your own account.');
    }

    const target = await this.adminRepo.findOne({
      where: { id: targetAdminId },
      relations: { role: true },
    });
    if (!target) {
      throw new NotFoundException('Admin not found');
    }
    if (!target.isActive) {
      throw new BadRequestException('Admin is already deactivated.');
    }

    if (target.role.name === AdminRoleName.SUPER_ADMIN) {
      const othersCount = await this.countOtherActiveAdminsWithRole(
        target.roleId,
        targetAdminId,
      );
      if (othersCount === 0) {
        throw new BadRequestException(
          'Cannot deactivate the last active SUPER_ADMIN.',
        );
      }
    }

    target.isActive = false;
    const saved = await this.adminRepo.save(target);

    await this.sessionRepo.update(
      { adminId: targetAdminId, revokedAt: IsNull() },
      { revokedAt: new Date() },
    );

    return this.adminAuthService.toSafeProfile(saved);
  }

  /**
   * Reverses deactivateAdmin. Deliberately does NOT restore MFA
   * enrollment or any session — clearing the TOTP secret means the
   * reactivated admin must run setup-mfa/verify-mfa from scratch on
   * their next login, same as a brand new admin, rather than silently
   * trusting whatever device/secret they had before a (possibly
   * security-motivated) deactivation. No session exists until they log
   * in again — deactivateAdmin already revoked every one, and nothing
   * here creates a new one.
   */
  async reactivateAdmin(targetAdminId: string) {
    const target = await this.adminRepo.findOne({
      where: { id: targetAdminId },
    });
    if (!target) {
      throw new NotFoundException('Admin not found');
    }
    if (target.isActive) {
      throw new BadRequestException('Admin is already active.');
    }

    target.isActive = true;
    target.mfaEnabled = false;
    target.mfaSecret = null;
    target.lastUsedTotpStep = null;
    const saved = await this.adminRepo.save(target);

    return this.adminAuthService.toSafeProfile(saved);
  }

  async resetMfa(targetAdminId: string): Promise<void> {
    await this.adminAuthService.resetMfa(targetAdminId);
  }
}
