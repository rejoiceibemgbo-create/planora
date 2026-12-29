"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Layers,
  Plus,
  Sparkles,
  TrendingUp,
} from "lucide-react";
import AppShell from "@/components/AppShell";
import PlanCard from "@/components/PlanCard";
import PlanModal from "@/components/PlanModal";
import {
  CATEGORIES,
  formatFullDate,
  formatMonthYear,
  getCalendarDays,
  getCategoryStyle,
  getSamplePlans,
  getWeekdays,
  isPlanOverdue,
  parseDateKey,
  shiftMonth,
  sortPlansByDateTime,
} from "@/lib/plans";
import {
  useIsClient,
  usePlanActions,
  usePlans,
  useSettings,
  useTodayKey,
  writePlans,
} from "@/lib/usePlans";

export default function DashboardPage() {
  const plans = usePlans();
  const settings = useSettings();
  const isClient = useIsClient();
  const todayKey = useTodayKey();
  const { toggleComplete, deletePlan } = usePlanActions();

  const [modalOpen, setModalOpen] = useState(false);
  const [editingPlan, setEditingPlan] = useState(null);
  const [miniMonthState, setMiniMonthState] = useState(null);

  const miniMonth = useMemo(() => {
    if (miniMonthState) return miniMonthState;
    if (!todayKey) return null;
    const today = parseDateKey(todayKey);
    return { year: today.getFullYear(), month: today.getMonth() };
  }, [miniMonthState, todayKey]);

  const stats = useMemo(() => {
    const total = plans.length;
    const completed = plans.filter((plan) => plan.completed).length;
    const overduePlans = plans.filter((plan) => isPlanOverdue(plan, todayKey));
    const todayPlans = plans
      .filter((plan) => todayKey && plan.date === todayKey)
      .sort(sortPlansByDateTime);
    const todayCompleted = todayPlans.filter((plan) => plan.completed).length;
    const upcomingPlans = plans
      .filter((plan) => todayKey && plan.date > todayKey && !plan.completed)
      .sort(sortPlansByDateTime);
    const progress = total === 0 ? 0 : Math.round((completed / total) * 100);

    return {
      total,
      completed,
      pending: total - completed,
      overduePlans,
      todayPlans,
      todayCompleted,
      upcomingPlans,
      progress,
    };
  }, [plans, todayKey]);

  const categoryBreakdown = useMemo(() => {
    const counts = {};
    for (const plan of plans) {
      const cat = plan.category || "Other";
      counts[cat] = (counts[cat] || 0) + 1;
    }
    return CATEGORIES.map((category) => ({
      category,
      count: counts[category] || 0,
    }))
      .filter((item) => item.count > 0)
      .sort((a, b) => b.count - a.count);
  }, [plans]);

  const scheduledDates = useMemo(() => {
    const set = new Set();
    for (const plan of plans) {
      if (plan?.date && !plan.completed) {
        set.add(plan.date);
      }
    }
    return set;
  }, [plans]);

  const miniCalendarDays = useMemo(() => {
    if (!miniMonth) return [];
    return getCalendarDays(miniMonth.year, miniMonth.month, settings.weekStart);
  }, [miniMonth, settings.weekStart]);

  function openCreate() {
    setEditingPlan(null);
    setModalOpen(true);
  }

  function openEdit(plan) {
    setEditingPlan(plan);
    setModalOpen(true);
  }

  function handleLoadSamples() {
    if (!todayKey) return;
    writePlans(getSamplePlans(todayKey));
  }

  const greetingName = settings.displayName?.trim()
    ? `, ${settings.displayName.trim()}`
    : "";

  const radius = 44;
  const circumference = 2 * Math.PI * radius;
  const dashOffset =
    circumference - (circumference * (isClient ? stats.progress : 0)) / 100;

  return (
    <AppShell
      title="Dashboard"
      subtitle={isClient && todayKey ? formatFullDate(todayKey) : "Your personal productivity space"}
      onNewPlan={openCreate}
    >
      {/* Hero Banner */}
      <section className="relative mb-6 overflow-hidden rounded-3xl bg-gradient-to-br from-[#6D28D9] via-[#5B21B6] to-[#4C1D95] p-6 text-white shadow-[0_20px_50px_-24px_rgba(109,40,217,0.65)] sm:p-8">
        <div className="pointer-events-none absolute -right-16 -top-16 h-64 w-64 rounded-full bg-white/10 blur-2xl" />
        <div className="pointer-events-none absolute -bottom-24 left-1/3 h-64 w-64 rounded-full bg-violet-400/20 blur-3xl" />

        <div className="relative flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
          <div className="max-w-xl">
            <p className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-violet-100 backdrop-blur-sm">
              <Sparkles size={12} />
              Your time. Your plans. Your progress.
            </p>

            <h2 className="mt-4 text-2xl font-extrabold tracking-tight sm:text-4xl">
              Welcome back{greetingName}
            </h2>

            <p className="mt-2.5 text-sm leading-6 text-violet-100 sm:text-base">
              {!isClient
                ? "Loading your schedule..."
                : stats.total === 0
                ? "Start organizing your important plans, milestones, and daily focus in one calm workspace."
                : stats.todayPlans.length > 0
                ? `You have ${stats.todayPlans.length} ${
                    stats.todayPlans.length === 1 ? "plan" : "plans"
                  } scheduled today (${stats.todayCompleted} completed). Stay focused on what matters most.`
                : `You have no plans left for today and ${stats.upcomingPlans.length} upcoming ${
                    stats.upcomingPlans.length === 1 ? "plan" : "plans"
                  } ahead.`}
            </p>

            <div className="mt-6 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={openCreate}
                className="inline-flex items-center gap-2 rounded-xl bg-white px-5 py-2.5 text-sm font-bold text-[#6D28D9] shadow-sm transition hover:bg-violet-50"
              >
                <Plus size={17} />
                Create a plan
              </button>

              <Link
                href="/calendar"
                className="inline-flex items-center gap-2 rounded-xl border border-white/25 bg-white/10 px-5 py-2.5 text-sm font-semibold text-white backdrop-blur-sm transition hover:bg-white/20"
              >
                <CalendarDays size={16} />
                Open Calendar
              </Link>
            </div>
          </div>

          {/* Right hero quick stats pill */}
          <div className="grid grid-cols-2 gap-3 sm:w-auto lg:min-w-[230px]">
            <div className="rounded-2xl border border-white/15 bg-white/10 p-4 backdrop-blur-sm">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-violet-200">
                Today
              </p>
              <p className="mt-1 text-2xl font-extrabold">
                {isClient ? stats.todayPlans.length : "—"}
              </p>
            </div>
            <div className="rounded-2xl border border-white/15 bg-white/10 p-4 backdrop-blur-sm">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-violet-200">
                Progress
              </p>
              <p className="mt-1 text-2xl font-extrabold">
                {isClient ? `${stats.progress}%` : "—"}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Overdue Alert Banner */}
      {isClient && stats.overduePlans.length > 0 && (
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3.5 text-rose-900 sm:px-5">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-rose-100 text-rose-700">
              <AlertCircle size={18} />
            </div>
            <p className="text-sm font-medium">
              You have{" "}
              <span className="font-bold">
                {stats.overduePlans.length} overdue{" "}
                {stats.overduePlans.length === 1 ? "plan" : "plans"}
              </span>{" "}
              that still need attention.
            </p>
          </div>
          <Link
            href="/reminders"
            className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-3.5 py-2 text-xs font-bold text-white transition hover:bg-rose-700"
          >
            Review now
            <ArrowRight size={14} />
          </Link>
        </div>
      )}

      {/* KPI Cards */}
      <section className="mb-6 grid grid-cols-2 gap-3.5 sm:gap-4 xl:grid-cols-4">
        <KpiCard
          label="Total plans"
          value={isClient ? stats.total : "—"}
          note="All scheduled activities"
          icon={<Layers size={19} />}
          tone="violet"
        />
        <KpiCard
          label="Completed"
          value={isClient ? stats.completed : "—"}
          note="Finished plans"
          icon={<CheckCircle2 size={19} />}
          tone="emerald"
        />
        <KpiCard
          label="Pending"
          value={isClient ? stats.pending : "—"}
          note="Still to complete"
          icon={<Clock size={19} />}
          tone="amber"
        />
        <KpiCard
          label="Completion rate"
          value={isClient ? `${stats.progress}%` : "—"}
          note="Overall productivity"
          icon={<TrendingUp size={19} />}
          tone="brand"
        />
      </section>

      {/* Main Content Grid */}
      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-12">
        {/* Left: Schedule Feed */}
        <section className="planora-card rounded-3xl p-5 sm:p-6 xl:col-span-8">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-extrabold tracking-tight text-slate-900">
                Your focus schedule
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Today&apos;s agenda and what&apos;s coming up next
              </p>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={openCreate}
                className="inline-flex items-center gap-1 rounded-xl bg-violet-50 px-3 py-1.5 text-xs font-bold text-[#6D28D9] transition hover:bg-violet-100"
              >
                <Plus size={14} />
                Add
              </button>
              <Link
                href="/schedule"
                className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 transition hover:border-violet-200 hover:text-[#6D28D9]"
              >
                View all
                <ArrowRight size={13} />
              </Link>
            </div>
          </div>

          {!isClient ? (
            <div className="space-y-3">
              {[1, 2, 3].map((item) => (
                <div
                  key={item}
                  className="h-24 animate-pulse rounded-2xl bg-slate-100"
                />
              ))}
            </div>
          ) : stats.todayPlans.length === 0 && stats.upcomingPlans.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-violet-200 bg-gradient-to-b from-violet-50/60 to-white px-5 py-12 text-center">
              <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-violet-100 text-[#6D28D9]">
                <CalendarDays size={26} />
              </div>
              <h3 className="text-base font-extrabold text-slate-900">
                Your workspace is ready
              </h3>
              <p className="mx-auto mt-2 max-w-sm text-sm text-slate-500">
                Create your first plan or load starter examples to see how
                Dashboard, Calendar, Tasks, and Reminders work together.
              </p>
              <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={openCreate}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#6D28D9] px-5 py-2.5 text-sm font-bold text-white shadow-sm shadow-violet-200 transition hover:bg-[#5B21B6]"
                >
                  <Plus size={16} />
                  Create your first plan
                </button>
                <button
                  type="button"
                  onClick={handleLoadSamples}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 transition hover:border-violet-200 hover:bg-violet-50 hover:text-[#6D28D9]"
                >
                  <Sparkles size={15} />
                  Load sample plans
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-6">
              {stats.todayPlans.length > 0 && (
                <div>
                  <div className="mb-3 flex items-center justify-between">
                    <p className="text-xs font-bold uppercase tracking-widest text-[#6D28D9]">
                      Today ({stats.todayPlans.length})
                    </p>
                    <Link
                      href={`/calendar?date=${todayKey}`}
                      className="text-xs font-semibold text-slate-400 hover:text-[#6D28D9]"
                    >
                      View on calendar
                    </Link>
                  </div>
                  <div className="space-y-3">
                    {stats.todayPlans.map((plan) => (
                      <PlanCard
                        key={plan.id}
                        plan={plan}
                        todayKey={todayKey}
                        timeFormat={settings.timeFormat}
                        onToggle={toggleComplete}
                        onEdit={openEdit}
                        onDelete={deletePlan}
                      />
                    ))}
                  </div>
                </div>
              )}

              {stats.upcomingPlans.length > 0 && (
                <div>
                  <div className="mb-3 flex items-center justify-between">
                    <p className="text-xs font-bold uppercase tracking-widest text-slate-400">
                      Upcoming ({stats.upcomingPlans.length})
                    </p>
                    {stats.upcomingPlans.length > 4 && (
                      <Link
                        href="/schedule"
                        className="text-xs font-semibold text-[#6D28D9] hover:underline"
                      >
                        See all {stats.upcomingPlans.length}
                      </Link>
                    )}
                  </div>
                  <div className="space-y-3">
                    {stats.upcomingPlans.slice(0, 4).map((plan) => (
                      <PlanCard
                        key={plan.id}
                        plan={plan}
                        todayKey={todayKey}
                        timeFormat={settings.timeFormat}
                        onToggle={toggleComplete}
                        onEdit={openEdit}
                        onDelete={deletePlan}
                      />
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </section>

        {/* Right Column: Insights + Mini Calendar */}
        <aside className="space-y-6 xl:col-span-4">
          {/* Progress Ring */}
          <div className="planora-card rounded-3xl p-5 sm:p-6">
            <h2 className="text-base font-extrabold text-slate-900">
              Productivity pulse
            </h2>

            <div className="mt-5 flex items-center gap-5">
              <div className="relative h-28 w-28 shrink-0">
                <svg className="h-full w-full -rotate-90" viewBox="0 0 110 110">
                  <circle
                    cx="55"
                    cy="55"
                    r={radius}
                    fill="none"
                    stroke="#EDE9FE"
                    strokeWidth="11"
                  />
                  <circle
                    cx="55"
                    cy="55"
                    r={radius}
                    fill="none"
                    stroke="#6D28D9"
                    strokeWidth="11"
                    strokeLinecap="round"
                    strokeDasharray={circumference}
                    strokeDashoffset={dashOffset}
                    className="transition-all duration-500"
                  />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <span className="text-xl font-extrabold text-slate-900">
                    {isClient ? `${stats.progress}%` : "—"}
                  </span>
                </div>
              </div>

              <div>
                <p className="text-sm font-bold text-slate-900">
                  {stats.progress === 100 && stats.total > 0
                    ? "Outstanding work!"
                    : stats.progress >= 60
                    ? "Strong momentum!"
                    : stats.total === 0
                    ? "Ready to begin"
                    : "Steady progress"}
                </p>
                <p className="mt-1.5 text-xs leading-5 text-slate-500">
                  {isClient
                    ? `${stats.completed} completed, ${stats.pending} remaining across your workspace.`
                    : "Calculating your progress..."}
                </p>
                <Link
                  href="/tasks"
                  className="mt-3 inline-flex items-center gap-1 text-xs font-bold text-[#6D28D9] hover:underline"
                >
                  Open Tasks
                  <ArrowRight size={13} />
                </Link>
              </div>
            </div>
          </div>

          {/* Mini Calendar Widget */}
          <div className="planora-card rounded-3xl p-5 sm:p-6">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-sm font-extrabold text-slate-900">
                {miniMonth
                  ? formatMonthYear(miniMonth.year, miniMonth.month)
                  : "Calendar"}
              </h2>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  aria-label="Previous month"
                  onClick={() =>
                    miniMonth &&
                    setMiniMonthState(
                      shiftMonth(miniMonth.year, miniMonth.month, -1)
                    )
                  }
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-violet-50 hover:text-[#6D28D9]"
                >
                  <ChevronLeft size={16} />
                </button>
                <button
                  type="button"
                  aria-label="Next month"
                  onClick={() =>
                    miniMonth &&
                    setMiniMonthState(
                      shiftMonth(miniMonth.year, miniMonth.month, 1)
                    )
                  }
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-violet-50 hover:text-[#6D28D9]"
                >
                  <ChevronRight size={16} />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-7 gap-1 text-center">
              {getWeekdays(settings.weekStart).map((day) => (
                <span
                  key={day}
                  className="pb-1 text-[10px] font-bold uppercase text-slate-400"
                >
                  {day.slice(0, 2)}
                </span>
              ))}

              {isClient &&
                miniCalendarDays.map((cell) => {
                  const isToday = cell.key === todayKey;
                  const hasPlans = scheduledDates.has(cell.key);
                  return (
                    <Link
                      key={cell.key}
                      href={`/calendar?date=${cell.key}`}
                      className={`relative mx-auto flex h-8 w-8 items-center justify-center rounded-full text-xs font-semibold transition ${
                        isToday
                          ? "bg-[#6D28D9] text-white shadow-sm shadow-violet-200"
                          : cell.isCurrentMonth
                          ? "text-slate-700 hover:bg-violet-50 hover:text-[#6D28D9]"
                          : "text-slate-300 hover:bg-slate-50"
                      }`}
                    >
                      {cell.day}
                      {hasPlans && !isToday && (
                        <span className="absolute bottom-1 h-1 w-1 rounded-full bg-[#6D28D9]" />
                      )}
                    </Link>
                  );
                })}
            </div>

            <Link
              href="/calendar"
              className="mt-4 flex w-full items-center justify-center gap-1.5 rounded-xl bg-violet-50 py-2 text-xs font-bold text-[#6D28D9] transition hover:bg-violet-100"
            >
              Open full calendar
              <ArrowRight size={13} />
            </Link>
          </div>

          {/* Category Breakdown */}
          <div className="planora-card rounded-3xl p-5 sm:p-6">
            <h2 className="text-base font-extrabold text-slate-900">
              By category
            </h2>

            {!isClient || categoryBreakdown.length === 0 ? (
              <p className="mt-3 text-xs leading-5 text-slate-400">
                Your category distribution will appear once you add plans.
              </p>
            ) : (
              <div className="mt-4 space-y-3.5">
                {categoryBreakdown.map(({ category, count }) => {
                  const style = getCategoryStyle(category);
                  const pct = Math.round((count / stats.total) * 100);
                  return (
                    <Link
                      key={category}
                      href={`/schedule?category=${encodeURIComponent(category)}`}
                      className="block group"
                    >
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-slate-700 group-hover:text-[#6D28D9]">
                          {category}
                        </span>
                        <span className="font-bold text-slate-500">
                          {count} ({pct}%)
                        </span>
                      </div>
                      <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-slate-100">
                        <div
                          className={`h-full rounded-full transition-all duration-300 ${style.bar}`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </Link>
                  );
                })}
              </div>
            )}
          </div>
        </aside>
      </div>

      {modalOpen && (
        <PlanModal
          isOpen={modalOpen}
          onClose={() => {
            setModalOpen(false);
            setEditingPlan(null);
          }}
          editingPlan={editingPlan}
          initialDate={todayKey}
        />
      )}
    </AppShell>
  );
}

function KpiCard({ label, value, note, icon, tone = "violet" }) {
  const tones = {
    violet: "bg-violet-50 text-[#6D28D9]",
    emerald: "bg-emerald-50 text-emerald-600",
    amber: "bg-amber-50 text-amber-600",
    brand: "bg-gradient-to-br from-[#7C3AED] to-[#5B21B6] text-white shadow-sm shadow-violet-200",
  };

  return (
    <div className="planora-card planora-card-hover rounded-2xl p-4 sm:p-5">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-semibold text-slate-500 sm:text-sm">{label}</p>
        <div
          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${tones[tone]}`}
        >
          {icon}
        </div>
      </div>
      <p className="mt-3 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
        {value}
      </p>
      <p className="mt-1 text-[11px] text-slate-400">{note}</p>
    </div>
  );
}
