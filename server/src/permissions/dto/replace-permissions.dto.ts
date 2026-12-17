import { Type } from 'class-transformer';
import { IsArray, IsBoolean, IsString, ValidateNested } from 'class-validator';

export class PermissionGrantDto {
  @IsString()
  resource!: string;

  @IsString()
  action!: string;

  @IsBoolean()
  granted!: boolean;
}

// The full grant list for a staff member — every catalog resource:action
// pair not present here (or present with granted: false) ends up
// ungranted. Each pair must exist in PERMISSION_CATALOG
// (isKnownPermission) or the whole request is rejected with 400 —
// never partially applied.
export class ReplacePermissionsDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => PermissionGrantDto)
  permissions!: PermissionGrantDto[];
}
