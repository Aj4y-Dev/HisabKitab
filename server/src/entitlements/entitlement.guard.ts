import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import type { Request } from 'express';
import { Business } from 'src/businesses/entities/business.entity';
import { EntitlementService } from './entitlement.service';
import { REQUIRES_ENTITLEMENT_KEY } from './requires-entitlement.decorator';
import { ResourceType } from 'src/plans/enums';

/**
 * Applied once per controller (e.g. alongside BusinessAccessGuard) —
 * no-ops on any route not decorated with @RequiresEntitlement(). On a
 * route nested under :businessId, the limit is checked against the
 * BUSINESS OWNER's plan (not the caller's — a staff member creating a
 * product counts against the business owner's subscription, which is
 * the one that's actually paying), resolved by loading the Business row.
 * On a route with no :businessId (e.g. POST /businesses itself), the
 * caller IS the account being checked. businessId is also passed through
 * to EntitlementService for the one resource (STAFF) that's limited
 * per-business rather than account-total.
 */
@Injectable()
export class EntitlementGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly entitlementService: EntitlementService,
    @InjectRepository(Business)
    private readonly businessRepo: Repository<Business>,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const resource = this.reflector.getAllAndOverride<ResourceType>(
      REQUIRES_ENTITLEMENT_KEY,
      [context.getHandler(), context.getClass()],
    );

    if (!resource) {
      return true;
    }

    const request = context.switchToHttp().getRequest<Request>();
    const businessId = request.params?.businessId as string | undefined;

    let accountId: string | undefined;

    if (businessId) {
      const business = await this.businessRepo.findOne({
        where: { id: businessId },
      });
      // Missing/suspended business is BusinessAccessGuard's concern
      // (it runs first in every controller that uses this guard) — if
      // it somehow wasn't caught, just let the handler 404 naturally
      // rather than this guard throwing a confusing error of its own.
      if (!business) {
        return true;
      }
      accountId = business.accountId;
    } else {
      accountId = request.user?.id;
    }

    if (!accountId) {
      return true;
    }

    await this.entitlementService.assertWithinLimit(
      accountId,
      resource,
      businessId,
    );
    return true;
  }
}
