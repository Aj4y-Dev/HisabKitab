import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  UseGuards,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { ApiBearerAuth, ApiResponse, ApiTags } from '@nestjs/swagger';
import { BudgetService } from './budget.service';
import { CreateBudgetDto } from './dto/create-budget.dto';
import { UpdateBudgetDto } from './dto/update-budget.dto';
import { BudgetProgressDto } from './dto/budget-progress.dto';
import { FamilyAccessGuard } from 'src/common/access-control/family-access.guard';
import { FeatureGuard } from 'src/entitlements/feature.guard';
import { RequiresFeature } from 'src/entitlements/requires-feature.decorator';
import { FeatureKey } from 'src/plans/enums';
import { FamilyPrivacyResource } from 'src/common/access-control/family-privacy-resource.decorator';
import { CurrentFamilyViewer } from 'src/common/access-control/current-family-viewer.decorator';
import type { FamilyViewer } from 'src/common/access-control/family-access.service';

@RequiresFeature(FeatureKey.FAMILY_MODULE)
@ApiTags('Budgets')
@ApiBearerAuth()
@ApiResponse({ status: 401, description: 'Missing or invalid access token' })
@ApiResponse({
  status: 403,
  description: "Caller doesn't belong to this family",
})
@ApiResponse({ status: 404, description: 'Family or budget not found' })
@UseGuards(FamilyAccessGuard, FeatureGuard)
@Controller('families/:familyId/budgets')
export class BudgetController {
  constructor(private readonly budgetService: BudgetService) {}

  @Post()
  create(@Param('familyId') familyId: string, @Body() dto: CreateBudgetDto) {
    return this.budgetService.create(familyId, dto);
  }

  @FamilyPrivacyResource('budget')
  @Get()
  findAll(@Param('familyId') familyId: string) {
    return this.budgetService.findAllForFamily(familyId);
  }

  @FamilyPrivacyResource('budget')
  @Get(':id')
  findOne(@Param('id') id: string, @Param('familyId') familyId: string) {
    return this.budgetService.findOne(id, familyId);
  }

  @ApiResponse({ status: 200, type: BudgetProgressDto })
  @Get(':id/progress')
  getProgress(
    @Param('id') id: string,
    @Param('familyId') familyId: string,
    @CurrentFamilyViewer() viewer: FamilyViewer,
  ) {
    return this.budgetService.getProgress(id, familyId, viewer);
  }

  @Patch(':id')
  update(
    @Param('id') id: string,
    @Param('familyId') familyId: string,
    @Body() dto: UpdateBudgetDto,
  ) {
    return this.budgetService.update(id, familyId, dto);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@Param('id') id: string, @Param('familyId') familyId: string) {
    return this.budgetService.remove(id, familyId);
  }
}
