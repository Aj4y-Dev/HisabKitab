import { PartialType } from '@nestjs/mapped-types';
import { CreateCustomerDto } from './create-customer.dto';

// Deliberately does NOT extend to the ledger fields (totalPurchases,
// totalCredit, totalPayments, outstanding) — those should only ever move
// through recordPurchase/recordPayment, never a raw PATCH, or you lose
// the atomicity + audit trail those methods give you.
export class UpdateCustomerDto extends PartialType(CreateCustomerDto) {}
