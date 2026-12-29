"use client";

import { Suspense, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Plus,
  Sparkles,
} from "lucide-react";
import AppShell from "@/components/AppShell";
import PlanCard from "@/components/PlanCard";
import PlanModal from "@/components/PlanModal";
import {
  formatFullDate,
  formatMonthYear,
  getCalendarDays,
  getCategoryStyle,
  getWeekdays,
  parseDateKey,
  shiftMonth,
  sortPlansByDateTime,
} from "@/lib/plans";
import { isValidDateKey } from "@/lib/backup";
import {
  useIsClient,
  usePlanActions,
  usePlans,
  useSettings,
  useTodayKey,
} from "@/lib/usePlans";

export default function CalendarPage() {
  return (
    <Suspense
      fallback={
        <AppShell title="Calendar" subtitle="Monthly overview of your plans">
          <div className="h-[520px] animate-pulse rounded-3xl bg-white/80" />
        </AppShell>
      }
    >
      <CalendarContent />
    </Suspense>
  );
}

function CalendarContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const rawDateParam = searchParams.get("date");
  const urlDateKey = isValidDateKey(rawDateParam) ? rawDateParam : "";

  const plans = usePlans();
  const settings = useSettings();
  const isClient = useIsClient();
  const todayKey = useTodayKey();
  const { toggleComplete, deletePlan } = usePlanActions();

  // Month browsing override is tied to the urlDateKey it started from.
  // Whenever urlDateKey changes (Back/Forward, direct link, day click),
  // the grid automatically snaps to that date's month with zero effect loops.
  const [monthBrowse, setMonthBrowse] = useState(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingPlan, setEditingPlan] = useState(null);
  const [modalInitialDate, setModalInitialDate] = useState("");

  const selectedDateKey = urlDateKey || todayKey;

  const activeMonth = useMemo(() => {
    if (monthBrowse && monthBrowse.forDateKey === urlDateKey) {
      return { year: monthBrowse.year, month: monthBrowse.month };
    }
    const seedKey = urlDateKey || todayKey;
    if (!seedKey) return null;
    const seedDate = parseDateKey(seedKey);
    return { year: seedDate.getFullYear(), month: seedDate.getMonth() };
  }, [monthBrowse, urlDateKey, todayKey]);

  const weekdays = useMemo(
    () => getWeekdays(settings.weekStart),
    [settings.weekStart]
  );

  // Group plans once into a { "YYYY-MM-DD": Plan[] } map for O(1) lookup per day cell.
  const plansByDate = useMemo(() => {
    const grouped = {};
    for (const plan of plans) {
      if (!plan?.date) continue;
      if (!grouped[plan.date]) {
        grouped[plan.date] = [];
      }
      grouped[plan.date].push(plan);
    }
    for (const dateKey of Object.keys(grouped)) {
      grouped[dateKey].sort(sortPlansByDateTime);
    }
    return grouped;
  }, [plans]);

  const calendarDays = useMemo(() => {
    if (!activeMonth) return [];
    return getCalendarDays(
      activeMonth.year,
      activeMonth.month,
      settings.weekStart
    );
  }, [activeMonth, settings.weekStart]);

  const monthStats = useMemo(() => {
    if (!activeMonth) {
      return { total: 0, completed: 0, pending: 0, scheduledDays: 0 };
    }
    const prefix = `${activeMonth.year}-${String(activeMonth.month + 1).padStart(
      2,
      "0"
    )}-`;
    const monthPlans = plans.filter(
      (plan) => typeof plan.date === "string" && plan.date.startsWith(prefix)
    );
    const completed = monthPlans.filter((plan) => plan.completed).length;
    const scheduledDays = new Set(monthPlans.map((plan) => plan.date)).size;

    return {
      total: monthPlans.length,
      completed,
      pending: monthPlans.length - completed,
      scheduledDays,
    };
  }, [plans, activeMonth]);

  const selectedPlans = selectedDateKey ? plansByDate[selectedDateKey] || [] : [];
  const selectedCompletedCount = selectedPlans.filter(
    (plan) => plan.completed
  ).length;

  function navigateToDate(dateKey) {
    setMonthBrowse(null);
    if (!dateKey || dateKey === urlDateKey) return;
    router.push(`/calendar?date=${dateKey}`, { scroll: false });
  }

  function handlePrevMonth() {
    if (!activeMonth) return;
    const next = shiftMonth(activeMonth.year, activeMonth.month, -1);
    setMonthBrowse({ forDateKey: urlDateKey, ...next });
  }

  function handleNextMonth() {
    if (!activeMonth) return;
    const next = shiftMonth(activeMonth.year, activeMonth.month, 1);
    setMonthBrowse({ forDateKey: urlDateKey, ...next });
  }

  function handleGoToday() {
    if (!todayKey) return;
    navigateToDate(todayKey);
  }

  function handleSelectDay(cell) {
    navigateToDate(cell.key);
  }

  function openCreate(dateKey = selectedDateKey || todayKey) {
    setEditingPlan(null);
    setModalInitialDate(dateKey);
    setModalOpen(true);
  }

  function openEdit(plan) {
    setEditingPlan(plan);
    setModalInitialDate(plan.date || selectedDateKey);
    setModalOpen(true);
  }

  function handlePlanSaved(savedPlan) {
    if (!savedPlan?.date) return;
    navigateToDate(savedPlan.date);
  }

  const isTodaySelectedAndViewed =
    Boolean(activeMonth && todayKey) &&
    selectedDateKey === todayKey &&
    (() => {
      const today = parseDateKey(todayKey);
      return (
        activeMonth.year === today.getFullYear() &&
        activeMonth.month === today.getMonth()
      );
    })();

  return (
    <AppShell
      title="Calendar"
      subtitle="See every scheduled day at a glance and manage plans directly"
      onNewPlan={() => openCreate(selectedDateKey)}
    >
      {/* Month Summary Strip */}
      <section className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
        <StatChip
          label="This month"
          value={isClient ? monthStats.total : "—"}
          icon={<CalendarDays size={18} />}
        />
        <StatChip
          label="Completed"
          value={isClient ? monthStats.completed : "—"}
          icon={<CheckCircle2 size={18} />}
        />
        <StatChip
          label="Pending"
          value={isClient ? monthStats.pending : "—"}
          icon={<Clock size={18} />}
        />
        <StatChip
          label="Scheduled days"
          value={isClient ? monthStats.scheduledDays : "—"}
          icon={<Sparkles size={18} />}
        />
      </section>

      {/* Main Split Grid */}
      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-12">
        {/* Calendar Card */}
        <section className="planora-card overflow-hidden rounded-3xl xl:col-span-8">
          {/* Month Header */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4 sm:px-6">
            <div>
              <h2 className="text-xl font-extrabold tracking-tight text-slate-900 sm:text-2xl">
                {activeMonth
                  ? formatMonthYear(activeMonth.year, activeMonth.month)
                  : "Loading..."}
              </h2>
              <p className="mt-0.5 text-xs text-slate-400">
                Week starts on{" "}
                {settings.weekStart === "monday" ? "Monday" : "Sunday"} ·{" "}
                <Link
                  href="/settings"
                  className="font-semibold text-[#6D28D9] hover:underline"
                >
                  Change in Settings
                </Link>
              </p>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleGoToday}
                disabled={!isClient || isTodaySelectedAndViewed}
                className="rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-bold text-slate-700 transition hover:border-violet-200 hover:bg-violet-50 hover:text-[#6D28D9] disabled:cursor-not-allowed disabled:opacity-40 sm:text-sm"
              >
                Today
              </button>

              <div className="flex items-center rounded-xl border border-slate-200 bg-white p-0.5">
                <button
                  type="button"
                  onClick={handlePrevMonth}
                  aria-label="Previous month"
                  disabled={!isClient}
                  className="rounded-lg p-2 text-slate-600 transition hover:bg-violet-50 hover:text-[#6D28D9] disabled:opacity-40"
                >
                  <ChevronLeft size={18} />
                </button>
                <button
                  type="button"
                  onClick={handleNextMonth}
                  aria-label="Next month"
                  disabled={!isClient}
                  className="rounded-lg p-2 text-slate-600 transition hover:bg-violet-50 hover:text-[#6D28D9] disabled:opacity-40"
                >
                  <ChevronRight size={18} />
                </button>
              </div>
            </div>
          </div>

          {/* Weekday Labels */}
          <div className="grid grid-cols-7 border-b border-slate-100 bg-[#FAF9FE]">
            {weekdays.map((day) => (
              <div
                key={day}
                className="py-3 text-center text-[11px] font-bold uppercase tracking-wider text-slate-500 sm:text-xs"
              >
                {day}
              </div>
            ))}
          </div>

          {/* Calendar Cells */}
          {!isClient || calendarDays.length === 0 ? (
            <div className="grid grid-cols-7 gap-px bg-slate-100">
              {Array.from({ length: 42 }).map((_, index) => (
                <div
                  key={index}
                  className="h-16 animate-pulse bg-white p-2 sm:h-28"
                />
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-7 gap-px bg-slate-100/90">
              {calendarDays.map((cell) => {
                const dayPlans = plansByDate[cell.key] || [];
                const hasPlans = dayPlans.length > 0;
                const isToday = cell.key === todayKey;
                const isSelected = cell.key === selectedDateKey;
                const allCompleted =
                  hasPlans && dayPlans.every((plan) => plan.completed);

                const labelParts = [formatFullDate(cell.key)];
                if (isToday) labelParts.push("today");
                labelParts.push(
                  hasPlans
                    ? `${dayPlans.length} ${
                        dayPlans.length === 1 ? "plan" : "plans"
                      }`
                    : "no plans"
                );

                return (
                  <button
                    key={cell.key}
                    type="button"
                    onClick={() => handleSelectDay(cell)}
                    aria-label={labelParts.join(", ")}
                    aria-pressed={isSelected}
                    className={`group flex min-h-[4.5rem] flex-col items-center p-1.5 text-left transition focus:z-10 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#6D28D9] sm:min-h-[6.75rem] sm:items-stretch sm:p-2 ${
                      isSelected
                        ? "bg-violet-50/90 ring-2 ring-inset ring-[#6D28D9]"
                        : hasPlans && cell.isCurrentMonth
                        ? "bg-violet-50/25 hover:bg-violet-50/70"
                        : cell.isCurrentMonth
                        ? "bg-white hover:bg-slate-50"
                        : "bg-slate-50/70 hover:bg-violet-50/40"
                    }`}
                  >
                    <div className="flex w-full items-center justify-center sm:justify-between">
                      <span
                        className={`inline-flex h-7 w-7 items-center justify-center rounded-full text-xs font-semibold transition sm:text-sm ${
                          isToday
                            ? "bg-[#6D28D9] text-white shadow-sm shadow-violet-200"
                            : isSelected
                            ? "bg-white font-bold text-[#6D28D9] ring-1 ring-violet-200"
                            : cell.isCurrentMonth
                            ? "text-slate-800 group-hover:text-[#6D28D9]"
                            : "text-slate-400"
                        }`}
                      >
                        {cell.day}
                      </span>

                      {hasPlans && (
                        <span className="hidden rounded-full bg-violet-100 px-1.5 py-0.5 text-[10px] font-bold text-[#6D28D9] sm:inline-block">
                          {dayPlans.length}
                        </span>
                      )}
                    </div>

                    {/* Mobile dot indicators */}
                    {hasPlans && (
                      <div className="mt-1.5 flex items-center justify-center gap-1 sm:hidden">
                        {dayPlans.slice(0, 3).map((plan) => {
                          const style = getCategoryStyle(plan.category);
                          return (
                            <span
                              key={plan.id}
                              className={`h-1.5 w-1.5 rounded-full ${
                                plan.completed ? "bg-emerald-400" : style.dot
                              }`}
                            />
                          );
                        })}
                        {dayPlans.length > 3 && (
                          <span className="text-[9px] font-bold leading-none text-[#6D28D9]">
                            +
                          </span>
                        )}
                      </div>
                    )}

                    {/* Desktop plan pills */}
                    {hasPlans && (
                      <div
                        className={`mt-1.5 hidden w-full flex-col gap-1 sm:flex ${
                          allCompleted ? "opacity-70" : ""
                        }`}
                      >
                        {dayPlans.slice(0, 2).map((plan) => {
                          const style = getCategoryStyle(plan.category);
                          return (
                            <span
                              key={plan.id}
                              className={`truncate rounded-md border px-1.5 py-0.5 text-[11px] font-medium ${
                                plan.completed
                                  ? "border-slate-200 bg-slate-100 text-slate-400 line-through"
                                  : style.pill
                              }`}
                            >
                              {plan.title}
                            </span>
                          );
                        })}

                        {dayPlans.length > 2 && (
                          <span className="px-1 text-[10px] font-bold text-[#6D28D9]">
                            +{dayPlans.length - 2} more
                          </span>
                        )}
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          )}

          {/* Legend */}
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-slate-100 bg-[#FAF9FE] px-5 py-3 text-xs text-slate-500 sm:px-6">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-[#6D28D9]" />
              Today
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm border border-[#6D28D9] bg-violet-50" />
              Selected date
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-violet-200" />
              Scheduled day
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-400" />
              Completed
            </span>
          </div>
        </section>

        {/* Selected Date Panel */}
        <aside className="planora-card rounded-3xl p-5 sm:p-6 xl:sticky xl:top-24 xl:col-span-4">
          <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-4">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-[11px] font-bold uppercase tracking-widest text-[#6D28D9]">
                  Selected Date
                </p>
                {selectedDateKey && selectedDateKey === todayKey && (
                  <span className="rounded-full bg-[#6D28D9] px-2 py-0.5 text-[10px] font-bold text-white">
                    Today
                  </span>
                )}
              </div>

              <h2 className="mt-1.5 text-lg font-extrabold tracking-tight text-slate-900">
                {selectedDateKey ? formatFullDate(selectedDateKey) : "Loading..."}
              </h2>

              <p className="mt-1 text-xs text-slate-500">
                {!isClient
                  ? "Loading scheduled plans..."
                  : selectedPlans.length === 0
                  ? "No plans scheduled yet."
                  : `${selectedPlans.length} ${
                      selectedPlans.length === 1 ? "plan" : "plans"
                    } · ${selectedCompletedCount} completed`}
              </p>
            </div>

            <button
              type="button"
              onClick={() => openCreate(selectedDateKey)}
              disabled={!isClient || !selectedDateKey}
              aria-label="Add plan on selected date"
              title="Add plan on this date"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-violet-50 text-[#6D28D9] transition hover:bg-[#6D28D9] hover:text-white disabled:opacity-40"
            >
              <Plus size={18} />
            </button>
          </div>

          <div className="mt-4">
            {!isClient ? (
              <div className="space-y-3">
                <div className="h-20 animate-pulse rounded-2xl bg-slate-100" />
                <div className="h-20 animate-pulse rounded-2xl bg-slate-100" />
              </div>
            ) : selectedPlans.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-violet-200 bg-violet-50/40 px-5 py-10 text-center">
                <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-white text-[#6D28D9] shadow-sm">
                  <CalendarDays size={22} />
                </div>
                <h3 className="text-sm font-bold text-slate-800">
                  Nothing scheduled
                </h3>
                <p className="mt-1.5 text-xs leading-5 text-slate-500">
                  This day is wide open. Add something important to stay ahead.
                </p>
                <button
                  type="button"
                  onClick={() => openCreate(selectedDateKey)}
                  className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-[#6D28D9] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#5B21B6]"
                >
                  <Plus size={14} />
                  Add plan
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                {selectedPlans.map((plan) => (
                  <PlanCard
                    key={plan.id}
                    plan={plan}
                    todayKey={todayKey}
                    timeFormat={settings.timeFormat}
                    showDate={false}
                    compact
                    onToggle={toggleComplete}
                    onEdit={openEdit}
                    onDelete={deletePlan}
                  />
                ))}
              </div>
            )}

            <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-4">
              <Link
                href="/schedule"
                className="inline-flex items-center gap-1.5 text-xs font-bold text-[#6D28D9] hover:underline"
              >
                All plans in Schedule
                <ArrowRight size={13} />
              </Link>
              <Link
                href="/tasks"
                className="text-xs font-semibold text-slate-500 hover:text-[#6D28D9]"
              >
                Tasks view
              </Link>
            </div>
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
          initialDate={modalInitialDate || selectedDateKey}
          onSaved={handlePlanSaved}
        />
      )}
    </AppShell>
  );
}

function StatChip({ label, value, icon }) {
  return (
    <div className="planora-card flex items-center justify-between rounded-2xl px-4 py-3.5">
      <div>
        <p className="text-xs font-medium text-slate-500">{label}</p>
        <p className="mt-1 text-xl font-extrabold text-slate-900 sm:text-2xl">
          {value}
        </p>
      </div>
      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-violet-50 text-[#6D28D9]">
        {icon}
      </div>
    </div>
  );
}
