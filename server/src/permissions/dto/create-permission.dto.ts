import { IsString, IsBoolean, IsOptional, IsUUID } from 'class-validator';

export class CreatePermissionDto {
  @IsUUID()
  staffId!: string;

  @IsString()
  resource!: string;

  @IsString()
  action!: string;

  @IsOptional()
  @IsBoolean()
  granted?: boolean;
}
