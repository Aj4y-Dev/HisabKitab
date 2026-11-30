import { IsBoolean, IsEnum } from 'class-validator';
import { FeatureKey } from 'src/plans/enums';

export class FeatureInputDto {
  @IsEnum(FeatureKey)
  feature!: FeatureKey;

  @IsBoolean()
  enabled!: boolean;
}
