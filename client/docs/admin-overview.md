# Admin panel — overview

The HisabKitab platform admin panel lives inside this app, at
`src/app/admin/**`, rather than as a separate Next.js project — same
`package.json`, build, and deploy as the tenant app. In production the two
surfaces are split by hostname (`src/proxy.ts`): `/admin/**` only resolves
on `NEXT_PUBLIC_ADMIN_HOST`, and that host redirects anything that isn't
`/admin/**` back to `/admin`. See `docs/admin-backend-gaps.md` for the
confirmed gaps between the real admin backend and what the panel's UI
assumes.

**Deployment requirement**: `NEXT_PUBLIC_ADMIN_HOST` must be set for any
production build. There is no fail-open path — `next.config.ts` refuses to
produce a production build at all if it's unset (same pattern as the
mock-safety guard that already blocks shipping `NEXT_PUBLIC_API_MOCKING=enabled`
to production), rather than silently shipping a build with no host
restriction on `/admin/**`.

## Account recovery

There is **no self-service "forgot password" for admin accounts** — this is
a deliberate decision, not a missing feature. The real backend has no
password-reset-email flow for `platform_admins` at all, and this panel
doesn't add one. Rationale:

- Admin accounts are a small, known set, created only via another admin's
  invite — there's always a human on the other end who can act.
- A password-reset-by-email flow for an internal admin tool is itself an
  attack surface (another inbox to compromise) that a handful of
  trusted operators don't need.
- Lockout already resolves itself (15-minute cooldown,
  `handlers-admin-auth.ts`); what has no self-service path is a genuinely
  **lost** password or a lost authenticator app.

**The actual recovery path**: a SUPER_ADMIN resets the affected admin's
access directly — reactivating a deactivated account, or triggering a
fresh invite/MFA reset so the admin can set a new password and re-enroll
their authenticator — from the Admins page (Phase 4). The login page
reflects this: "Forgot password? Contact a super admin," not a reset-link
form.
