import { Type } from 'class-transformer';
import { ValidateNested, IsArray, IsUUID } from 'class-validator';
import { CreatePermissionDto } from './create-permission.dto';

export class BulkUpsertPermissionDto {
  @IsUUID()
  staffId!: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreatePermissionDto)
  permissions!: CreatePermissionDto[];
}
