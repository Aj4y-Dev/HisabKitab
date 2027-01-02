"use client";

import {
  useState,
  useEffect,
  useRef,
  useCallback,
  Suspense,
  type FormEvent,
} from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { usePageTitle } from "@/lib/use-page-title";
import { motion, AnimatePresence } from "motion/react";
import {
  User,
  Mail,
  Lock,
  Phone,
  ArrowLeft,
  ArrowRight,
  Loader2,
  Check,
  CircleDollarSign,
} from "lucide-react";
import BrandPanel from "@/components/auth/BrandPanel";
import AuthCard from "@/components/auth/AuthCard";
import FormField from "@/components/auth/FormField";
import OtpInput from "@/components/ui/otp-input";
import PasswordStrengthMeter from "@/components/auth/PasswordStrengthMeter";
import {
  useAuthControllerRegister,
  useAuthControllerVerifyOtp,
  useAuthControllerResendCode,
  useAuthControllerChoosePlan,
  useAuthControllerSetPassword,
} from "@/api/generated/auth/auth";
import { ChoosePlanDtoTenantType } from "@/api/generated/models/choosePlanDtoTenantType";
import {
  getErrorCode,
  getErrorFields,
  getErrorMessage,
  getErrorStatus,
} from "@/api/errors";
import { useAuth } from "@/lib/auth-context";
import { setPendingUpgrade } from "@/lib/pending-upgrade";
import { useToast } from "@/components/ui/toast";
import { useInvite, useAcceptInvite } from "@/features/invites/hooks";
import type {
  AuthSession,
  ChoosePlanResponse,
  RegisterResponse,
  VerifyOtpResponse,
} from "@/api/manual-types";

type Step = "register" | "otp" | "plan" | "password" | "success";

const STEP_ORDER: Step[] = ["register", "otp", "plan", "password"];
const OTP_DURATION_SECONDS = 150; // 2:30

type RegisterForm = { fullName: string; email: string; phone: string };
type PasswordForm = { password: string; confirmPassword: string };

type TenantOption<T extends string> = { id: T; name: string; tagline: string };

const ALL_TENANT_TYPES: TenantOption<"business" | "family" | "both">[] = [
  {
    id: "business",
    name: "Business",
    tagline: "Track dues, payments, and stock for your shop or business",
  },
  {
    id: "family",
    name: "Family",
    tagline: "Keep a shared household or personal ledger",
  },
  {
    id: "both",
    name: "Both",
    tagline: "Manage your business and your household in one account",
  },
];

// Only offer what the backend accepts. "Both" appears automatically once the
// generated API types include it.
const TENANT_TYPES = ALL_TENANT_TYPES.filter(
  (type): type is TenantOption<ChoosePlanDtoTenantType> =>
    (Object.values(ChoosePlanDtoTenantType) as string[]).includes(type.id),
);

function formatTime(totalSeconds: number) {
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return `${m}:${s.toString().padStart(2, "0")}`;
}

function RegisterPageInner() {
  usePageTitle("Create an account");
  const router = useRouter();
  const searchParams = useSearchParams();
  const { setAccessToken, setUser } = useAuth();
  const { toast } = useToast();
  const [step, setStep] = useState<Step>("register");

  // A plan picked on the Pricing page while signed out (?plan=pro&cycle=yearly)
  // — carried through every step here, then handed to localStorage only once
  // the account actually exists, for the dashboard to offer finishing later.
  const [pendingPlanSlug] = useState(() => searchParams.get("plan"));
  const [pendingCycle] = useState<"monthly" | "yearly">(() =>
    searchParams.get("cycle") === "yearly" ? "yearly" : "monthly",
  );

  // Arrived via /invite/[token]'s "Create an account" link
  // (?invite=<token>) — carried through every step as plain component
  // state, then used at the very end to accept the invite instead of
  // sending the new account into "create your first workspace".
  const [inviteToken] = useState(() => searchParams.get("invite"));
  const { data: invite } = useInvite(inviteToken ?? "");
  const acceptInviteMutation = useAcceptInvite(inviteToken ?? "");
  const invitePending = !!inviteToken && invite?.state === "pending";

  const registerMutation = useAuthControllerRegister();
  const verifyOtpMutation = useAuthControllerVerifyOtp();
  const resendOtpMutation = useAuthControllerResendCode();
  const choosePlanMutation = useAuthControllerChoosePlan();
  const setPasswordMutation = useAuthControllerSetPassword();

  const [registerForm, setRegisterForm] = useState<RegisterForm>({
    fullName: "",
    email: "",
    phone: "",
  });
  const [registerErrors, setRegisterErrors] = useState<Partial<RegisterForm>>(
    {},
  );
  const [accountDeleted, setAccountDeleted] = useState(false);

  const [otp, setOtp] = useState("");
  const [otpError, setOtpError] = useState<string | null>(null);

  // Signed, short-lived token from AuthService — not the user's actual
  // id. Each registration step returns a fresh one to carry forward to
  // the next step.
  const [registrationToken, setRegistrationToken] = useState<string | null>(
    null,
  );

  const [selectedTenantType, setSelectedTenantType] =
    useState<ChoosePlanDtoTenantType | null>(null);
  const [planError, setPlanError] = useState<string | null>(null);

  const [passwordForm, setPasswordForm] = useState<PasswordForm>({
    password: "",
    confirmPassword: "",
  });
  const [passwordErrors, setPasswordErrors] = useState<Partial<PasswordForm>>(
    {},
  );

  const [formError, setFormError] = useState<string | null>(null);
  // Set only when an invite was actually accepted — swaps the success
  // screen's copy from "set up your workspace" to naming where they're
  // actually headed.
  const [successDestination, setSuccessDestination] = useState<string | null>(
    null,
  );

  // ---- OTP countdown ----
  const [secondsLeft, setSecondsLeft] = useState(OTP_DURATION_SECONDS);
  const [resending, setResending] = useState(false);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const startCountdown = useCallback(() => {
    if (intervalRef.current) clearInterval(intervalRef.current);
    setSecondsLeft(OTP_DURATION_SECONDS);
    intervalRef.current = setInterval(() => {
      setSecondsLeft((s) => {
        if (s <= 1) {
          if (intervalRef.current) clearInterval(intervalRef.current);
          return 0;
        }
        return s - 1;
      });
    }, 1000);
  }, []);

  useEffect(() => {
    if (step !== "otp") return;
    // Starts the interval timer when entering the OTP step; startCountdown
    // resets secondsLeft as part of (re)starting that external timer.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    startCountdown();

    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, [step, startCountdown]);

  function goBack() {
    const idx = STEP_ORDER.indexOf(step);
    if (idx <= 0) {
      // Return to wherever the user actually came from (e.g. homepage
      // "Get Started" button), instead of forcing them to /login.
      router.back();
      return;
    }
    setFormError(null);
    setStep(STEP_ORDER[idx - 1]);
  }

  // ---- Step 1: Register ----
  // Client-side format/required checks disabled for now so the mock flow
  // can be clicked through with placeholder input.
  function validateRegister() {
    setRegisterErrors({});
    return true;
  }

  async function handleRegisterSubmit(e: FormEvent) {
    e.preventDefault();
    setFormError(null);
    setAccountDeleted(false);
    if (!validateRegister()) return;

    try {
      const data = (await registerMutation.mutateAsync({
        data: registerForm,
      })) as unknown as RegisterResponse;
      setRegistrationToken(data.registrationToken);
      setStep("otp");
    } catch (err) {
      const status = getErrorStatus(err);
      const code = getErrorCode(err);

      if (status === 409 && code === "ACCOUNT_DELETED_CONTACT_SUPPORT") {
        setAccountDeleted(true);
        return;
      }
      if (status === 409) {
        const fields = getErrorFields(err);
        if (fields) {
          setRegisterErrors((e) => ({ ...e, ...fields }));
          return;
        }
      }
      setFormError(getErrorMessage(err, "Couldn't send OTP. Try again."));
    }
  }

  // ---- Step 2: Verify OTP ----
  async function handleOtpSubmit(e: FormEvent) {
    e.preventDefault();
    setOtpError(null);
    // Format check disabled for mock testing — the mock accepts any code.
    if (!registrationToken) {
      setOtpError("Something went wrong please restart registration.");
      return;
    }

    try {
      const data = (await verifyOtpMutation.mutateAsync({
        data: { registrationToken, otp },
      })) as unknown as VerifyOtpResponse;
      setRegistrationToken(data.registrationToken);
      setStep("plan");
    } catch (err) {
      setOtpError(getErrorMessage(err, "Invalid or expired code."));
    }
  }

  // ResendOtpDto only takes `identifier` (email or phone) — we use the
  // email collected in step 1 since that's what's shown to the user.
  async function handleResendOtp() {
    setOtpError(null);
    setResending(true);
    try {
      const data = (await resendOtpMutation.mutateAsync({
        data: { identifier: registerForm.email },
      })) as unknown as VerifyOtpResponse;
      if (data.registrationToken) setRegistrationToken(data.registrationToken);

      setOtp("");
      startCountdown();
    } catch (err) {
      // Surfaces backend messages as-is
      setOtpError(getErrorMessage(err, "Couldn't resend the code. Try again."));
    } finally {
      setResending(false);
    }
  }

  // ---- Step 3: Choose plan ----
  async function handlePlanContinue() {
    if (!selectedTenantType) {
      setPlanError("Pick an option to continue.");
      return;
    }
    if (!registrationToken) {
      setPlanError("Something went wrong please restart registration.");
      return;
    }
    setPlanError(null);
    try {
      const data = (await choosePlanMutation.mutateAsync({
        data: { registrationToken, tenantType: selectedTenantType },
      })) as unknown as ChoosePlanResponse;
      setRegistrationToken(data.registrationToken);
      setStep("password");
    } catch (err) {
      setPlanError(getErrorMessage(err, "Couldn't save your plan. Try again."));
    }
  }

  // ---- Step 4: Set password ----
  // Strength/confirm-match checks disabled for mock testing.
  function validatePassword() {
    setPasswordErrors({});
    return true;
  }

  async function handlePasswordSubmit(e: FormEvent) {
    e.preventDefault();
    setFormError(null);
    if (!validatePassword()) return;
    if (!registrationToken) {
      setFormError("Something went wrong please restart registration.");
      return;
    }

    try {
      const data = (await setPasswordMutation.mutateAsync({
        data: { registrationToken, password: passwordForm.password },
      })) as unknown as AuthSession;
      setAccessToken(data.accessToken);
      setUser(data.user);

      if (pendingPlanSlug) {
        setPendingUpgrade({ planSlug: pendingPlanSlug, cycle: pendingCycle });
      }

      setStep("success");

      // An invite can expire (or get accepted/revoked elsewhere) while
      // registering — re-attempt acceptance here, and fall back to normal
      // onboarding if it no longer goes through.
      if (inviteToken) {
        try {
          const result = await acceptInviteMutation.mutateAsync();
          setSuccessDestination(result.workspaceName);
          setTimeout(() => {
            window.location.href =
              result.type === "staff"
                ? `/dashboard/b/${result.workspaceId}`
                : `/dashboard/f/${result.workspaceId}`;
          }, 1200);
          return;
        } catch (err) {
          toast({
            title: "Couldn't join that invite",
            description: getErrorMessage(
              err,
              "The invite may have expired while you were signing up you can set up your own workspace instead.",
            ),
            variant: "error",
          });
        }
      }

      // Client-side navigation keeps the user stored by setUser
      setTimeout(() => {
        router.push("/onboarding/create-workspace");
      }, 1200);
    } catch (err) {
      setFormError(
        getErrorMessage(err, "Couldn't create your account. Try again."),
      );
    }
  }

  const submitting =
    registerMutation.isPending ||
    verifyOtpMutation.isPending ||
    choosePlanMutation.isPending ||
    setPasswordMutation.isPending;

  const stepIndex = STEP_ORDER.indexOf(step);
  const otpExpired = secondsLeft === 0;

  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <BrandPanel />

      <main className="relative flex items-center justify-center bg-white px-6 py-12 dark:bg-dark-bg">
        {step !== "success" && (
          <button
            type="button"
            onClick={goBack}
            className="group absolute left-6 top-6 flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium text-muted-text transition-all hover:bg-pale-blue-grey hover:text-steel-blue dark:text-dark-muted dark:hover:bg-dark-surface-2 dark:hover:text-sky-accent cursor-pointer"
          >
            <ArrowLeft
              className="h-4 w-4 transition-transform group-hover:-translate-x-0.5"
              strokeWidth={2.25}
            />
            Back
          </button>
        )}

        <AuthCard>
          {invitePending && step !== "success" && (
            <div className="mb-5 rounded-lg border border-steel-blue/30 bg-pale-blue-grey px-3.5 py-2.5 text-sm text-charcoal dark:border-sky-accent/30 dark:bg-dark-surface-2 dark:text-dark-text">
              Creating an account to join{" "}
              <strong>{invite.workspaceName}</strong> as {invite.role}.
            </div>
          )}
          {step !== "success" && (
            <div className="mb-8 flex items-center gap-1.5">
              {STEP_ORDER.map((s, i) => (
                <div
                  key={s}
                  className={`h-1 flex-1 rounded-full transition-colors ${
                    i <= stepIndex
                      ? "bg-steel-blue dark:bg-sky-accent"
                      : "bg-border dark:bg-dark-border"
                  }`}
                />
              ))}
            </div>
          )}

          <AnimatePresence mode="wait">
            {step === "register" && (
              <motion.div
                key="register"
                initial={{ opacity: 0, x: 16 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -16 }}
                transition={{ duration: 0.3 }}
              >
                <h1 className="text-2xl font-semibold tracking-tight text-charcoal dark:text-dark-text">
                  Create your account
                </h1>
                <p className="mt-1.5 text-sm text-muted-text dark:text-dark-muted">
                  Start keeping a digital khata in minutes.
                </p>

                <form
                  onSubmit={handleRegisterSubmit}
                  noValidate
                  className="mt-8 space-y-5"
                >
                  <FormField
                    id="fullName"
                    label="Full name"
                    icon={User}
                    autoComplete="name"
                    placeholder="Anisha Shrestha"
                    value={registerForm.fullName}
                    onChange={(e) =>
                      setRegisterForm((f) => ({
                        ...f,
                        fullName: e.target.value,
                      }))
                    }
                    error={registerErrors.fullName}
                  />

                  <FormField
                    id="email"
                    label="Email address"
                    icon={Mail}
                    type="email"
                    autoComplete="email"
                    placeholder="you@business.com"
                    value={registerForm.email}
                    onChange={(e) =>
                      setRegisterForm((f) => ({ ...f, email: e.target.value }))
                    }
                    error={registerErrors.email}
                  />

                  <FormField
                    id="phone"
                    label="Phone number"
                    icon={Phone}
                    type="tel"
                    autoComplete="tel"
                    placeholder="98XXXXXXXX"
                    value={registerForm.phone}
                    onChange={(e) =>
                      setRegisterForm((f) => ({ ...f, phone: e.target.value }))
                    }
                    error={registerErrors.phone}
                  />

                  {accountDeleted && (
                    <div
                      role="alert"
                      className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm font-medium text-red-600 dark:border-red-400/30 dark:bg-red-400/10 dark:text-red-400"
                    >
                      This account was deleted.{" "}
                      <Link
                        href="/account-deleted"
                        className="font-semibold underline underline-offset-2"
                      >
                        Contact support
                      </Link>{" "}
                      to restore it.
                    </div>
                  )}

                  {formError && (
                    <div
                      role="alert"
                      className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm font-medium text-red-600 dark:border-red-400/30 dark:bg-red-400/10 dark:text-red-400"
                    >
                      {formError}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={submitting}
                    className="flex w-full items-center justify-center gap-2 rounded-lg bg-steel-blue py-2.5 text-sm font-semibold text-white transition-colors hover:bg-sky-accent disabled:cursor-not-allowed disabled:opacity-70"
                  >
                    {submitting ? (
                      <Loader2
                        className="h-4.5 w-4.5 animate-spin"
                        strokeWidth={2.25}
                      />
                    ) : (
                      <>
                        Continue
                        <ArrowRight className="h-4 w-4" strokeWidth={2.25} />
                      </>
                    )}
                  </button>
                </form>

                <p className="mt-8 text-center text-sm text-muted-text dark:text-dark-muted">
                  Already have an account?{" "}
                  <Link
                    href="/login"
                    className="font-semibold text-steel-blue hover:text-sky-accent dark:text-sky-accent dark:hover:text-sky-accent/80"
                  >
                    Sign in
                  </Link>
                </p>
              </motion.div>
            )}

            {step === "otp" && (
              <motion.div
                key="otp"
                initial={{ opacity: 0, x: 16 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -16 }}
                transition={{ duration: 0.3 }}
              >
                <h1 className="text-2xl font-semibold tracking-tight text-charcoal dark:text-dark-text">
                  Verify your details
                </h1>
                <p className="mt-1.5 text-sm text-muted-text dark:text-dark-muted">
                  We sent a 6-digit code to {registerForm.email}.
                </p>

                <form
                  onSubmit={handleOtpSubmit}
                  noValidate
                  className="mt-8 space-y-5"
                >
                  <div>
                    <label
                      htmlFor="otp"
                      className="mb-2 block text-sm font-medium text-charcoal dark:text-dark-text"
                    >
                      Verification code
                    </label>
                    <OtpInput
                      id="otp"
                      value={otp}
                      onChange={setOtp}
                      error={!!otpError}
                      disabled={submitting}
                    />
                    {otpError && (
                      <p
                        role="alert"
                        className="mt-1.5 text-xs font-medium text-red-500 dark:text-red-400"
                      >
                        {otpError}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center justify-between text-sm">
                    <span
                      className={
                        otpExpired
                          ? "font-medium text-red-600 dark:text-red-400"
                          : "text-muted-text dark:text-dark-muted"
                      }
                    >
                      {otpExpired
                        ? "Code expired"
                        : `Code expires in ${formatTime(secondsLeft)}`}
                    </span>

                    {otpExpired && (
                      <button
                        type="button"
                        onClick={handleResendOtp}
                        disabled={resending}
                        className="font-semibold text-steel-blue hover:text-sky-accent disabled:opacity-60 dark:text-sky-accent dark:hover:text-sky-accent/80"
                      >
                        {resending ? "Resending…" : "Resend code"}
                      </button>
                    )}
                  </div>

                  <button
                    type="submit"
                    disabled={submitting || otpExpired}
                    className="flex w-full items-center justify-center gap-2 rounded-lg bg-steel-blue py-2.5 text-sm font-semibold text-white transition-colors hover:bg-sky-accent disabled:cursor-not-allowed disabled:opacity-70"
                  >
                    {submitting ? (
                      <Loader2
                        className="h-4.5 w-4.5 animate-spin"
                        strokeWidth={2.25}
                      />
                    ) : (
                      <>
                        Verify
                        <ArrowRight className="h-4 w-4" strokeWidth={2.25} />
                      </>
                    )}
                  </button>
                </form>
              </motion.div>
            )}

            {step === "plan" && (
              <motion.div
                key="plan"
                initial={{ opacity: 0, x: 16 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -16 }}
                transition={{ duration: 0.3 }}
              >
                <h1 className="text-2xl font-semibold tracking-tight text-charcoal dark:text-dark-text">
                  What&apos;s this khata for?
                </h1>
                <p className="mt-1.5 text-sm text-muted-text dark:text-dark-muted">
                  Free for your first 14 days, whichever you choose. Pick a plan
                  anytime from the Pricing page afterwards.
                </p>

                <div className="mt-8 space-y-3">
                  {TENANT_TYPES.map((type) => (
                    <button
                      key={type.id}
                      type="button"
                      aria-pressed={selectedTenantType === type.id}
                      onClick={() => {
                        setSelectedTenantType(type.id);
                        setPlanError(null);
                      }}
                      className={`flex w-full items-center justify-between rounded-lg border px-4 py-3.5 text-left transition-colors ${
                        selectedTenantType === type.id
                          ? "border-steel-blue bg-pale-blue-grey dark:border-sky-accent dark:bg-dark-surface-2"
                          : "border-border hover:border-steel-blue dark:border-dark-border dark:hover:border-sky-accent"
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <CircleDollarSign
                          className="h-5 w-5 text-steel-blue dark:text-sky-accent"
                          strokeWidth={2}
                        />
                        <div>
                          <p className="text-sm font-semibold text-charcoal dark:text-dark-text">
                            {type.name}
                          </p>
                          <p className="text-xs text-muted-text dark:text-dark-muted">
                            {type.tagline}
                          </p>
                        </div>
                      </div>
                    </button>
                  ))}
                </div>

                {planError && (
                  <div
                    role="alert"
                    className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm font-medium text-red-600 dark:border-red-400/30 dark:bg-red-400/10 dark:text-red-400"
                  >
                    {planError}
                  </div>
                )}

                <button
                  type="button"
                  onClick={handlePlanContinue}
                  disabled={submitting}
                  className="mt-6 flex w-full items-center justify-center gap-2 rounded-lg bg-steel-blue py-2.5 text-sm font-semibold text-white transition-colors hover:bg-sky-accent disabled:cursor-not-allowed disabled:opacity-70"
                >
                  {submitting ? (
                    <Loader2
                      className="h-4.5 w-4.5 animate-spin"
                      strokeWidth={2.25}
                    />
                  ) : (
                    <>
                      Continue
                      <ArrowRight className="h-4 w-4" strokeWidth={2.25} />
                    </>
                  )}
                </button>
              </motion.div>
            )}

            {step === "password" && (
              <motion.div
                key="password"
                initial={{ opacity: 0, x: 16 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -16 }}
                transition={{ duration: 0.3 }}
              >
                <h1 className="text-2xl font-semibold tracking-tight text-charcoal dark:text-dark-text">
                  Set a password
                </h1>
                <p className="mt-1.5 text-sm text-muted-text dark:text-dark-muted">
                  Last step secure your account.
                </p>

                <form
                  onSubmit={handlePasswordSubmit}
                  noValidate
                  className="mt-8 space-y-5"
                >
                  <div>
                    <FormField
                      id="password"
                      label="Password"
                      icon={Lock}
                      isPassword
                      autoComplete="new-password"
                      placeholder="At least 8 characters"
                      value={passwordForm.password}
                      onChange={(e) =>
                        setPasswordForm((f) => ({
                          ...f,
                          password: e.target.value,
                        }))
                      }
                      error={passwordErrors.password}
                    />
                    <PasswordStrengthMeter password={passwordForm.password} />
                  </div>

                  <FormField
                    id="confirmPassword"
                    label="Confirm password"
                    icon={Lock}
                    isPassword
                    autoComplete="new-password"
                    placeholder="Re-enter your password"
                    value={passwordForm.confirmPassword}
                    onChange={(e) =>
                      setPasswordForm((f) => ({
                        ...f,
                        confirmPassword: e.target.value,
                      }))
                    }
                    error={passwordErrors.confirmPassword}
                  />

                  {formError && (
                    <div
                      role="alert"
                      className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm font-medium text-red-600 dark:border-red-400/30 dark:bg-red-400/10 dark:text-red-400"
                    >
                      {formError}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={submitting}
                    className="flex w-full items-center justify-center gap-2 rounded-lg bg-steel-blue py-2.5 text-sm font-semibold text-white transition-colors hover:bg-sky-accent disabled:cursor-not-allowed disabled:opacity-70"
                  >
                    {submitting ? (
                      <Loader2
                        className="h-4.5 w-4.5 animate-spin"
                        strokeWidth={2.25}
                      />
                    ) : (
                      <>
                        Create account
                        <ArrowRight className="h-4 w-4" strokeWidth={2.25} />
                      </>
                    )}
                  </button>
                </form>
              </motion.div>
            )}

            {step === "success" && (
              <motion.div
                key="success"
                initial={{ opacity: 0, scale: 0.96 }}
                animate={{ opacity: 1, scale: 1 }}
                className="flex flex-col items-center rounded-xl border border-border bg-pale-blue-grey px-6 py-10 text-center dark:border-dark-border dark:bg-dark-surface-2"
              >
                <div className="flex h-11 w-11 items-center justify-center rounded-full bg-marigold">
                  <Check className="h-6 w-6 text-charcoal" strokeWidth={2.5} />
                </div>
                <h2 className="mt-4 text-lg font-semibold text-charcoal dark:text-dark-text">
                  Account created
                </h2>
                <p className="mt-1 text-sm text-muted-text dark:text-dark-muted">
                  {successDestination
                    ? `Taking you to ${successDestination}…`
                    : "Taking you to set up your workspace…"}
                </p>
              </motion.div>
            )}
          </AnimatePresence>
        </AuthCard>
      </main>
    </div>
  );
}

export default function RegisterPage() {
  return (
    <Suspense fallback={null}>
      <RegisterPageInner />
    </Suspense>
  );
}
