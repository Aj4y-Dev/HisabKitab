import { PartialType, OmitType } from '@nestjs/mapped-types';
import { CreateSavingsGoalDto } from './create-savings-goal.dto';

// currentBalance is deliberately never in these DTOs — it only moves
// through GoalContributionService, same reasoning as every other running
// balance in this codebase (outstanding, currentStock, etc).
export class UpdateSavingsGoalDto extends PartialType(CreateSavingsGoalDto) {}
