import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  Delete,
  UseGuards,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { ApiBearerAuth, ApiResponse, ApiTags } from '@nestjs/swagger';
import { GoalContributionService } from './goal-contribution.service';
import { CreateGoalContributionDto } from './dto/create-goal-contribution.dto';
import { GoalAccessGuard } from 'src/common/access-control/goal-access.guard';
import { FeatureGuard } from 'src/entitlements/feature.guard';
import { RequiresFeature } from 'src/entitlements/requires-feature.decorator';
import { FeatureKey } from 'src/plans/enums';
import { FamilyPrivacyResource } from 'src/common/access-control/family-privacy-resource.decorator';

@RequiresFeature(FeatureKey.FAMILY_MODULE)
@ApiTags('Goal Contributions')
@ApiBearerAuth()
@ApiResponse({ status: 401, description: 'Missing or invalid access token' })
@ApiResponse({
  status: 403,
  description: "Caller doesn't belong to this goal's family",
})
@ApiResponse({ status: 404, description: 'Savings goal not found' })
@UseGuards(GoalAccessGuard, FeatureGuard)
@Controller('goals/:goalId/contributions')
export class GoalContributionController {
  constructor(private readonly contributionService: GoalContributionService) {}

  @FamilyPrivacyResource('goalContribution')
  @Get()
  findAll(@Param('goalId') goalId: string) {
    return this.contributionService.findAllForGoal(goalId);
  }

  @Post()
  create(
    @Param('goalId') goalId: string,
    @Body() dto: CreateGoalContributionDto,
  ) {
    return this.contributionService.recordContribution(goalId, dto);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@Param('id') id: string, @Param('goalId') goalId: string) {
    return this.contributionService.remove(id, goalId);
  }
}
