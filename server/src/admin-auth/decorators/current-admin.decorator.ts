import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import { AdminUser } from '../types/admin-user.type';

export const CurrentAdmin = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AdminUser => {
    const request = ctx.switchToHttp().getRequest();
    return request.adminUser;
  },
);
