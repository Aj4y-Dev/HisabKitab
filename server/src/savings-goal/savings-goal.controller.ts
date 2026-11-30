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
import { SavingsGoalService } from './savings-goal.service';
import { CreateSavingsGoalDto } from './dto/create-savings-goal.dto';
import { UpdateSavingsGoalDto } from './dto/update-savings-goal.dto';
import { UpdateSavingsGoalStatusDto } from './dto/update-savings-goal-status.dto';
import { FamilyAccessGuard } from 'src/common/access-control/family-access.guard';
import { FeatureGuard } from 'src/entitlements/feature.guard';
import { RequiresFeature } from 'src/entitlements/requires-feature.decorator';
import { FeatureKey } from 'src/plans/enums';

@RequiresFeature(FeatureKey.FAMILY_MODULE)
@ApiTags('Savings Goals')
@ApiBearerAuth()
@ApiResponse({ status: 401, description: 'Missing or invalid access token' })
@ApiResponse({
  status: 403,
  description: "Caller doesn't belong to this family",
})
@ApiResponse({ status: 404, description: 'Family or savings goal not found' })
@UseGuards(FamilyAccessGuard, FeatureGuard)
@Controller('families/:familyId/savings-goals')
export class SavingsGoalController {
  constructor(private readonly savingsGoalService: SavingsGoalService) {}

  @Post()
  create(
    @Param('familyId') familyId: string,
    @Body() dto: CreateSavingsGoalDto,
  ) {
    return this.savingsGoalService.create(familyId, dto);
  }

  @Get()
  findAll(@Param('familyId') familyId: string) {
    return this.savingsGoalService.findAll(familyId);
  }

  @Get(':id')
  findOne(@Param('id') id: string, @Param('familyId') familyId: string) {
    return this.savingsGoalService.findOne(id, familyId);
  }

  @Patch(':id')
  update(
    @Param('id') id: string,
    @Param('familyId') familyId: string,
    @Body() dto: UpdateSavingsGoalDto,
  ) {
    return this.savingsGoalService.update(id, familyId, dto);
  }

  @Patch(':id/status')
  updateStatus(
    @Param('id') id: string,
    @Param('familyId') familyId: string,
    @Body() dto: UpdateSavingsGoalStatusDto,
  ) {
    return this.savingsGoalService.updateStatus(id, familyId, dto.status);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@Param('id') id: string, @Param('familyId') familyId: string) {
    return this.savingsGoalService.remove(id, familyId);
  }
}
