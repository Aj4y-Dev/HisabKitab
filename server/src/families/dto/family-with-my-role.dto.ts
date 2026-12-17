import { ApiProperty } from '@nestjs/swagger';
import { Family } from '../entities/family.entity';

// Swagger-only shape for GET /families — the real return type
// (FamilyWithMyRole = Family & { myRole: string }, in
// families.service.ts) is a plain intersection type, which the
// Swagger plugin can't introspect the way it can a real class.
export class FamilyWithMyRoleDto extends Family {
  @ApiProperty({
    description:
      '"OWNER" for the owning account, else the caller\'s own FamilyMember.role string',
  })
  myRole!: string;
}
