import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  HttpCode,
  HttpStatus,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiResponse, ApiTags } from '@nestjs/swagger';
import { FamilyService } from './families.service';
import { CreateFamilyDto } from './dto/create-family.dto';
import { UpdateFamilyDto } from './dto/update-family.dto';
import { FamilyWithMyRoleDto } from './dto/family-with-my-role.dto';
import { CurrentUser } from 'src/auth/decorators/current-user.decorator';
import type { AuthUser } from 'src/auth/types/auth-user.type';
import { EntitlementGuard } from 'src/entitlements/entitlement.guard';
import { RequiresEntitlement } from 'src/entitlements/requires-entitlement.decorator';
import { FeatureGuard } from 'src/entitlements/feature.guard';
import { RequiresFeature } from 'src/entitlements/requires-feature.decorator';
import { ResourceType, FeatureKey } from 'src/plans/enums';
import { FamilyAccessGuard } from 'src/common/access-control/family-access.guard';
import { AllowChildWrite } from 'src/common/access-control/allow-child-write.decorator';
import { CurrentFamilyViewer } from 'src/common/access-control/current-family-viewer.decorator';
import type { FamilyViewer } from 'src/common/access-control/family-access.service';

// @RequiresFeature is deliberately per-method, not class-level: FeatureGuard
// falls back to checking the CALLER's own plan when a route has no
// :businessId/:familyId/:goalId param to resolve a workspace owner from
// (see FeatureGuard's own comment) — findAll() and leave() below are
// reachable by a non-owner member who may have no subscription of their
// own at all, so they must not be gated on the caller's personal plan.
// create()/findOne()/update()/remove() are all owner-only (the caller IS
// the account whose plan matters), so they keep the check.
@UseGuards(FeatureGuard)
@ApiTags('Families')
@ApiBearerAuth()
@ApiResponse({ status: 401, description: 'Missing or invalid access token' })
@ApiResponse({ status: 404, description: 'Family not found' })
@Controller('families')
export class FamilyController {
  constructor(private readonly familyService: FamilyService) {}

  @UseGuards(EntitlementGuard)
  @RequiresFeature(FeatureKey.FAMILY_MODULE)
  @RequiresEntitlement(ResourceType.FAMILY)
  @ApiResponse({
    status: 403,
    description:
      "Family module not in plan (code FEATURE_NOT_IN_PLAN), or plan limit reached for 'family' (code PLAN_LIMIT_REACHED)",
  })
  @Post()
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateFamilyDto) {
    return this.familyService.create(user.id, dto);
  }

  @ApiResponse({ status: 200, type: FamilyWithMyRoleDto, isArray: true })
  @Get()
  findAll(@CurrentUser() user: AuthUser) {
    return this.familyService.findAll(user.id);
  }

  @RequiresFeature(FeatureKey.FAMILY_MODULE)
  @ApiResponse({
    status: 403,
    description: 'Family module not in plan (code FEATURE_NOT_IN_PLAN)',
  })
  @Get(':id')
  findOne(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.familyService.findOne(id, user.id);
  }

  @RequiresFeature(FeatureKey.FAMILY_MODULE)
  @ApiResponse({
    status: 403,
    description: 'Family module not in plan (code FEATURE_NOT_IN_PLAN)',
  })
  @Patch(':id')
  update(
    @Param('id') id: string,
    @Body() dto: UpdateFamilyDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.familyService.update(id, user.id, dto);
  }

  @RequiresFeature(FeatureKey.FAMILY_MODULE)
  @ApiResponse({
    status: 403,
    description: 'Family module not in plan (code FEATURE_NOT_IN_PLAN)',
  })
  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.familyService.remove(id, user.id);
  }

  // :familyId, not :id — FamilyAccessGuard reads request.params.familyId
  // specifically (the param name every families/:familyId/<sub-resource>
  // controller uses); this is the one route on this otherwise owner-only
  // top-level controller that needs it, so it's named per-route rather
  // than renaming every other handler's :id above.
  @UseGuards(FamilyAccessGuard)
  @AllowChildWrite()
  @ApiResponse({
    status: 400,
    description: "The owner, or the family's only admin, cannot leave",
  })
  @ApiResponse({
    status: 403,
    description: "Caller doesn't belong to this family",
  })
  @Post(':familyId/leave')
  @HttpCode(HttpStatus.NO_CONTENT)
  leave(
    @Param('familyId') familyId: string,
    @CurrentFamilyViewer() viewer: FamilyViewer,
  ) {
    return this.familyService.leave(familyId, viewer);
  }
}
