// Fields that must never appear in an admin_audit_logs before/after diff,
// no matter which entity they came from. Matched case-insensitively
// against the property name, not a fixed per-entity allowlist, so a new
// sensitive field added anywhere later is covered by default.
//
// `mfa(?!enabled)` — bare `mfa` would otherwise also catch
// PlatformAdmin.mfaEnabled, a plain boolean flag with nothing secret
// about it (unlike mfaSecret, already caught by `secret` regardless).
// Surfaced by @AdminAuditTarget's automatic entity snapshots, which run
// this over every column on the row rather than a handful of
// hand-picked fields — losing "was MFA on, before/after" for every
// admin mutation that happened to touch a PlatformAdmin row was a real
// drop in audit usefulness, not a hypothetical one.
const SENSITIVE_KEY_PATTERN =
  /password|secret|token|mfa(?!enabled)|otp|refreshtoken|hashedrefreshtoken/i;

const REDACTED = '[REDACTED]';

/**
 * Deep-clones `value`, replacing any property whose key matches a known
 * sensitive pattern with '[REDACTED]'. Used by AdminAuditInterceptor
 * before persisting before/after snapshots — see audit remediation rule
 * E ("admin audit before/after diffs must exclude sensitive fields").
 */
export function redactSensitive<T>(value: T): T {
  if (value === null || value === undefined) {
    return value;
  }
  if (Array.isArray(value)) {
    return value.map((item) => redactSensitive(item)) as unknown as T;
  }
  if (value instanceof Date) {
    return value;
  }
  if (typeof value === 'object') {
    const result: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      result[key] = SENSITIVE_KEY_PATTERN.test(key)
        ? REDACTED
        : redactSensitive(val);
    }
    return result as T;
  }
  return value;
}
