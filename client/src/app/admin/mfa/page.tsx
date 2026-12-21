"use client";

/** Page pattern: single-step code verify — pending-token-gated, same shape as the tenant's OTP verify step. */
import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ShieldCheck, Loader2 } from "lucide-react";
import AuthCard from "@/components/auth/AuthCard";
import BrandPanel from "@/components/auth/BrandPanel";
import OtpInput from "@/components/ui/otp-input";
import { useAdminVerifyMfa } from "@/features/admin-auth/hooks";
import { useAdminAuth } from "@/lib/admin-auth-context";
import { getPendingToken, clearPendingToken } from "@/features/admin-auth/pending-token";
import { getErrorMessage } from "@/api/errors";

export default function AdminMfaPage() {
  const router = useRouter();
  const { setAccessToken, setAdmin } = useAdminAuth();
  const verifyMfa = useAdminVerifyMfa();
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pendingToken, setLocalPendingToken] = useState<string | null>(null);
  const [checked, setChecked] = useState(false);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLocalPendingToken(getPendingToken());
    setChecked(true);
  }, []);

  async function handleSubmit(e?: FormEvent) {
    e?.preventDefault();
    if (!pendingToken || code.length !== 6) return;
    setError(null);
    try {
      const result = await verifyMfa.mutateAsync({ pendingToken, code });
      clearPendingToken();
      setAccessToken(result.accessToken);
      setAdmin(result.admin);
      router.push("/admin");
    } catch (err) {
      setError(getErrorMessage(err, "Incorrect verification code."));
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
          <h1 className="mt-4 text-xl font-semibold tracking-tight text-charcoal dark:text-dark-text">Enter your verification code</h1>
          <p className="mt-1.5 text-sm text-muted-text dark:text-dark-muted">
            Open your authenticator app and enter the 6-digit code.
          </p>

          <form onSubmit={handleSubmit} className="mt-6 space-y-5">
            <OtpInput value={code} onChange={setCode} error={!!error} disabled={verifyMfa.isPending} />
            {error && (
              <p role="alert" className="text-center text-sm font-medium text-red-500 dark:text-red-400">
                {error}
              </p>
            )}
            <button
              type="submit"
              disabled={code.length !== 6 || verifyMfa.isPending}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-steel-blue py-2.5 text-sm font-semibold text-white transition-colors hover:bg-sky-accent disabled:cursor-not-allowed disabled:opacity-70"
            >
              {verifyMfa.isPending ? <Loader2 className="h-4.5 w-4.5 animate-spin" /> : "Verify"}
            </button>
          </form>
        </AuthCard>
      </main>
    </div>
  );
}
