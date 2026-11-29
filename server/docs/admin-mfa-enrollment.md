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

## Planned: invite-token enrollment for admins created later

Not built yet — the "admins" CRUD surface (invite, list, deactivate,
change role) is a later phase. Design for when it lands:

- SUPER_ADMIN creates an admin record with no password set and a
  single-use invite token (random, hashed at rest like a refresh token,
  24h expiry) instead of a `POST .../admins` body password field.
- `POST /api/admin/v1/admins/accept-invite` (public, rate-limited):
  `{ token, newPassword }` — verifies the hash + expiry, sets the
  password, marks the token used (one-time), and returns a *pending*
  token so the new admin lands directly in the setup-mfa/verify-mfa flow
  — the same flow described above, no separate code path.
- An expired or already-used invite token behaves the same as "admin not
  found" — generic rejection, no enumeration signal.
- The invite-send/resend action is itself audited and permission-gated
  the same as reset-mfa.
