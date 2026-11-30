import { IsUUID } from 'class-validator';

export class ChangeAdminRoleDto {
  @IsUUID()
  roleId!: string;
}
