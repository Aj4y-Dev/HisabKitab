import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import * as requestIp from 'request-ip';

/**
 * Optional — only restricts anything if ADMIN_IP_ALLOWLIST is set (comma-
 * separated literal IPs; no CIDR matching in this pass). Applied on the
 * whole admin auth controller, including login, since that's the one
 * admin endpoint reachable with no token at all.
 */
@Injectable()
export class AdminIpAllowlistGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const raw = process.env.ADMIN_IP_ALLOWLIST;
    if (!raw) {
      return true;
    }

    const allowlist = raw
      .split(',')
      .map((ip) => ip.trim())
      .filter(Boolean);
    if (allowlist.length === 0) {
      return true;
    }

    const request = context.switchToHttp().getRequest();
    const clientIp = requestIp.getClientIp(request);

    if (!clientIp || !allowlist.includes(clientIp)) {
      throw new ForbiddenException('IP address not allowed');
    }

    return true;
  }
}
