import { ApiProperty } from '@nestjs/swagger';

// Shared response shape for every step of the multi-step registration
// flow (register -> verify-otp -> choose-plan, and resend-otp) — each
// step always returns a message, a fresh registrationToken for the
// next call, and which route to call next.
export class RegistrationStepResponseDto {
  @ApiProperty()
  message!: string;

  @ApiProperty()
  registrationToken!: string;

  @ApiProperty({
    description: "The next route's path segment, e.g. 'verify-otp'",
  })
  nextStep!: string;
}
