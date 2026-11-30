import { IsBoolean, IsOptional } from 'class-validator';

export class RunJobDto {
  // Only meaningful for purgeDeletedAccounts — every other job ignores
  // it. The scheduled cron trigger never sets this; only this manual
  // admin endpoint can request a dry run.
  @IsOptional()
  @IsBoolean()
  dryRun?: boolean;
}
