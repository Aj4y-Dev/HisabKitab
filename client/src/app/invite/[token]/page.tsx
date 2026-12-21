"use client";

/** Page pattern: public token-resolution screen — one card that renders a different terminal state depending on what the token resolves to, same shape as /reset-password's expired/invalid/valid-token branches. */
import { useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { Building2, Check, Clock, Loader2, Users, X, XCircle } from "lucide-react";
import BrandPanel from "@/components/auth/BrandPanel";
import AuthCard from "@/components/auth/AuthCard";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { useAuth } from "@/lib/auth-context";
import { useInvite, useAcceptInvite, useDeclineInvite } from "@/features/invites/hooks";
import { getErrorMessage } from "@/api/errors";

export default function InvitePage() {
  const { token } = useParams<{ token: string }>();
  const router = useRouter();
  const { toast } = useToast();
  const { accessToken } = useAuth();
  const isLoggedIn = !!accessToken;

  const { data: invite, isLoading, isError } = useInvite(token);
  const accept = useAcceptInvite(token);
  const decline = useDeclineInvite(token);
  const [declined, setDeclined] = useState(false);

  async function handleAccept() {
    try {
      const result = await accept.mutateAsync();
      toast({ title: "Invite accepted", description: `Welcome to ${result.workspaceName}!`, variant: "success" });
      router.push(result.type === "staff" ? `/dashboard/b/${result.workspaceId}` : `/dashboard/f/${result.workspaceId}`);
    } catch (err) {
      toast({ title: "Couldn't accept invite", description: getErrorMessage(err, ""), variant: "error" });
    }
  }

  async function handleDecline() {
    try {
      await decline.mutateAsync();
      setDeclined(true);
    } catch (err) {
      toast({ title: "Couldn't decline invite", description: getErrorMessage(err, ""), variant: "error" });
    }
  }

  const Icon = invite?.type === "family_member" ? Users : Building2;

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
            <StateCard icon={Clock} tone="warning" title="This invite has expired" description={`Ask ${invite.inviterName} to send a new invite to ${invite.workspaceName}.`} />
          ) : invite.state === "accepted" ? (
            <StateCard icon={Check} tone="success" title="Already accepted" description="This invite has already been used." cta={{ href: "/dashboard", label: "Go to dashboard" }} />
          ) : invite.state === "already-member" ? (
            <StateCard icon={Check} tone="success" title="You're already a member" description={`You're already part of ${invite.workspaceName}.`} cta={{ href: "/dashboard", label: "Go to dashboard" }} />
          ) : invite.state === "wrong-identity" ? (
            <StateCard
              icon={XCircle}
              tone="danger"
              title="This invite is for someone else"
              description={`This invite was sent to ${invite.invitedIdentity ?? "a different email or phone number"}. Log in with that account to accept it.`}
            />
          ) : declined ? (
            <StateCard icon={X} tone="muted" title="Invite declined" description="You won't be added to this workspace." cta={{ href: "/dashboard", label: "Go to dashboard" }} />
          ) : (
            <>
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-pale-blue-grey dark:bg-dark-surface-2">
                <Icon className="h-6 w-6 text-steel-blue dark:text-sky-accent" strokeWidth={2} />
              </div>
              <h1 className="mt-4 text-xl font-semibold tracking-tight text-charcoal dark:text-dark-text">
                Join {invite.workspaceName}
              </h1>
              <p className="mt-1.5 text-sm text-muted-text dark:text-dark-muted">
                {invite.inviterName} invited you to join as <strong>{invite.role}</strong>
                {invite.type === "staff" ? "" : " of this family"}.
              </p>

              {isLoggedIn ? (
                <div className="mt-6 flex gap-3">
                  <Button variant="outline" className="flex-1" loading={decline.isPending} onClick={handleDecline}>
                    Decline
                  </Button>
                  <Button className="flex-1" loading={accept.isPending} onClick={handleAccept}>
                    Accept
                  </Button>
                </div>
              ) : (
                <div className="mt-6 flex flex-col gap-2.5">
                  <Button asChild>
                    <Link href={`/login?redirect=${encodeURIComponent(`/invite/${token}`)}`}>Log in to accept</Link>
                  </Button>
                  <Button variant="outline" asChild>
                    <Link href={`/register?invite=${token}`}>Create an account</Link>
                  </Button>
                  <p className="mt-1 text-center text-xs text-muted-text dark:text-dark-muted">
                    After creating your account, come back to this link to accept.
                  </p>
                </div>
              )}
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
  tone: "danger" | "warning" | "success" | "muted";
  title: string;
  description: string;
  cta?: { href: string; label: string };
}) {
  const toneClasses =
    tone === "danger"
      ? "bg-red-50 text-red-500 dark:bg-red-400/10 dark:text-red-400"
      : tone === "warning"
        ? "bg-marigold-light text-marigold-dark dark:bg-marigold/15 dark:text-marigold"
        : tone === "success"
          ? "bg-emerald-50 text-emerald-500 dark:bg-emerald-500/15 dark:text-emerald-400"
          : "bg-muted text-muted-foreground";
  return (
    <div className="text-center">
      <div className={`mx-auto flex h-12 w-12 items-center justify-center rounded-full ${toneClasses}`}>
        <Icon className="h-6 w-6" strokeWidth={2} />
      </div>
      <h1 className="mt-4 text-xl font-semibold tracking-tight text-charcoal dark:text-dark-text">{title}</h1>
      <p className="mt-1.5 text-sm text-muted-text dark:text-dark-muted">{description}</p>
      {cta && (
        <Button asChild className="mt-6 w-full">
          <Link href={cta.href}>{cta.label}</Link>
        </Button>
      )}
      {!cta && (
        <Link
          href="/login"
          className="mt-6 flex w-full items-center justify-center rounded-lg border border-border py-2.5 text-sm font-semibold text-charcoal transition-colors hover:bg-pale-blue-grey dark:border-dark-border dark:text-dark-text dark:hover:bg-dark-surface-2"
        >
          Back to login
        </Link>
      )}
    </div>
  );
}
