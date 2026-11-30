# Admin MFA Enrollment

Note: this was meant to go in the root `README.md`, but that file is a
OneDrive cloud placeholder (`RecallOnDataAccess`) that wouldn't hydrate
in this environment — every read/edit attempt against it timed out or
failed with "The cloud operation was unsuccessful." Once it's available
locally, fold this file into the README and delete it.

## First login for the seeded SUPER_ADMIN

`pnpm run seed:super-admin` (env vars `SEED_ADMIN_EMAIL`,
`SEED_ADMIN_PASSWORD`, optional `SEED_ADMIN_FULL_NAME`) creates the
account with `mfaEnabled: false`. It is **not usable** for anything
beyond the MFA setup step until enrollment completes:

1. `POST /api/admin/v1/auth/login` with the seeded email/password ->
   returns a short-lived (5m) pending token. `mfaSetupRequired: true`.
2. `POST /api/admin/v1/auth/setup-mfa` (Bearer: pending token) -> returns
   a TOTP `secret` and `otpauthUrl`. Scan the URL (or enter the secret
   manually) into an authenticator app.
3. `POST /api/admin/v1/auth/verify-mfa` with the 6-digit code -> flips
   `mfaEnabled` to true, issues the real access token + refresh cookie.

There is no way to skip this — `setup-mfa`/`verify-mfa` only accept a
*pending* token (a distinct JWT audience from a real session token), and
every other admin route only accepts a *real* session token. A pending
token cannot be reused anywhere else, and a real token cannot be used to
re-run MFA setup.

## Re-enrollment (lost authenticator device)

Once `mfaEnabled` is true, `setup-mfa` permanently refuses to run again
(`400 MFA is already enabled`) — there is no self-service reset. The
only way to re-enroll is:

`POST /api/admin/v1/admins/:id/reset-mfa` — requires the
`admins:reset_mfa` permission, which only SUPER_ADMIN has (granted via
its `*:*` wildcard; no other seeded role has it). This clears the
admin's stored secret and revokes every one of their active sessions.
The admin must then log in and run setup-mfa/verify-mfa again from
scratch. The action is audited automatically (global admin audit
coverage — see `src/admin-audit/`).

## Invite-token enrollment for admins created later (Phase 8, built)

The "admins" CRUD surface (`src/admin-management/`) implements the plan
this section used to only describe:

- `POST /api/admin/v1/admins/invite` (SUPER_ADMIN only, `admins:invite`)
  creates an admin record with `passwordHash: null` and a single-use
  invite token — a random 32-byte value, sha256-hashed at rest exactly
  like the tenant side's `User.passwordResetToken`, 24h expiry
  (`PlatformAdmin.inviteTokenHash`/`inviteTokenExpires`). The raw token
  is only ever emailed, never returned in the response or logged.
- `POST /api/admin/v1/admins/accept-invite` (public, rate-limited):
  `{ token, newPassword }` — verifies the hash + expiry + that the
  account is still active, sets the password, clears the token (one-
  time use), and returns a *pending* token so the new admin lands
  directly in the setup-mfa/verify-mfa flow described above, no
  separate code path (`AdminAuthService.issuePendingToken`).
- An expired, already-used, or unknown invite token all get the exact
  same `400 "Invalid or expired invite link."` — no enumeration signal
  between those cases, or between "wrong token" and "admin was
  deactivated after being invited."
- `POST /api/admin/v1/admins/:id/resend-invite` (same permission)
  regenerates the token; refuses with `400` once the admin has actually
  set a password — nothing left to resend.
- Both the invite-send and resend actions are audited and permission-
  gated the same as reset-mfa (global `AdminAuditInterceptor` coverage —
  no opt-in needed).
- `login` now refuses an admin with no password set yet
  (`passwordHash === null`) the same generic way it refuses a wrong
  password — an invited-but-not-yet-accepted admin can't "log in" at
  all until they accept.
