import { ApiProperty } from '@nestjs/swagger';

export class AuthSessionUserDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  fullName!: string;

  @ApiProperty()
  email!: string;

  @ApiProperty()
  phone!: string;
}

// POST /auth/login and POST /auth/set-password both return exactly
// this — the refresh token itself never appears here, only in the
// httpOnly cookie the same response sets.
export class AuthSessionResponseDto {
  @ApiProperty()
  accessToken!: string;

  @ApiProperty({ type: AuthSessionUserDto })
  user!: AuthSessionUserDto;
}
