"use client";

/** Page pattern: public token-resolution screen, namespaced under /admin/invite to avoid colliding with the tenant /invite/[token] route. */
import { useState, type FormEvent } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { Check, Clock, Loader2, ShieldCheck, XCircle } from "lucide-react";
import BrandPanel from "@/components/auth/BrandPanel";
import AuthCard from "@/components/auth/AuthCard";
import FormField from "@/components/auth/FormField";
import PasswordStrengthMeter from "@/components/auth/PasswordStrengthMeter";
import { Button } from "@/components/ui/button";
import { useAdminInvite, useAdminAcceptInvite } from "@/features/admin-auth/hooks";
import { setPendingToken } from "@/features/admin-auth/pending-token";
import { getErrorMessage } from "@/api/errors";

export default function AdminInvitePage() {
  const { token } = useParams<{ token: string }>();
  const router = useRouter();
  const { data: invite, isLoading, isError } = useAdminInvite(token);
  const acceptInvite = useAdminAcceptInvite();

  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setFieldError(null);
    setFormError(null);
    if (password.length < 8) {
      setFieldError("Password must be at least 8 characters.");
      return;
    }
    if (password !== confirmPassword) {
      setFieldError("Passwords don't match.");
      return;
    }
    try {
      const result = await acceptInvite.mutateAsync({ token, password });
      setPendingToken(result.pendingToken);
      router.push("/admin/mfa/setup");
    } catch (err) {
      setFormError(getErrorMessage(err, "Couldn't accept this invite."));
    }
  }

  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <BrandPanel />
      <main className="relative flex items-center justify-center bg-white px-6 py-12 dark:bg-dark-bg">
        <AuthCard>
          {isLoading ? (
            <div className="flex flex-col items-center gap-3 py-6 text-center">
              <Loader2 size={28} className="animate-spin text-steel-blue dark:text-sky-accent" />
              <p className="text-sm text-muted-text dark:text-dark-muted">Checking this invite…</p>
            </div>
          ) : isError || !invite || invite.state === "invalid" ? (
            <StateCard icon={XCircle} tone="danger" title="This invite isn't valid" description="The link may be mistyped or the invite may have been revoked." />
          ) : invite.state === "expired" ? (
            <StateCard icon={Clock} tone="warning" title="This invite has expired" description={`Ask ${invite.invitedBy} to send a new invite.`} />
          ) : invite.state === "accepted" ? (
            <StateCard icon={Check} tone="success" title="Already accepted" description="This invite has already been used." cta={{ href: "/admin/login", label: "Go to login" }} />
          ) : (
            <>
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-pale-blue-grey dark:bg-dark-surface-2">
                <ShieldCheck className="h-6 w-6 text-steel-blue dark:text-sky-accent" strokeWidth={2} />
              </div>
              <h1 className="mt-4 text-xl font-semibold tracking-tight text-charcoal dark:text-dark-text">Set up your admin account</h1>
              <p className="mt-1.5 text-sm text-muted-text dark:text-dark-muted">
                {invite.invitedBy} invited you to join as <strong>{invite.roleName}</strong> for {invite.email}.
              </p>

              <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-5">
                <div>
                  <FormField
                    id="password"
                    label="Password"
                    icon={ShieldCheck}
                    isPassword
                    autoComplete="new-password"
                    placeholder="••••••••"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                  />
                  <PasswordStrengthMeter password={password} />
                </div>
                <FormField
                  id="confirmPassword"
                  label="Confirm password"
                  icon={ShieldCheck}
                  isPassword
                  autoComplete="new-password"
                  placeholder="Re-enter your password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  error={fieldError ?? undefined}
                />

                {formError && (
                  <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm font-medium text-red-600 dark:border-red-400/30 dark:bg-red-400/10 dark:text-red-400">
                    {formError}
                  </div>
                )}

                <Button type="submit" className="w-full" loading={acceptInvite.isPending}>
                  Continue to two-factor setup
                </Button>
              </form>
            </>
          )}
        </AuthCard>
      </main>
    </div>
  );
}

function StateCard({
  icon: Icon,
  tone,
  title,
  description,
  cta,
}: {
  icon: typeof Check;
  tone: "danger" | "warning" | "success";
  title: string;
  description: string;
  cta?: { href: string; label: string };
}) {
  const toneClasses =
    tone === "danger"
      ? "bg-red-50 text-red-500 dark:bg-red-400/10 dark:text-red-400"
      : tone === "warning"
        ? "bg-marigold-light text-marigold-dark dark:bg-marigold/15 dark:text-marigold"
        : "bg-emerald-50 text-emerald-500 dark:bg-emerald-500/15 dark:text-emerald-400";
  return (
    <div className="text-center">
      <div className={`mx-auto flex h-12 w-12 items-center justify-center rounded-full ${toneClasses}`}>
        <Icon className="h-6 w-6" strokeWidth={2} />
      </div>
      <h1 className="mt-4 text-xl font-semibold tracking-tight text-charcoal dark:text-dark-text">{title}</h1>
      <p className="mt-1.5 text-sm text-muted-text dark:text-dark-muted">{description}</p>
      {cta ? (
        <Button asChild className="mt-6 w-full">
          <Link href={cta.href}>{cta.label}</Link>
        </Button>
      ) : (
        <Link
          href="/admin/login"
          className="mt-6 flex w-full items-center justify-center rounded-lg border border-border py-2.5 text-sm font-semibold text-charcoal transition-colors hover:bg-pale-blue-grey dark:border-dark-border dark:text-dark-text dark:hover:bg-dark-surface-2"
        >
          Back to login
        </Link>
      )}
    </div>
  );
}
