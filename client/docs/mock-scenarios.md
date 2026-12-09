# Mock scenarios & sentinels

Two ways to drive the mock backend (`NEXT_PUBLIC_API_MOCKING=enabled`) into a
particular error state while testing: the global **scenario toolbar** (bottom
right in dev), and **sentinel values** typed into specific fields. Use the
toolbar for states that apply app-wide regardless of what you type; use
sentinels for states that only make sense in response to a specific value the
user entered (a specific email being "already registered", a specific reset
token being expired).

## Scenario toolbar (`src/mocks/scenario.ts`)

One global switch, persisted in `localStorage` (`hisabkitab-mock-scenario`),
read by every handler in `src/mocks/handlers.ts`.

| Scenario | Effect |
| --- | --- |
| `normal` | Default — everything succeeds. |
| `empty` | Lists (businesses, families, etc.) come back empty. |
| `errors` | Most endpoints return a representative error (validation/409/429/500, rotated per-endpoint by `rotatingError`). On auth specifically: login → 401 "Invalid email or password"; register → 400 "This email is already registered."; reset-password → 400 "This reset link has expired." |
| `slow` | Every handler awaits `SLOW_DELAY_MS` (3s) before responding — use to check loading/disabled states on submit buttons. |
| `suspended` | Login → 403 `ACCOUNT_SUSPENDED` (redirects to `/account-suspended`); workspace-scoped routes → 403 `WORKSPACE_SUSPENDED`. |
| `plan-limit` | `/subscription/me` reports the Free plan at its limits. Not auth-specific. |
| `trial-ending` | `/subscription/me` reports a trial expiring in 3 days. Not auth-specific. |

## Sentinels

These react to what's actually typed, independent of the toolbar scenario
(the toolbar's own `errors`/`suspended` checks still run first and win if
active).

### Login (`POST /auth/login`)

| Type this | Get |
| --- | --- |
| Email/phone containing `ratelimited@` | 429 "Too many requests. Try again shortly." |
| Email/phone containing `suspended@` | 403 `ACCOUNT_SUSPENDED` → redirects to `/account-suspended` |
| Password exactly `wrongpassword` | 401 "Invalid email or password" |
| Anything else + a non-empty password | 200, logs in |

### Register, step 1 (`POST /auth/register`)

| Type this | Get |
| --- | --- |
| Email containing `deleted@` | 409 `ACCOUNT_DELETED_CONTACT_SUPPORT` — inline message + link to `/account-deleted` |
| Email containing `taken@` | 409 conflict, inline field error on Email |
| Phone containing `9800000000` | 409 conflict, inline field error on Phone |
| Anything else | 201, proceeds to the OTP step |

### Reset password (`/reset-password?token=...`)

| Token | Get |
| --- | --- |
| *(missing — bare `/reset-password`)* | "Invalid or expired link" shown immediately on load |
| `expired` | "Invalid or expired link" shown immediately on load (and the same if somehow submitted) |
| `invalid` | Same as `expired` |
| Anything else, e.g. `abc123` | Normal "Set a new password" form |

### Pending upgrade (dashboard banner)

Not a mock sentinel — reaches `/pricing`, pick a plan while signed out
(`?plan=<slug>&cycle=monthly|yearly` on the `/register` link), register, and
the first dashboard view shows a dismissable "Continue to upgrade to
{plan}?" banner (`src/lib/pending-upgrade.ts`, stored in `localStorage` under
`hisabkitab-pending-upgrade`, cleared on dismiss or on following the banner's
link).
