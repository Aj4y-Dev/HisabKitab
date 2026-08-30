import { PartialType, OmitType } from '@nestjs/mapped-types';
import { CreateLoanDto } from './create-loan.dto';

// principal is excluded — the original loan amount shouldn't change after
// creation; remaining is what moves, and only through recordPayment.
export class UpdateLoanDto extends PartialType(
  OmitType(CreateLoanDto, ['principal'] as const),
) {}
