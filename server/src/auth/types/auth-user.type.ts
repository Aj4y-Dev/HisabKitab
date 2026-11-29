// Single source of truth for what `request.user` looks like after
// AccessTokenStrategy.validate() runs. Every controller/guard that needs
// the current user should type against this instead of ad-hoc `any`/
// `req.user.id` access.
export interface AuthUser {
  id: string;
  // The account_sessions row this access token was minted for — absent
  // on tokens that predate this field (none should exist once sessions
  // are reissued) and on anything that isn't a real login session.
  // AccountStatusGuard uses this to check the session hasn't been
  // revoked since the token was issued.
  sid?: string;
}
