// What request.adminUser looks like after AdminAccessTokenStrategy runs.
// `stage` distinguishes a pre-MFA token (can only call verify-mfa/setup-mfa)
// from a fully-authenticated one (everything else).
export interface AdminUser {
  id: string;
  email: string;
  roleId: string;
  stage: 'pending' | 'authenticated';
  // The admin_sessions row this token was minted for — only present on
  // 'authenticated'-stage tokens (a 'pending' token predates any session).
  sid?: string;
}
