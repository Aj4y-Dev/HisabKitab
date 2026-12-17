import { ApiProperty } from '@nestjs/swagger';

// Shared shape for every route whose entire response body is a plain
// human-readable acknowledgement — reused across modules rather than
// each defining its own identical one-field class.
export class MessageResponseDto {
  @ApiProperty()
  message!: string;
}
