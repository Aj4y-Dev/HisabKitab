import { IsString, IsNotEmpty, MaxLength } from 'class-validator';

// Reason is required here (unlike SuspendWorkspaceDto's optional reason)
// per the explicit Phase 2.5 scoping: suspending a whole account is a
// more serious action than suspending one business/family, so a
// justification is mandatory, not optional.
export class SuspendAccountDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  reason!: string;
}
