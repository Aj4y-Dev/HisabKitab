import { IsString, Length } from 'class-validator';

export class AdminVerifyMfaDto {
  @IsString()
  @Length(6, 6)
  code!: string;
}
