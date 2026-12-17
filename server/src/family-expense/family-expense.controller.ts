import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  Query,
  UseGuards,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { ApiBearerAuth, ApiResponse, ApiTags } from '@nestjs/swagger';
import { FamilyExpenseService } from './family-expense.service';
import { CreateFamilyExpenseDto } from './dto/create-family-expense.dto';
import { UpdateFamilyExpenseDto } from './dto/update-family-expense.dto';
import { FamilyCategorySummaryRowDto } from './dto/category-summary-row.dto';
import { FamilyAccessGuard } from 'src/common/access-control/family-access.guard';
import { FeatureGuard } from 'src/entitlements/feature.guard';
import { RequiresFeature } from 'src/entitlements/requires-feature.decorator';
import { FeatureKey } from 'src/plans/enums';
import { FamilyPrivacyResource } from 'src/common/access-control/family-privacy-resource.decorator';
import { CurrentFamilyViewer } from 'src/common/access-control/current-family-viewer.decorator';
import type { FamilyViewer } from 'src/common/access-control/family-access.service';

@RequiresFeature(FeatureKey.FAMILY_MODULE)
@ApiTags('Family Expenses')
@ApiBearerAuth()
@ApiResponse({ status: 401, description: 'Missing or invalid access token' })
@ApiResponse({
  status: 403,
  description: "Caller doesn't belong to this family",
})
@ApiResponse({ status: 404, description: 'Family or expense not found' })
@UseGuards(FamilyAccessGuard, FeatureGuard)
@Controller('families/:familyId/expenses')
export class FamilyExpenseController {
  constructor(private readonly familyExpenseService: FamilyExpenseService) {}

  @Post()
  create(
    @Param('familyId') familyId: string,
    @Body() dto: CreateFamilyExpenseDto,
  ) {
    return this.familyExpenseService.create(familyId, dto);
  }

  @FamilyPrivacyResource('expense')
  @Get()
  findAll(
    @Param('familyId') familyId: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    return this.familyExpenseService.findAllForFamily(familyId, from, to);
  }

  @RequiresFeature(FeatureKey.REPORTS)
  @ApiResponse({
    status: 200,
    type: FamilyCategorySummaryRowDto,
    isArray: true,
  })
  @Get('summary')
  getCategorySummary(
    @Param('familyId') familyId: string,
    @CurrentFamilyViewer() viewer: FamilyViewer,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    return this.familyExpenseService.getCategorySummary(
      familyId,
      viewer,
      from,
      to,
    );
  }

  @FamilyPrivacyResource('expense')
  @Get(':id')
  findOne(@Param('id') id: string, @Param('familyId') familyId: string) {
    return this.familyExpenseService.findOne(id, familyId);
  }

  @Patch(':id')
  update(
    @Param('id') id: string,
    @Param('familyId') familyId: string,
    @Body() dto: UpdateFamilyExpenseDto,
  ) {
    return this.familyExpenseService.update(id, familyId, dto);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@Param('id') id: string, @Param('familyId') familyId: string) {
    return this.familyExpenseService.remove(id, familyId);
  }
}
