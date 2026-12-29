"use client";

import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  CalendarDays,
  Plus,
  RotateCcw,
  Search,
  SlidersHorizontal,
  X,
} from "lucide-react";
import AppShell from "@/components/AppShell";
import PlanCard from "@/components/PlanCard";
import PlanModal from "@/components/PlanModal";
import {
  CATEGORIES,
  PRIORITIES,
  formatFullDate,
  formatRelativeDate,
  getPriorityMeta,
  isPlanOverdue,
  sortPlansByDateTime,
} from "@/lib/plans";
import {
  useIsClient,
  usePlanActions,
  usePlans,
  useSettings,
  useTodayKey,
} from "@/lib/usePlans";

export default function SchedulePage() {
  return (
    <Suspense
      fallback={
        <AppShell title="My Schedule" subtitle="All your plans in one place">
          <div className="space-y-3">
            {[1, 2, 3].map((i) => (
              <div
                key={i}
                className="h-24 animate-pulse rounded-2xl bg-white/80"
              />
            ))}
          </div>
        </AppShell>
      }
    >
      <ScheduleContent />
    </Suspense>
  );
}

function ScheduleContent() {
  const searchParams = useSearchParams();
  const searchInputRef = useRef(null);

  const rawCategory = searchParams.get("category") || "All";
  const categoryFilter = CATEGORIES.includes(rawCategory) ? rawCategory : "All";
  const shouldFocusSearch = searchParams.get("focus") === "search";

  const plans = usePlans();
  const settings = useSettings();
  const isClient = useIsClient();
  const todayKey = useTodayKey();
  const { toggleComplete, deletePlan } = usePlanActions();

  const [statusTab, setStatusTab] = useState("all");
  const [search, setSearch] = useState("");
  const [priorityFilter, setPriorityFilter] = useState("all");
  const [sortOrder, setSortOrder] = useState("earliest");

  const [modalOpen, setModalOpen] = useState(false);
  const [editingPlan, setEditingPlan] = useState(null);

  useEffect(() => {
    if (!shouldFocusSearch) return;
    const timer = window.setTimeout(() => {
      searchInputRef.current?.focus();
      searchInputRef.current?.select();
    }, 0);

    const params = new URLSearchParams(window.location.search);
    params.delete("focus");
    const nextUrl = params.toString()
      ? `/schedule?${params.toString()}`
      : "/schedule";
    window.history.replaceState(null, "", nextUrl);

    return () => window.clearTimeout(timer);
  }, [shouldFocusSearch]);

  function updateCategoryInUrl(nextCategory) {
    const params = new URLSearchParams(window.location.search);
    const currentParam = params.get("category") || "All";
    const currentCategory = CATEGORIES.includes(currentParam)
      ? currentParam
      : "All";

    if (nextCategory === currentCategory && !params.has("focus")) return;

    params.delete("focus");
    if (nextCategory === "All") {
      params.delete("category");
    } else {
      params.set("category", nextCategory);
    }

    const nextUrl = params.toString()
      ? `/schedule?${params.toString()}`
      : "/schedule";

    if (nextUrl === `${window.location.pathname}${window.location.search}`) {
      return;
    }

    window.history.pushState(null, "", nextUrl);
  }

  const tabCounts = useMemo(() => {
    const today = plans.filter(
      (plan) => todayKey && plan.date === todayKey
    ).length;
    const upcoming = plans.filter(
      (plan) => !plan.completed && todayKey && plan.date > todayKey
    ).length;
    const overdue = plans.filter((plan) => isPlanOverdue(plan, todayKey)).length;
    const completed = plans.filter((plan) => plan.completed).length;

    return {
      all: plans.length,
      today,
      upcoming,
      overdue,
      completed,
    };
  }, [plans, todayKey]);

  const filteredPlans = useMemo(() => {
    let result = [...plans];

    if (statusTab === "today") {
      result = result.filter((plan) => todayKey && plan.date === todayKey);
    } else if (statusTab === "upcoming") {
      result = result.filter(
        (plan) => !plan.completed && todayKey && plan.date > todayKey
      );
    } else if (statusTab === "overdue") {
      result = result.filter((plan) => isPlanOverdue(plan, todayKey));
    } else if (statusTab === "completed") {
      result = result.filter((plan) => plan.completed);
    }

    if (search.trim()) {
      const q = search.toLowerCase();
      result = result.filter((plan) =>
        `${plan.title} ${plan.description || ""} ${plan.category || ""}`
          .toLowerCase()
          .includes(q)
      );
    }

    if (categoryFilter !== "All") {
      result = result.filter((plan) => plan.category === categoryFilter);
    }

    if (priorityFilter !== "all") {
      result = result.filter(
        (plan) => (plan.priority || "medium") === priorityFilter
      );
    }

    if (sortOrder === "latest") {
      result.sort((a, b) => sortPlansByDateTime(b, a));
    } else if (sortOrder === "priority") {
      result.sort((a, b) => {
        const diff =
          getPriorityMeta(b.priority).rank - getPriorityMeta(a.priority).rank;
        return diff !== 0 ? diff : sortPlansByDateTime(a, b);
      });
    } else {
      result.sort(sortPlansByDateTime);
    }

    return result;
  }, [
    plans,
    statusTab,
    search,
    categoryFilter,
    priorityFilter,
    sortOrder,
    todayKey,
  ]);

  const groupedByDate = useMemo(() => {
    if (sortOrder === "priority") return null;
    const groups = [];
    const indexByDate = new Map();

    for (const plan of filteredPlans) {
      const key = plan.date || "unscheduled";
      if (!indexByDate.has(key)) {
        indexByDate.set(key, groups.length);
        groups.push({ dateKey: key, items: [] });
      }
      groups[indexByDate.get(key)].items.push(plan);
    }

    return groups;
  }, [filteredPlans, sortOrder]);

  const hasActiveFilters =
    search.trim() !== "" ||
    categoryFilter !== "All" ||
    priorityFilter !== "all" ||
    statusTab !== "all";

  function clearFilters() {
    setSearch("");
    setPriorityFilter("all");
    setStatusTab("all");
    if (categoryFilter !== "All") {
      updateCategoryInUrl("All");
    }
  }

  function openCreate() {
    setEditingPlan(null);
    setModalOpen(true);
  }

  function openEdit(plan) {
    setEditingPlan(plan);
    setModalOpen(true);
  }

  const tabs = [
    { id: "all", label: "All", count: tabCounts.all },
    { id: "today", label: "Today", count: tabCounts.today },
    { id: "upcoming", label: "Upcoming", count: tabCounts.upcoming },
    { id: "overdue", label: "Overdue", count: tabCounts.overdue, danger: true },
    { id: "completed", label: "Completed", count: tabCounts.completed },
  ];

  return (
    <AppShell
      title="My Schedule"
      subtitle="Search, filter, group, and manage every scheduled plan"
      onNewPlan={openCreate}
    >
      {/* Status Tabs */}
      <section className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5 rounded-2xl border border-slate-200/80 bg-white p-1.5 shadow-xs">
          {tabs.map((tab) => {
            const active = statusTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusTab(tab.id)}
                className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-bold transition sm:text-sm ${
                  active
                    ? "bg-[#6D28D9] text-white shadow-sm shadow-violet-200"
                    : "text-slate-600 hover:bg-violet-50 hover:text-[#6D28D9]"
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                    active
                      ? "bg-white/20 text-white"
                      : tab.danger && tab.count > 0
                      ? "bg-rose-100 text-rose-700"
                      : "bg-slate-100 text-slate-500"
                  }`}
                >
                  {isClient ? tab.count : "—"}
                </span>
              </button>
            );
          })}
        </div>

        <Link
          href="/calendar"
          className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-bold text-[#6D28D9] shadow-xs transition hover:border-violet-200 hover:bg-violet-50 sm:text-sm"
        >
          <CalendarDays size={16} />
          Calendar view
        </Link>
      </section>

      {/* Filter Bar */}
      <section className="planora-card mb-6 rounded-2xl p-4">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
          <div className="relative md:col-span-5">
            <Search
              size={16}
              className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
            />
            <input
              ref={searchInputRef}
              id="schedule-search"
              type="search"
              aria-label="Search plans"
              placeholder="Search title, notes, or category..."
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50/50 py-2.5 pl-10 pr-9 text-sm outline-none transition focus:border-[#6D28D9] focus:bg-white focus:ring-4 focus:ring-violet-100"
            />
            {search && (
              <button
                type="button"
                onClick={() => {
                  setSearch("");
                  searchInputRef.current?.focus();
                }}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X size={14} />
              </button>
            )}
          </div>

          <div className="relative md:col-span-3">
            <SlidersHorizontal
              size={15}
              className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
            />
            <select
              value={categoryFilter}
              onChange={(event) => updateCategoryInUrl(event.target.value)}
              aria-label="Filter by category"
              className="w-full appearance-none rounded-xl border border-slate-200 bg-slate-50/50 py-2.5 pl-9 pr-4 text-sm font-medium outline-none transition focus:border-[#6D28D9] focus:bg-white"
            >
              <option value="All">All categories</option>
              {CATEGORIES.map((category) => (
                <option key={category} value={category}>
                  {category}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2">
            <select
              value={priorityFilter}
              onChange={(event) => setPriorityFilter(event.target.value)}
              aria-label="Filter by priority"
              className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 text-sm font-medium outline-none transition focus:border-[#6D28D9] focus:bg-white"
            >
              <option value="all">All priorities</option>
              {PRIORITIES.map((priority) => (
                <option key={priority} value={priority}>
                  {getPriorityMeta(priority).label}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2">
            <select
              value={sortOrder}
              onChange={(event) => setSortOrder(event.target.value)}
              aria-label="Sort order"
              className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 text-sm font-medium outline-none transition focus:border-[#6D28D9] focus:bg-white"
            >
              <option value="earliest">Earliest first</option>
              <option value="latest">Latest first</option>
              <option value="priority">By priority</option>
            </select>
          </div>
        </div>

        {hasActiveFilters && (
          <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-3">
            <span className="text-xs font-medium text-slate-500">
              Showing {filteredPlans.length} matching{" "}
              {filteredPlans.length === 1 ? "plan" : "plans"}
            </span>
            <button
              type="button"
              onClick={clearFilters}
              className="inline-flex items-center gap-1 text-xs font-bold text-[#6D28D9] hover:underline"
            >
              <RotateCcw size={13} />
              Reset filters
            </button>
          </div>
        )}
      </section>

      {/* Plans List */}
      {!isClient ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-24 animate-pulse rounded-2xl bg-white/80"
            />
          ))}
        </div>
      ) : filteredPlans.length === 0 ? (
        <div className="planora-card rounded-3xl px-6 py-14 text-center">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-violet-50 text-[#6D28D9]">
            <CalendarDays size={26} />
          </div>
          <h3 className="text-lg font-extrabold text-slate-900">
            No matching plans
          </h3>
          <p className="mt-1.5 text-sm text-slate-500">
            {hasActiveFilters
              ? "Try adjusting your search or filter selections."
              : "You haven't scheduled any plans yet."}
          </p>
          <div className="mt-5 flex justify-center gap-3">
            {hasActiveFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                Reset filters
              </button>
            )}
            <button
              type="button"
              onClick={openCreate}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#6D28D9] px-5 py-2.5 text-sm font-bold text-white shadow-sm shadow-violet-200 hover:bg-[#5B21B6]"
            >
              <Plus size={16} />
              New plan
            </button>
          </div>
        </div>
      ) : groupedByDate ? (
        <div className="space-y-7">
          {groupedByDate.map(({ dateKey, items }) => (
            <section key={dateKey}>
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2 px-1">
                <div className="flex items-center gap-2.5">
                  <h2 className="text-sm font-extrabold text-slate-900">
                    {dateKey === "unscheduled"
                      ? "Unscheduled"
                      : formatRelativeDate(dateKey, todayKey)}
                  </h2>
                  {dateKey !== "unscheduled" && (
                    <span className="text-xs font-medium text-slate-400">
                      {formatFullDate(dateKey)}
                    </span>
                  )}
                </div>

                {dateKey !== "unscheduled" && (
                  <Link
                    href={`/calendar?date=${dateKey}`}
                    className="text-xs font-semibold text-[#6D28D9] hover:underline"
                  >
                    Open in Calendar
                  </Link>
                )}
              </div>

              <div className="space-y-3">
                {items.map((plan) => (
                  <PlanCard
                    key={plan.id}
                    plan={plan}
                    todayKey={todayKey}
                    timeFormat={settings.timeFormat}
                    showDate={false}
                    onToggle={toggleComplete}
                    onEdit={openEdit}
                    onDelete={deletePlan}
                  />
                ))}
              </div>
            </section>
          ))}
        </div>
      ) : (
        <div className="space-y-3">
          {filteredPlans.map((plan) => (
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
      )}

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
