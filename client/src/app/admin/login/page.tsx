"use client";

/** Page pattern: split-screen credential form — same shape as the tenant /login, pointed at the separate admin identity system. */
import { Suspense, useState, type FormEvent } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Lock, Mail, ArrowRight, Loader2, Clock, Info } from "lucide-react";
import BrandPanel from "@/components/auth/BrandPanel";
import AuthCard from "@/components/auth/AuthCard";
import FormField from "@/components/auth/FormField";
import { useAdminLogin } from "@/features/admin-auth/hooks";
import { setPendingToken } from "@/features/admin-auth/pending-token";
import { getErrorBody, getErrorStatus } from "@/api/errors";

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const idleReason = searchParams.get("reason") === "idle";
  const login = useAdminLogin();

  const [form, setForm] = useState({ email: "", password: "" });
  const [formError, setFormError] = useState<string | null>(null);
  const [lockedMessage, setLockedMessage] = useState<string | null>(null);

  function handleChange(field: "email" | "password", value: string) {
    setForm((f) => ({ ...f, [field]: value }));
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setFormError(null);
    setLockedMessage(null);
    try {
      const result = await login.mutateAsync(form);
      setPendingToken(result.pendingToken);
      router.push(result.mfaEnabled ? "/admin/mfa" : "/admin/mfa/setup");
    } catch (err) {
      const status = getErrorStatus(err);
      const body = getErrorBody(err);
      if (status === 423) {
        setLockedMessage(typeof body?.message === "string" ? body.message : "Too many failed attempts. Try again later.");
        return;
      }
      setFormError(typeof body?.message === "string" ? body.message : "Incorrect email or password.");
    }
  }

  const submitting = login.isPending;

  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <BrandPanel />
      <main className="relative flex items-center justify-center bg-white px-6 py-12 dark:bg-dark-bg">
        <AuthCard>
          <h1 className="text-2xl font-semibold tracking-tight text-charcoal dark:text-dark-text">Admin sign in</h1>
          <p className="mt-1.5 text-sm text-muted-text dark:text-dark-muted">Internal platform access only.</p>

          {idleReason && (
            <div className="mt-5 flex items-center gap-2.5 rounded-lg border border-steel-blue/30 bg-pale-blue-grey px-3.5 py-2.5 text-sm text-steel-blue dark:border-sky-accent/30 dark:bg-dark-surface-2 dark:text-sky-accent">
              <Info size={16} className="shrink-0" />
              You were signed out after a period of inactivity.
            </div>
          )}

          {lockedMessage && (
            <div role="alert" className="mt-5 flex items-center gap-2.5 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm font-medium text-red-600 dark:border-red-400/30 dark:bg-red-400/10 dark:text-red-400">
              <Clock size={16} className="shrink-0" />
              {lockedMessage}
            </div>
          )}

          <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-5">
            <FormField
              id="email"
              label="Email"
              icon={Mail}
              type="email"
              autoComplete="username"
              placeholder="you@hisabkitab.app"
              value={form.email}
              onChange={(e) => handleChange("email", e.target.value)}
            />
            <FormField
              id="password"
              label="Password"
              icon={Lock}
              isPassword
              autoComplete="current-password"
              placeholder="••••••••"
              value={form.password}
              onChange={(e) => handleChange("password", e.target.value)}
            />

            {formError && (
              <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm font-medium text-red-600 dark:border-red-400/30 dark:bg-red-400/10 dark:text-red-400">
                {formError}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting || !!lockedMessage}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-steel-blue py-2.5 text-sm font-semibold text-white transition-colors hover:bg-sky-accent disabled:cursor-not-allowed disabled:opacity-70"
            >
              {submitting ? (
                <Loader2 className="h-4.5 w-4.5 animate-spin" strokeWidth={2.25} />
              ) : (
                <>
                  Continue
                  <ArrowRight className="h-4 w-4" strokeWidth={2.25} />
                </>
              )}
            </button>
          </form>

          {/* No self-service recovery for admin accounts, by design — see
              docs/admin-overview.md's "Account recovery" section. */}
          <p className="mt-5 text-center text-sm text-muted-text dark:text-dark-muted">
            Forgot password? Contact a super admin.
          </p>
        </AuthCard>
      </main>
    </div>
  );
}

export default function AdminLoginPage() {
  return (
    <Suspense fallback={null}>
      <LoginForm />
    </Suspense>
  );
}
