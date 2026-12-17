import { Controller, Get, Param, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiResponse, ApiTags } from '@nestjs/swagger';
import { SearchService } from './search.service';
import { SearchQueryDto } from './dto/search-query.dto';
import { SearchResultsDto } from './dto/search-results.dto';
import { BusinessAccessGuard } from 'src/common/access-control/business-access.guard';
import { FamilyAccessGuard } from 'src/common/access-control/family-access.guard';
import {
  CurrentFamilyViewer,
  CurrentFamilyPrivacyMode,
} from 'src/common/access-control/current-family-viewer.decorator';
import type { FamilyViewer } from 'src/common/access-control/family-access.service';
import type { PrivacyMode } from 'src/families/entities/family.entity';
import { FeatureGuard } from 'src/entitlements/feature.guard';
import { RequiresFeature } from 'src/entitlements/requires-feature.decorator';
import { FeatureKey } from 'src/plans/enums';

// Same dual-guard, no-op-when-the-other's-param-is-absent class-level
// pattern as AuditLogController — this controller only ever has one of
// :businessId/:familyId present on any given route. FeatureGuard is
// likewise a class-level no-op for the business route (no
// @RequiresFeature there) and only actually gates the family one.
@UseGuards(BusinessAccessGuard, FamilyAccessGuard, FeatureGuard)
@ApiTags('Search')
@ApiBearerAuth()
@ApiResponse({ status: 401, description: 'Missing or invalid access token' })
@ApiResponse({
  status: 403,
  description: "Caller doesn't own/manage this workspace",
})
@Controller()
export class SearchController {
  constructor(private readonly searchService: SearchService) {}

  @ApiResponse({ status: 200, type: SearchResultsDto })
  @Get('businesses/:businessId/search')
  searchBusiness(
    @Param('businessId') businessId: string,
    @Query() query: SearchQueryDto,
  ) {
    return this.searchService.searchBusiness(businessId, query.q);
  }

  @RequiresFeature(FeatureKey.FAMILY_MODULE)
  @ApiResponse({ status: 200, type: SearchResultsDto })
  @Get('families/:familyId/search')
  searchFamily(
    @Param('familyId') familyId: string,
    @Query() query: SearchQueryDto,
    @CurrentFamilyViewer() viewer: FamilyViewer,
    @CurrentFamilyPrivacyMode() privacyMode: PrivacyMode,
  ) {
    return this.searchService.searchFamily(
      familyId,
      query.q,
      viewer,
      privacyMode,
    );
  }
}
