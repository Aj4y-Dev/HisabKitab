import { ApiProperty } from '@nestjs/swagger';
import { Business } from '../entities/business.entity';

// Swagger-only shape for GET /businesses — the real return type
// (BusinessWithMyRole = Business & { myRole: string }, in
// businesses.service.ts) is a plain intersection type, which the
// Swagger plugin can't introspect the way it can a real class.
export class BusinessWithMyRoleDto extends Business {
  @ApiProperty({
    description:
      '"OWNER" for the owning account, else the caller\'s own Staff.role string',
  })
  myRole!: string;
}
