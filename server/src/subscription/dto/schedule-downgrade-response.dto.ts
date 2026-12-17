import { ScheduledDowngradeDto } from './subscription-me-response.dto';

export class ScheduleDowngradeResponseDto {
  message!: string;
  scheduledDowngrade!: ScheduledDowngradeDto;
}
