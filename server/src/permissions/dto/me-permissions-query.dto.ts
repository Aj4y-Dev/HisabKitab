import { IsUUID } from 'class-validator';

export class MePermissionsQueryDto {
  @IsUUID()
  businessId!: string;
}
