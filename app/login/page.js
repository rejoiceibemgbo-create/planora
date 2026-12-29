"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { AlertCircle, Eye, EyeOff, Loader2, LogIn } from "lucide-react";
import AuthCard from "@/components/AuthCard";
import { createClient } from "@/lib/supabase/client";
import { isSupabaseConfigured } from "@/lib/supabase/config";

const ERROR_MESSAGES = {
  missing_code: "The confirmation link was missing a verification code.",
  not_configured: "Supabase is not configured yet. Please check .env.local.",
  auth_callback_failed:
    "Could not verify your email confirmation link. Please try signing in or request a new link.",
};

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <AuthCard
          eyebrow="Account"
          title="Sign in to Planora"
          subtitle="Loading authentication..."
        >
          <div className="h-44 animate-pulse rounded-2xl bg-slate-100" />
        </AuthCard>
      }
    >
      <LoginContent />
    </Suspense>
  );
}

function LoginContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const configured = isSupabaseConfigured();
  const callbackError = searchParams.get("error");

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState(
    callbackError ? ERROR_MESSAGES[callbackError] || "Authentication failed." : ""
  );

  async function handleSubmit(event) {
    event.preventDefault();
    setErrorMessage("");

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setErrorMessage("Please enter both your email address and password.");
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
      const { error } = await supabase.auth.signInWithPassword({
        email: trimmedEmail,
        password,
      });

      if (error) {
        setErrorMessage(error.message || "Invalid email or password.");
        return;
      }

      router.push("/settings");
      router.refresh();
    } catch (error) {
      console.error("Login error:", error);
      setErrorMessage("Something went wrong while signing in. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthCard
      eyebrow="Account"
      title="Welcome back"
      subtitle="Sign in to your Planora account. Your local plans remain untouched."
      configured={configured}
      footer={
        <>
          New to Planora?{" "}
          <Link
            href="/signup"
            className="font-bold text-[#6D28D9] hover:underline"
          >
            Create an account
          </Link>
        </>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label
            htmlFor="login-email"
            className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-slate-500"
          >
            Email address
          </label>
          <input
            id="login-email"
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
            htmlFor="login-password"
            className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-slate-500"
          >
            Password
          </label>
          <div className="relative">
            <input
              id="login-password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              required
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="Enter your password"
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
            <LogIn size={17} />
          )}
          {submitting ? "Signing in..." : "Sign in"}
        </button>
      </form>
    </AuthCard>
  );
}
