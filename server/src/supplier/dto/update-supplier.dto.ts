import { PartialType } from '@nestjs/mapped-types';
import { CreateSupplierDto } from './create-supplier.dto';

// Deliberately excludes `outstanding` — that field only moves through
// recordPurchase/recordPayment for the same atomicity reasons as Customer.
export class UpdateSupplierDto extends PartialType(CreateSupplierDto) {}
