"use client";

import Link from "next/link";
import { AlertCircle, ArrowLeft } from "lucide-react";

export default function AuthCard({
  eyebrow,
  title,
  subtitle,
  configured = true,
  children,
  footer = null,
}) {
  return (
    <main className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden bg-[#F7F6FB] px-4 py-10 text-slate-900">
      <div className="pointer-events-none absolute -left-24 -top-24 h-80 w-80 rounded-full bg-violet-200/40 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-24 -right-24 h-80 w-80 rounded-full bg-purple-200/40 blur-3xl" />

      <div className="relative w-full max-w-md">
        <div className="mb-6 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-[#7C3AED] to-[#5B21B6] text-white shadow-md shadow-violet-200">
              <svg
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                aria-hidden="true"
              >
                <rect
                  x="4"
                  y="4"
                  width="16"
                  height="16"
                  rx="4"
                  stroke="currentColor"
                  strokeWidth="2.2"
                />
                <path
                  d="M8.5 12.2L11 14.7L15.8 9.8"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </div>
            <div>
              <span className="block text-xl font-extrabold tracking-tight text-slate-900 leading-none">
                Planora
              </span>
              <span className="mt-1 block text-[11px] font-medium text-slate-400 leading-none">
                Time, organized.
              </span>
            </div>
          </Link>

          <Link
            href="/"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 transition hover:border-violet-200 hover:bg-violet-50 hover:text-[#6D28D9]"
          >
            <ArrowLeft size={14} />
            Local mode
          </Link>
        </div>

        <section className="planora-card rounded-3xl p-6 sm:p-8">
          <p className="text-[11px] font-bold uppercase tracking-widest text-[#6D28D9]">
            {eyebrow}
          </p>
          <h1 className="mt-1.5 text-2xl font-extrabold tracking-tight text-slate-900">
            {title}
          </h1>
          <p className="mt-1.5 text-sm leading-relaxed text-slate-500">
            {subtitle}
          </p>

          {!configured && (
            <div className="mt-5 flex items-start gap-2.5 rounded-2xl border border-amber-200 bg-amber-50 p-3.5 text-xs leading-5 text-amber-800">
              <AlertCircle size={16} className="mt-0.5 shrink-0" />
              <div>
                <p className="font-bold">Supabase configuration required</p>
                <p className="mt-0.5">
                  Check that <code className="font-mono">NEXT_PUBLIC_SUPABASE_URL</code> is a valid{" "}
                  <code className="font-mono">https://&lt;project-ref&gt;.supabase.co</code> URL and{" "}
                  <code className="font-mono">NEXT_PUBLIC_SUPABASE_ANON_KEY</code> is set in{" "}
                  <code className="font-mono">.env.local</code>, then restart the dev server.
                </p>
              </div>
            </div>
          )}

          <div className="mt-6">{children}</div>

          {footer && (
            <div className="mt-6 border-t border-slate-100 pt-5 text-center text-sm text-slate-500">
              {footer}
            </div>
          )}
        </section>

        <p className="mt-5 text-center text-xs text-slate-400">
          Your existing local plans remain safe on this device whether or not you sign in.
        </p>
      </div>
    </main>
  );
}
