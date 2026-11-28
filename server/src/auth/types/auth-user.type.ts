// Single source of truth for what `request.user` looks like after
// AccessTokenStrategy.validate() runs. Every controller/guard that needs
// the current user should type against this instead of ad-hoc `any`/
// `req.user.id` access.
export interface AuthUser {
  id: string;
}
