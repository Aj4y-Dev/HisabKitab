import { IsEnum } from 'class-validator';
import { SavingsGoalStatus } from '../entities/savings-goal.entity';

export class UpdateSavingsGoalStatusDto {
  @IsEnum(SavingsGoalStatus)
  status!: SavingsGoalStatus;
}
