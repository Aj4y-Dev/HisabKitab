import { Controller, Get, Query } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { PermissionService } from './permissions.service';
import { MePermissionsQueryDto } from './dto/me-permissions-query.dto';
import { CurrentUser } from 'src/auth/decorators/current-user.decorator';
import type { AuthUser } from 'src/auth/types/auth-user.type';

@ApiTags('Permissions')
@ApiBearerAuth()
@ApiResponse({ status: 401, description: 'Missing or invalid access token' })
@ApiResponse({
  status: 403,
  description: "Caller doesn't own/manage this business",
})
@ApiResponse({ status: 404, description: 'Business not found' })
@Controller('me/permissions')
export class MePermissionsController {
  constructor(private readonly permissionService: PermissionService) {}

  @ApiOperation({
    summary:
      "The current user's effective permissions for one business " +
      '(backend-gaps.md #3) — resourceKey -> allowed action keys. The ' +
      'business OWNER always gets every resource:action in the catalog.',
  })
  @ApiResponse({
    status: 200,
    schema: {
      type: 'object',
      additionalProperties: { type: 'array', items: { type: 'string' } },
    },
  })
  @Get()
  getEffectivePermissions(
    @Query() query: MePermissionsQueryDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.permissionService.getEffectivePermissions(
      query.businessId,
      user.id,
    );
  }
}
