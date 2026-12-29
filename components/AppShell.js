"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Bell,
  CalendarDays,
  CheckSquare,
  Cloud,
  CloudOff,
  LayoutDashboard,
  ListTodo,
  Loader2,
  Menu,
  Plus,
  RefreshCw,
  Search,
  Settings,
  X,
} from "lucide-react";
import { formatFullDate, getPlanCounts } from "@/lib/plans";
import {
  useIsClient,
  usePlans,
  useSettings,
  useSyncState,
  useTodayKey,
} from "@/lib/usePlans";
import { useAuth } from "@/lib/supabase/useAuth";
import { useSync } from "@/components/SyncProvider";
import PlanModal from "@/components/PlanModal";
import ReminderWatcher from "@/components/ReminderWatcher";

const NAV_ITEMS = [
  { href: "/", label: "Dashboard", shortLabel: "Home", icon: LayoutDashboard },
  { href: "/schedule", label: "My Schedule", shortLabel: "Schedule", icon: ListTodo },
  { href: "/calendar", label: "Calendar", shortLabel: "Calendar", icon: CalendarDays },
  { href: "/tasks", label: "Tasks", shortLabel: "Tasks", icon: CheckSquare },
  { href: "/reminders", label: "Reminders", shortLabel: "Alerts", icon: Bell },
];

export default function AppShell({
  title,
  subtitle,
  headerActions = null,
  onNewPlan = null,
  children,
}) {
  const pathname = usePathname();
  const plans = usePlans();
  const settings = useSettings();
  const isClient = useIsClient();
  const todayKey = useTodayKey();
  const { user, loading: authLoading } = useAuth();
  const syncState = useSyncState();
  const { retrySync } = useSync();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [quickModalOpen, setQuickModalOpen] = useState(false);

  const counts = useMemo(
    () => getPlanCounts(plans, todayKey),
    [plans, todayKey]
  );

  const userInitial = user?.user_metadata?.display_name?.trim()
    ? user.user_metadata.display_name.trim().charAt(0).toUpperCase()
    : user?.email
    ? user.email.charAt(0).toUpperCase()
    : settings.displayName?.trim()
    ? settings.displayName.trim().charAt(0).toUpperCase()
    : "P";

  function handleOpenCreate() {
    if (onNewPlan) {
      onNewPlan();
    } else {
      setQuickModalOpen(true);
    }
  }

  function getBadgeForRoute(href) {
    if (!isClient) return null;
    if (href === "/tasks" && counts.pending > 0) {
      return { value: counts.pending, tone: "neutral" };
    }
    if (href === "/reminders" && counts.remindersActive > 0) {
      return {
        value: counts.remindersActive,
        tone: counts.overdue > 0 ? "danger" : "brand",
      };
    }
    if (href === "/schedule" && counts.todayPending > 0) {
      return { value: counts.todayPending, tone: "brand" };
    }
    return null;
  }

  return (
    <div className="min-h-screen bg-[#F7F6FB] text-slate-900">
      <div className="flex min-h-screen">
        {/* Desktop Sidebar */}
        <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col border-r border-slate-200/70 bg-white px-4 py-6 lg:flex">
          <BrandLogo />

          <p className="mb-3 mt-8 px-3 text-[11px] font-bold uppercase tracking-widest text-slate-400">
            Workspace
          </p>

          <nav aria-label="Workspace navigation" className="space-y-1">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active =
                item.href === "/"
                  ? pathname === "/"
                  : pathname.startsWith(item.href);
              const badge = getBadgeForRoute(item.href);

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={`flex items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-semibold transition ${
                    active
                      ? "bg-[#6D28D9] text-white shadow-md shadow-violet-200"
                      : "text-slate-600 hover:bg-violet-50 hover:text-[#6D28D9]"
                  }`}
                >
                  <span className="flex items-center gap-3">
                    <Icon size={18} />
                    {item.label}
                  </span>

                  {badge && (
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                        active
                          ? "bg-white/20 text-white"
                          : badge.tone === "danger"
                          ? "bg-rose-100 text-rose-700"
                          : badge.tone === "brand"
                          ? "bg-violet-100 text-[#6D28D9]"
                          : "bg-slate-100 text-slate-600"
                      }`}
                    >
                      {badge.value}
                    </span>
                  )}
                </Link>
              );
            })}
          </nav>

          {/* Progress Widget */}
          <div className="mt-auto rounded-2xl border border-violet-100 bg-gradient-to-br from-[#F5F3FF] via-white to-[#EDE9FE]/50 p-4">
            <div className="flex items-center justify-between">
              <p className="text-xs font-bold text-slate-800">Overall progress</p>
              <span className="text-xs font-extrabold text-[#6D28D9]">
                {isClient ? `${counts.progress}%` : "—"}
              </span>
            </div>
            <div className="mt-2.5 h-2 overflow-hidden rounded-full bg-violet-100">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#7C3AED] to-[#5B21B6] transition-all duration-300"
                style={{ width: isClient ? `${counts.progress}%` : "0%" }}
              />
            </div>
            <p className="mt-2.5 text-[11px] text-slate-500">
              {isClient
                ? counts.total === 0
                  ? "Add your first plan to start tracking."
                  : `${counts.completed} of ${counts.total} plans completed`
                : "Syncing workspace..."}
            </p>
          </div>

          {/* Settings Link */}
          <Link
            href="/settings"
            aria-current={pathname.startsWith("/settings") ? "page" : undefined}
            className={`mt-4 flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition ${
              pathname.startsWith("/settings")
                ? "bg-[#6D28D9] text-white shadow-md shadow-violet-200"
                : "text-slate-500 hover:bg-violet-50 hover:text-[#6D28D9]"
            }`}
          >
            <Settings size={18} />
            Settings
          </Link>
        </aside>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="fixed inset-0 z-50 lg:hidden">
            <div
              className="fixed inset-0 bg-slate-950/40 backdrop-blur-[1px]"
              onClick={() => setMobileMenuOpen(false)}
            />
            <aside className="fixed inset-y-0 left-0 flex w-72 max-w-[82vw] flex-col bg-white px-4 py-5 shadow-2xl">
              <div className="flex items-center justify-between">
                <BrandLogo />
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  aria-label="Close navigation menu"
                  className="rounded-xl p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                >
                  <X size={20} />
                </button>
              </div>

              <p className="mb-3 mt-7 px-3 text-[11px] font-bold uppercase tracking-widest text-slate-400">
                Workspace
              </p>

              <nav className="space-y-1">
                {NAV_ITEMS.map((item) => {
                  const Icon = item.icon;
                  const active =
                    item.href === "/"
                      ? pathname === "/"
                      : pathname.startsWith(item.href);
                  const badge = getBadgeForRoute(item.href);

                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setMobileMenuOpen(false)}
                      className={`flex items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-semibold transition ${
                        active
                          ? "bg-[#6D28D9] text-white"
                          : "text-slate-600 hover:bg-violet-50 hover:text-[#6D28D9]"
                      }`}
                    >
                      <span className="flex items-center gap-3">
                        <Icon size={18} />
                        {item.label}
                      </span>
                      {badge && (
                        <span
                          className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                            active
                              ? "bg-white/20 text-white"
                              : badge.tone === "danger"
                              ? "bg-rose-100 text-rose-700"
                              : "bg-violet-100 text-[#6D28D9]"
                          }`}
                        >
                          {badge.value}
                        </span>
                      )}
                    </Link>
                  );
                })}
              </nav>

              <div className="mt-auto border-t border-slate-100 pt-4">
                <Link
                  href="/settings"
                  onClick={() => setMobileMenuOpen(false)}
                  className={`flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition ${
                    pathname.startsWith("/settings")
                      ? "bg-[#6D28D9] text-white"
                      : "text-slate-600 hover:bg-violet-50 hover:text-[#6D28D9]"
                  }`}
                >
                  <Settings size={18} />
                  Settings
                </Link>
              </div>
            </aside>
          </div>
        )}

        {/* Main Column */}
        <div className="flex min-w-0 flex-1 flex-col">
          {/* Top Header */}
          <header className="sticky top-0 z-30 border-b border-slate-200/70 bg-white/90 backdrop-blur-md">
            <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3.5 sm:px-6 lg:px-8">
              <div className="flex min-w-0 items-center gap-3">
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(true)}
                  aria-label="Open navigation menu"
                  className="rounded-xl border border-slate-200 bg-white p-2 text-slate-600 hover:bg-violet-50 hover:text-[#6D28D9] lg:hidden"
                >
                  <Menu size={18} />
                </button>

                <div className="min-w-0">
                  <h1 className="truncate text-lg font-extrabold tracking-tight text-slate-900 sm:text-xl">
                    {title}
                  </h1>
                  <p className="hidden truncate text-xs text-slate-500 sm:block">
                    {subtitle || (isClient && todayKey ? formatFullDate(todayKey) : "Your personal productivity space")}
                  </p>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-2 sm:gap-2.5">
                {headerActions}

                {isClient && syncState.mode === "cloud" && (
                  <SyncBadge syncState={syncState} onRetry={retrySync} />
                )}

                <Link
                  href="/schedule?focus=search"
                  aria-label="Search schedule"
                  title="Search all plans"
                  className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-500 transition hover:border-violet-200 hover:bg-violet-50 hover:text-[#6D28D9] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#6D28D9]"
                >
                  <Search size={16} />
                </Link>

                <Link
                  href="/reminders"
                  aria-label={
                    isClient && counts.remindersActive > 0
                      ? `View reminders (${counts.remindersActive} active${
                          counts.overdue > 0 ? `, ${counts.overdue} overdue` : ""
                        })`
                      : "View reminders"
                  }
                  title="Reminders"
                  className="relative flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-500 transition hover:border-violet-200 hover:bg-violet-50 hover:text-[#6D28D9] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#6D28D9]"
                >
                  <Bell size={16} />
                  {isClient && counts.remindersActive > 0 && (
                    <span
                      className={`absolute -right-1.5 -top-1.5 inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full px-1 text-[10px] font-extrabold text-white ring-2 ring-white ${
                        counts.overdue > 0 ? "bg-rose-500" : "bg-[#6D28D9]"
                      }`}
                    >
                      {counts.remindersActive > 99 ? "99+" : counts.remindersActive}
                    </span>
                  )}
                </Link>

                <button
                  type="button"
                  onClick={handleOpenCreate}
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#6D28D9] px-3 text-xs font-bold text-white shadow-sm shadow-violet-200 transition hover:bg-[#5B21B6] sm:px-4 sm:text-sm"
                >
                  <Plus size={16} />
                  <span className="hidden sm:inline">New plan</span>
                  <span className="sm:hidden">New</span>
                </button>

                {isClient && !authLoading && !user && (
                  <Link
                    href="/login"
                    className="hidden h-9 items-center rounded-xl border border-violet-200 bg-violet-50 px-3 text-xs font-bold text-[#6D28D9] transition hover:bg-violet-100 sm:inline-flex"
                  >
                    Sign in
                  </Link>
                )}

                <Link
                  href="/settings"
                  aria-label="Account & settings"
                  title={
                    user?.email
                      ? `Signed in as ${user.email}`
                      : settings.displayName || "Workspace settings"
                  }
                  className="hidden h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-[#7C3AED] to-[#5B21B6] text-xs font-extrabold text-white shadow-sm sm:flex"
                >
                  {userInitial}
                </Link>
              </div>
            </div>
          </header>

          {/* Content */}
          <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 pb-24 sm:px-6 lg:px-8 lg:py-8 lg:pb-10">
            {isClient &&
              syncState.mode === "cloud" &&
              syncState.status === "error" && (
                <div
                  role="alert"
                  className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-rose-900"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <CloudOff size={18} className="shrink-0 text-rose-600" />
                    <div className="min-w-0 text-xs sm:text-sm">
                      <p className="font-bold">
                        Cloud sync issue — your edits are kept safely on screen
                      </p>
                      <p className="truncate text-xs text-rose-700">
                        {syncState.error ||
                          "Unable to reach Supabase right now. Please retry."}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={retrySync}
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-rose-600 px-3.5 py-2 text-xs font-bold text-white transition hover:bg-rose-700"
                  >
                    <RefreshCw size={13} />
                    Retry sync
                  </button>
                </div>
              )}

            {children}
          </main>
        </div>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200/80 bg-white/95 px-2 pb-[env(safe-area-inset-bottom)] backdrop-blur-md lg:hidden"
      >
        <div className="grid grid-cols-5">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active =
              item.href === "/"
                ? pathname === "/"
                : pathname.startsWith(item.href);

            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex flex-col items-center gap-1 py-2.5 text-[10px] font-bold transition ${
                  active ? "text-[#6D28D9]" : "text-slate-400 hover:text-slate-600"
                }`}
              >
                <span className="relative">
                  <Icon size={19} strokeWidth={active ? 2.4 : 2} />
                  {item.href === "/reminders" &&
                    isClient &&
                    counts.remindersActive > 0 && (
                      <span
                        className={`absolute -right-2.5 -top-1.5 inline-flex h-4 min-w-[16px] items-center justify-center rounded-full px-1 text-[9px] font-extrabold text-white ring-2 ring-white ${
                          counts.overdue > 0 ? "bg-rose-500" : "bg-[#6D28D9]"
                        }`}
                      >
                        {counts.remindersActive > 99
                          ? "99+"
                          : counts.remindersActive}
                      </span>
                    )}
                </span>
                <span>{item.shortLabel}</span>
              </Link>
            );
          })}
        </div>
      </nav>

      {/* Global Quick-Create Modal */}
      {quickModalOpen && (
        <PlanModal
          isOpen={quickModalOpen}
          onClose={() => setQuickModalOpen(false)}
          initialDate={todayKey}
        />
      )}

      {/* Global Active Reminder Watcher (Browser + In-App Alerts) */}
      <ReminderWatcher />
    </div>
  );
}

function SyncBadge({ syncState, onRetry }) {
  if (syncState.status === "loading" || syncState.status === "saving") {
    return (
      <span
        className="hidden h-9 items-center gap-1.5 rounded-xl border border-violet-100 bg-violet-50 px-2.5 text-xs font-semibold text-[#6D28D9] md:inline-flex"
        title="Syncing with Supabase"
      >
        <Loader2 size={13} className="animate-spin" />
        {syncState.status === "loading" ? "Loading…" : "Saving…"}
      </span>
    );
  }

  if (syncState.status === "error") {
    return (
      <button
        type="button"
        onClick={onRetry}
        className="hidden h-9 items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-2.5 text-xs font-bold text-rose-700 transition hover:bg-rose-100 md:inline-flex"
        title={syncState.error || "Sync failed — click to retry"}
      >
        <CloudOff size={13} />
        Retry
      </button>
    );
  }

  if (syncState.status === "synced") {
    return (
      <span
        className="hidden h-9 items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-2.5 text-xs font-semibold text-emerald-700 md:inline-flex"
        title={
          syncState.lastSyncedAt
            ? `Last synced ${new Date(syncState.lastSyncedAt).toLocaleTimeString()}`
            : "Cloud synced"
        }
      >
        <Cloud size={13} />
        Cloud synced
      </span>
    );
  }

  return null;
}

function BrandLogo() {
  return (
    <Link href="/" className="flex items-center gap-3 px-2">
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
  );
}
