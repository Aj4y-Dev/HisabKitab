import { ApiProperty } from '@nestjs/swagger';
import type { SecurityEventAction } from './security-event-query.dto';

export class SecurityEventDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  action!: SecurityEventAction;

  @ApiProperty({ nullable: true, type: String })
  ipAddress!: string | null;

  @ApiProperty({ nullable: true, type: String })
  device!: string | null;

  @ApiProperty()
  createdAt!: Date;
}
