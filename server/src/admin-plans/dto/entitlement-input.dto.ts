import { IsBoolean, IsEnum, IsInt, IsOptional, Min } from 'class-validator';
import { ResourceType } from 'src/plans/enums';

export class EntitlementInputDto {
  @IsEnum(ResourceType)
  resource!: ResourceType;

  // Omit both for "leave unchanged" on an update. unlimited:true means
  // null (no cap) — IsInt can't express null directly, hence the
  // separate flag.
  @IsOptional()
  @IsInt()
  @Min(0)
  limit?: number;

  @IsOptional()
  @IsBoolean()
  unlimited?: boolean;
}
