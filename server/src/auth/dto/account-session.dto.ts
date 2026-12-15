// Response shape for GET /auth/sessions — plain class (no
// class-validator decorators needed, never a request body), same
// convention as SubscriptionMeResponseDto.
export class AccountSessionDto {
  id!: string;
  device!: string | null;
  ipAddress!: string | null;
  lastActiveAt!: Date;
  createdAt!: Date;
  // backend-gaps.md #36: lets the Security page show a "This device"
  // badge and refuse to let someone revoke the session they're
  // currently making the request with via the generic revoke button.
  isCurrent!: boolean;
}
