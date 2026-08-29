import { IsEnum } from 'class-validator';
import { PurchaseStatus } from '../entities/purchase.entity';

export class UpdatePurchaseStatusDto {
  @IsEnum(PurchaseStatus)
  status!: PurchaseStatus;
}
