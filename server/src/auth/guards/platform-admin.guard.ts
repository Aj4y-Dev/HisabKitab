import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import type { Request } from 'express';
import { User } from '../entities/auth.entity';

/**
 * Platform-level admin check — distinct from BusinessAccessGuard's
 * OWNER/staff-role check, which is per-business. This gates endpoints that
 * act on behalf of the platform itself (e.g. manually granting/overriding a
 * subscription plan) rather than on a specific business. Backed by
 * User.isSuperadmin, which is DB-only and never exposed/settable via any
 * endpoint.
 */
@Injectable()
export class PlatformAdminGuard implements CanActivate {
  constructor(
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<Request>();
    const userId = request.user?.id;

    if (!userId) {
      throw new ForbiddenException('Not authenticated');
    }

    const user = await this.userRepo.findOne({ where: { id: userId } });

    if (!user?.isSuperadmin) {
      throw new ForbiddenException('Platform admin access required');
    }

    return true;
  }
}
