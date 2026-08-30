import { PartialType, OmitType } from '@nestjs/mapped-types';
import { CreateBillDto } from './create-bill.dto';

// status/paidBy/nextDue excluded — those only move through markAsPaid(),
// same reasoning as every other state-machine field in this codebase.
export class UpdateBillDto extends PartialType(CreateBillDto) {}
