// Response shape for GET /admin/v1/auth/sessions — mirrors the tenant
// side's AccountSessionDto exactly (same "plain class, no
// class-validator decorators" convention — never a request body).
export class AdminSessionDto {
  id!: string;
  device!: string | null;
  ipAddress!: string | null;
  lastActiveAt!: Date;
  createdAt!: Date;
  // Lets the Sessions UI show a "this device" badge and refuse to let
  // the caller revoke the session making this very request via the
  // generic revoke button — see admin-backend-gaps.md.
  isCurrent!: boolean;
}
