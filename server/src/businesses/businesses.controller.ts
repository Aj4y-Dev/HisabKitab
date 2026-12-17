import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  Req,
  HttpCode,
  HttpStatus,
  UseGuards,
} from '@nestjs/common';
import type { Request } from 'express';
import { ApiBearerAuth, ApiResponse, ApiTags } from '@nestjs/swagger';
import { BusinessService } from './businesses.service';
import { CreateBusinessDto } from './dto/create-business.dto';
import { UpdateBusinessDto } from './dto/update-business.dto';
import { BusinessWithMyRoleDto } from './dto/business-with-my-role.dto';
import { CurrentUser } from 'src/auth/decorators/current-user.decorator';
import type { AuthUser } from 'src/auth/types/auth-user.type';
import { EntitlementGuard } from 'src/entitlements/entitlement.guard';
import { RequiresEntitlement } from 'src/entitlements/requires-entitlement.decorator';
import { ResourceType } from 'src/plans/enums';
import { BusinessAccessGuard } from 'src/common/access-control/business-access.guard';

type RequestWithBusinessAccess = Request & {
  businessRole?: string;
  staffId?: string | null;
};

@ApiTags('Businesses')
@ApiBearerAuth()
@ApiResponse({ status: 401, description: 'Missing or invalid access token' })
@ApiResponse({ status: 404, description: 'Business not found' })
@Controller('businesses')
export class BusinessController {
  constructor(private readonly businessService: BusinessService) {}

  @UseGuards(EntitlementGuard)
  @RequiresEntitlement(ResourceType.BUSINESS)
  @ApiResponse({
    status: 403,
    description: "Plan limit reached for 'business' (code PLAN_LIMIT_REACHED)",
  })
  @Post()
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateBusinessDto) {
    return this.businessService.create(user.id, dto);
  }

  @ApiResponse({ status: 200, type: BusinessWithMyRoleDto, isArray: true })
  @Get()
  findAll(@CurrentUser() user: AuthUser) {
    return this.businessService.findAll(user.id);
  }

  @Get(':id')
  findOne(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.businessService.findOne(id, user.id);
  }

  @Patch(':id')
  update(
    @Param('id') id: string,
    @Body() dto: UpdateBusinessDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.businessService.update(id, user.id, dto);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.businessService.remove(id, user.id);
  }

  // :businessId, not :id — BusinessAccessGuard reads
  // request.params.businessId specifically (the param name every
  // businesses/:businessId/<sub-resource> controller uses); this is
  // the one route on this otherwise owner-only top-level controller
  // that needs it, so it's named per-route rather than renaming every
  // other handler's :id above.
  @UseGuards(BusinessAccessGuard)
  @ApiResponse({
    status: 400,
    description: 'The owner cannot leave their own business',
  })
  @ApiResponse({
    status: 403,
    description: "Caller doesn't have access to this business",
  })
  @Post(':businessId/leave')
  @HttpCode(HttpStatus.NO_CONTENT)
  leave(
    @Param('businessId') businessId: string,
    @Req() req: RequestWithBusinessAccess,
  ) {
    return this.businessService.leave(
      businessId,
      req.businessRole ?? 'OWNER',
      req.staffId ?? null,
    );
  }
}
