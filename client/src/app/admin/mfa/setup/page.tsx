"use client";

/** Page pattern: first-time MFA enrollment — QR placeholder + raw secret + verify, same pending-token gate as /admin/mfa. */
import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ShieldCheck, Loader2, Copy, Check } from "lucide-react";
import AuthCard from "@/components/auth/AuthCard";
import BrandPanel from "@/components/auth/BrandPanel";
import OtpInput from "@/components/ui/otp-input";
import { useAdminSetupMfa, useAdminVerifyMfa } from "@/features/admin-auth/hooks";
import { useAdminAuth } from "@/lib/admin-auth-context";
import { getPendingToken, clearPendingToken } from "@/features/admin-auth/pending-token";
import { getErrorMessage } from "@/api/errors";

export default function AdminMfaSetupPage() {
  const router = useRouter();
  const { setAccessToken, setAdmin } = useAdminAuth();
  const setupMfa = useAdminSetupMfa();
  const verifyMfa = useAdminVerifyMfa();

  const [pendingToken, setLocalPendingToken] = useState<string | null>(null);
  const [checked, setChecked] = useState(false);
  const [secret, setSecret] = useState<string | null>(null);
  const [otpauthUrl, setOtpauthUrl] = useState<string | null>(null);
  const [setupError, setSetupError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [code, setCode] = useState("");
  const [verifyError, setVerifyError] = useState<string | null>(null);

  useEffect(() => {
    const token = getPendingToken();
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLocalPendingToken(token);
    setChecked(true);
    if (!token) return;
    setupMfa.mutate(token, {
      onSuccess: (result) => {
        setSecret(result.secret);
        setOtpauthUrl(result.otpauthUrl);
      },
      onError: (err) => setSetupError(getErrorMessage(err, "Could not start MFA setup.")),
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleCopy() {
    if (!secret) return;
    await navigator.clipboard.writeText(secret);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  async function handleSubmit(e?: FormEvent) {
    e?.preventDefault();
    if (!pendingToken || code.length !== 6) return;
    setVerifyError(null);
    try {
      const result = await verifyMfa.mutateAsync({ pendingToken, code });
      clearPendingToken();
      setAccessToken(result.accessToken);
      setAdmin(result.admin);
      router.push("/admin");
    } catch (err) {
      setVerifyError(getErrorMessage(err, "Incorrect verification code."));
    }
  }

  if (checked && !pendingToken) {
    return (
      <div className="grid min-h-screen lg:grid-cols-2">
        <BrandPanel />
        <main className="flex items-center justify-center bg-white px-6 py-12 dark:bg-dark-bg">
          <AuthCard>
            <h1 className="text-xl font-semibold text-charcoal dark:text-dark-text">Your sign-in session expired</h1>
            <p className="mt-1.5 text-sm text-muted-text dark:text-dark-muted">Log in again to continue.</p>
            <Link
              href="/admin/login"
              className="mt-6 flex w-full items-center justify-center rounded-lg bg-steel-blue py-2.5 text-sm font-semibold text-white transition-colors hover:bg-sky-accent"
            >
              Back to login
            </Link>
          </AuthCard>
        </main>
      </div>
    );
  }

  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <BrandPanel />
      <main className="flex items-center justify-center bg-white px-6 py-12 dark:bg-dark-bg">
        <AuthCard>
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-pale-blue-grey dark:bg-dark-surface-2">
            <ShieldCheck className="h-6 w-6 text-steel-blue dark:text-sky-accent" strokeWidth={2} />
          </div>
          <h1 className="mt-4 text-xl font-semibold tracking-tight text-charcoal dark:text-dark-text">Set up two-factor authentication</h1>
          <p className="mt-1.5 text-sm text-muted-text dark:text-dark-muted">
            Scan the code below with your authenticator app, or enter the key manually.
          </p>

          {setupMfa.isPending && (
            <div className="mt-6 flex items-center justify-center py-10">
              <Loader2 className="h-6 w-6 animate-spin text-muted-text" />
            </div>
          )}

          {setupError && (
            <p role="alert" className="mt-6 text-sm font-medium text-red-500 dark:text-red-400">
              {setupError}
            </p>
          )}

          {secret && otpauthUrl && (
            <>
              <div
                className="mx-auto mt-6 flex h-40 w-40 items-center justify-center rounded-lg border-2 border-dashed border-steel-blue/40 bg-pale-blue-grey text-center dark:border-sky-accent/30 dark:bg-dark-surface-2"
                role="img"
                aria-label="QR code placeholder for authenticator app enrollment"
              >
                <span className="px-4 text-xs text-muted-text dark:text-dark-muted">QR code (placeholder) — use the key below</span>
              </div>

              <div className="mt-4">
                <span className="text-xs font-medium text-muted-text dark:text-dark-muted">Setup key</span>
                <div className="mt-1.5 flex items-center justify-between gap-2 rounded-lg border border-border-grey bg-pale-blue-grey px-3 py-2 dark:border-dark-border dark:bg-dark-surface-2">
                  <code className="truncate text-sm font-mono text-charcoal dark:text-dark-text">{secret}</code>
                  <button
                    type="button"
                    onClick={handleCopy}
                    aria-label="Copy setup key"
                    className="flex shrink-0 items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-steel-blue hover:bg-white dark:text-sky-accent dark:hover:bg-dark-surface"
                  >
                    {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                    {copied ? "Copied" : "Copy"}
                  </button>
                </div>
              </div>

              <form onSubmit={handleSubmit} className="mt-6 space-y-5">
                <div>
                  <span className="mb-2 block text-sm font-medium text-charcoal dark:text-dark-text">Enter the 6-digit code to confirm</span>
                  <OtpInput value={code} onChange={setCode} error={!!verifyError} disabled={verifyMfa.isPending} />
                </div>
                {verifyError && (
                  <p role="alert" className="text-center text-sm font-medium text-red-500 dark:text-red-400">
                    {verifyError}
                  </p>
                )}
                <button
                  type="submit"
                  disabled={code.length !== 6 || verifyMfa.isPending}
                  className="flex w-full items-center justify-center gap-2 rounded-lg bg-steel-blue py-2.5 text-sm font-semibold text-white transition-colors hover:bg-sky-accent disabled:cursor-not-allowed disabled:opacity-70"
                >
                  {verifyMfa.isPending ? <Loader2 className="h-4.5 w-4.5 animate-spin" /> : "Verify and finish setup"}
                </button>
              </form>
            </>
          )}
        </AuthCard>
      </main>
    </div>
  );
}
