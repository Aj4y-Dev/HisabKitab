import { Controller, Get, Param, Query, UseGuards } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiExtraModels,
  ApiOkResponse,
  ApiOperation,
  ApiResponse,
  ApiTags,
  getSchemaPath,
} from '@nestjs/swagger';
import { FamilyDashboardService } from './family-dashboard.service';
import { FamilyDashboardQueryDto } from './dto/family-dashboard-query.dto';
import {
  FamilyDashboardChildResponseDto,
  FamilyDashboardResponseDto,
} from './dto/family-dashboard-response.dto';
import { FamilyAccessGuard } from 'src/common/access-control/family-access.guard';
import { FamilyAccessService } from 'src/common/access-control/family-access.service';
import { FeatureGuard } from 'src/entitlements/feature.guard';
import { RequiresFeature } from 'src/entitlements/requires-feature.decorator';
import { FeatureKey } from 'src/plans/enums';
import { CurrentUser } from 'src/auth/decorators/current-user.decorator';
import type { AuthUser } from 'src/auth/types/auth-user.type';

@RequiresFeature(FeatureKey.FAMILY_MODULE)
@ApiTags('Family dashboard')
@ApiBearerAuth()
@ApiResponse({ status: 401, description: 'Missing or invalid access token' })
@ApiResponse({
  status: 403,
  description: "Caller doesn't belong to this family",
})
@ApiResponse({ status: 404, description: 'Family not found' })
@UseGuards(FamilyAccessGuard, FeatureGuard)
@Controller('families/:familyId/dashboard')
export class FamilyDashboardController {
  constructor(
    private readonly dashboardService: FamilyDashboardService,
    private readonly familyAccessService: FamilyAccessService,
  ) {}

  @ApiOperation({
    summary: 'Family overview dashboard aggregate',
    description:
      'Single aggregate response for the family overview page — KPIs, ' +
      'due-soon bills/EMIs, budget health, top savings goals, and recent ' +
      "transactions, all privacy-filtered server-side per the caller's " +
      'own role in this family (backend-gaps.md #28). A child viewer gets ' +
      'a structurally smaller payload (`viewerRole: "child"`) — allowance ' +
      'and goals only — rather than the full shape with fields blanked out.',
  })
  @ApiExtraModels(FamilyDashboardResponseDto, FamilyDashboardChildResponseDto)
  @ApiOkResponse({
    schema: {
      oneOf: [
        { $ref: getSchemaPath(FamilyDashboardResponseDto) },
        { $ref: getSchemaPath(FamilyDashboardChildResponseDto) },
      ],
    },
  })
  @Get()
  async getSummary(
    @Param('familyId') familyId: string,
    @Query() query: FamilyDashboardQueryDto,
    @CurrentUser() user: AuthUser,
  ) {
    const viewer = await this.familyAccessService.resolveViewer(
      familyId,
      user.id,
    );
    return this.dashboardService.getSummary(familyId, viewer, query);
  }
}
