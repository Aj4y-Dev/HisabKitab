import { IsEmail, IsOptional, IsString } from 'class-validator';

// At least one of email/phone is required — checked in
// StaffService.invite() rather than with a cross-field decorator here,
// same convention as other "at least one of" checks in this codebase
// (e.g. CreateInvoiceDto's CREDIT-requires-customerId check lives in
// InvoiceService, not the DTO).
export class InviteStaffDto {
  @IsOptional()
  @IsEmail()
  email?: string;

  @IsOptional()
  @IsString()
  phone?: string;

  @IsString()
  role!: string;
}
