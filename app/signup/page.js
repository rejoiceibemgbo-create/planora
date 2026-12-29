"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  UserPlus,
} from "lucide-react";
import AuthCard from "@/components/AuthCard";
import { createClient } from "@/lib/supabase/client";
import { isSupabaseConfigured } from "@/lib/supabase/config";

export default function SignupPage() {
  const router = useRouter();
  const configured = isSupabaseConfigured();

  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [confirmationSent, setConfirmationSent] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    setErrorMessage("");

    const trimmedEmail = email.trim();
    const trimmedName = displayName.trim();

    if (!trimmedEmail || !password) {
      setErrorMessage("Please enter your email address and a password.");
      return;
    }

    if (password.length < 8) {
      setErrorMessage("Password must be at least 8 characters long.");
      return;
    }

    if (password !== confirmPassword) {
      setErrorMessage("Passwords do not match.");
      return;
    }

    const supabase = createClient();
    if (!supabase) {
      setErrorMessage(
        "Supabase is not configured yet. Please verify .env.local and restart the server."
      );
      return;
    }

    setSubmitting(true);
    try {
      const emailRedirectTo = `${window.location.origin}/auth/callback?next=/settings`;

      const { data, error } = await supabase.auth.signUp({
        email: trimmedEmail,
        password,
        options: {
          emailRedirectTo,
          data: {
            display_name: trimmedName.slice(0, 80),
          },
        },
      });

      if (error) {
        setErrorMessage(error.message || "Could not create your account.");
        return;
      }

      // If email confirmation is disabled in Supabase, a session is returned immediately.
      if (data?.session) {
        router.push("/settings");
        router.refresh();
        return;
      }

      setConfirmationSent(true);
    } catch (error) {
      console.error("Signup error:", error);
      setErrorMessage(
        "Something went wrong while creating your account. Please try again."
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthCard
      eyebrow="Get Started"
      title="Create your account"
      subtitle="Set up a secure Planora account to prepare for cloud backup and sync."
      configured={configured}
      footer={
        <>
          Already have an account?{" "}
          <Link
            href="/login"
            className="font-bold text-[#6D28D9] hover:underline"
          >
            Sign in
          </Link>
        </>
      }
    >
      {confirmationSent ? (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-5 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-white text-emerald-600 shadow-sm">
            <CheckCircle2 size={24} />
          </div>
          <h2 className="text-base font-extrabold text-emerald-900">
            Check your email
          </h2>
          <p className="mt-2 text-xs leading-5 text-emerald-800">
            We sent a confirmation link to{" "}
            <span className="font-bold">{email.trim()}</span>. Open it to
            activate your account and sign in to Planora.
          </p>
          <Link
            href="/login"
            className="mt-4 inline-flex items-center justify-center rounded-xl bg-[#6D28D9] px-5 py-2.5 text-xs font-bold text-white transition hover:bg-[#5B21B6]"
          >
            Go to sign in
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="signup-name"
              className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-slate-500"
            >
              Display name
            </label>
            <input
              id="signup-name"
              type="text"
              autoComplete="name"
              maxLength={80}
              value={displayName}
              onChange={(event) => setDisplayName(event.target.value)}
              placeholder="e.g. Alex"
              className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-4 py-3 text-sm font-medium outline-none transition placeholder:text-slate-400 focus:border-[#6D28D9] focus:bg-white focus:ring-4 focus:ring-violet-100"
            />
          </div>

          <div>
            <label
              htmlFor="signup-email"
              className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-slate-500"
            >
              Email address *
            </label>
            <input
              id="signup-email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="you@example.com"
              className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-4 py-3 text-sm font-medium outline-none transition placeholder:text-slate-400 focus:border-[#6D28D9] focus:bg-white focus:ring-4 focus:ring-violet-100"
            />
          </div>

          <div>
            <label
              htmlFor="signup-password"
              className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-slate-500"
            >
              Password *
            </label>
            <div className="relative">
              <input
                id="signup-password"
                type={showPassword ? "text" : "password"}
                autoComplete="new-password"
                required
                minLength={8}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="At least 8 characters"
                className="w-full rounded-xl border border-slate-200 bg-slate-50/50 py-3 pl-4 pr-11 text-sm font-medium outline-none transition placeholder:text-slate-400 focus:border-[#6D28D9] focus:bg-white focus:ring-4 focus:ring-violet-100"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? "Hide password" : "Show password"}
                className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
              </button>
            </div>
          </div>

          <div>
            <label
              htmlFor="signup-confirm"
              className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-slate-500"
            >
              Confirm password *
            </label>
            <input
              id="signup-confirm"
              type={showPassword ? "text" : "password"}
              autoComplete="new-password"
              required
              minLength={8}
              value={confirmPassword}
              onChange={(event) => setConfirmPassword(event.target.value)}
              placeholder="Re-enter your password"
              className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-4 py-3 text-sm font-medium outline-none transition placeholder:text-slate-400 focus:border-[#6D28D9] focus:bg-white focus:ring-4 focus:ring-violet-100"
            />
          </div>

          {errorMessage && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-700"
            >
              <AlertCircle size={15} className="mt-0.5 shrink-0" />
              <span>{errorMessage}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting || !configured}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#6D28D9] px-5 py-3 text-sm font-bold text-white shadow-md shadow-violet-200 transition hover:bg-[#5B21B6] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {submitting ? (
              <Loader2 size={17} className="animate-spin" />
            ) : (
              <UserPlus size={17} />
            )}
            {submitting ? "Creating account..." : "Create account"}
          </button>
        </form>
      )}
    </AuthCard>
  );
}
