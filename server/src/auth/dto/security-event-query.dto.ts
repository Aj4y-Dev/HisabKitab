import { IsIn, IsOptional } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { PaginationQueryDto } from 'src/common/pagination/pagination-query.dto';
import { AuditAction } from 'src/audit-logs/entities/audit-log.entity';

// The account-level subset of AuditAction — everything
// TenantSecurityEventsService writes. Deliberately excludes the
// workspace-scoped actions (CREATE/UPDATE/DELETE/PERMISSION_CHANGE/
// EXPORT/LOGOUT) — those belong to a business/family's own audit log
// (gap #10), not this account-wide security feed.
export const SECURITY_EVENT_ACTIONS = [
  AuditAction.LOGIN,
  AuditAction.LOGIN_FAILED,
  AuditAction.LOGIN_NEW_DEVICE,
  AuditAction.PASSWORD_CHANGE,
  AuditAction.PASSWORD_RESET,
  AuditAction.SESSION_REVOKED,
  AuditAction.EMAIL_CHANGE,
] as const;

export type SecurityEventAction = (typeof SECURITY_EVENT_ACTIONS)[number];

export class SecurityEventQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: SECURITY_EVENT_ACTIONS })
  @IsOptional()
  @IsIn(SECURITY_EVENT_ACTIONS)
  action?: SecurityEventAction;
}
