"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  CheckSquare,
  Flame,
  Plus,
  Trash2,
} from "lucide-react";
import AppShell from "@/components/AppShell";
import PlanCard from "@/components/PlanCard";
import PlanModal from "@/components/PlanModal";
import {
  PRIORITIES,
  createPlanId,
  formatTime,
  getPriorityMeta,
  getReminderLabel,
  isPlanOverdue,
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

export default function TasksPage() {
  const plans = usePlans();
  const settings = useSettings();
  const isClient = useIsClient();
  const todayKey = useTodayKey();
  const { toggleComplete, deletePlan, clearCompleted } = usePlanActions();

  const [filter, setFilter] = useState("todo");
  const [quickTitle, setQuickTitle] = useState("");
  const [quickDate, setQuickDate] = useState("");
  const [quickPriority, setQuickPriority] = useState("high");

  const [modalOpen, setModalOpen] = useState(false);
  const [editingPlan, setEditingPlan] = useState(null);

  const counts = useMemo(() => {
    const completed = plans.filter((plan) => plan.completed).length;
    const todo = plans.length - completed;
    const high = plans.filter(
      (plan) => !plan.completed && plan.priority === "high"
    ).length;
    const overdue = plans.filter((plan) => isPlanOverdue(plan, todayKey)).length;
    const progress =
      plans.length === 0 ? 0 : Math.round((completed / plans.length) * 100);

    return {
      all: plans.length,
      todo,
      high,
      overdue,
      completed,
      progress,
    };
  }, [plans, todayKey]);

  const filteredTasks = useMemo(() => {
    let list = [...plans];

    if (filter === "todo") {
      list = list.filter((plan) => !plan.completed);
    } else if (filter === "high") {
      list = list.filter((plan) => !plan.completed && plan.priority === "high");
    } else if (filter === "overdue") {
      list = list.filter((plan) => isPlanOverdue(plan, todayKey));
    } else if (filter === "completed") {
      list = list.filter((plan) => plan.completed);
    }

    list.sort((a, b) => {
      if (a.completed !== b.completed) return a.completed ? 1 : -1;
      const priorityDiff =
        getPriorityMeta(b.priority).rank - getPriorityMeta(a.priority).rank;
      if (priorityDiff !== 0) return priorityDiff;
      return sortPlansByDateTime(a, b);
    });

    return list;
  }, [plans, filter, todayKey]);

  function handleQuickAdd(event) {
    event.preventDefault();
    const title = quickTitle.trim();
    if (!title) return;

    const startTime = settings.defaultStartTime || "09:00";
    const endTime =
      settings.defaultEndTime && settings.defaultEndTime > startTime
        ? settings.defaultEndTime
        : "10:00";
    const reminderMinutes =
      settings.defaultReminderMinutes !== undefined &&
      settings.defaultReminderMinutes !== null
        ? String(settings.defaultReminderMinutes)
        : "15";

    const newTask = {
      id: createPlanId(),
      title,
      description: "",
      category: settings.defaultCategory || "Personal",
      priority: quickPriority,
      date: quickDate || todayKey,
      startTime,
      endTime,
      reminderMinutes,
      completed: false,
    };

    writePlans([...plans, newTask]);
    setQuickTitle("");
  }

  function handleDeleteTask(id) {
    deletePlan(id, "Delete this task?");
  }

  function handleClearCompleted() {
    clearCompleted(
      `Remove all ${counts.completed} completed tasks permanently?`
    );
  }

  function openEdit(plan) {
    setEditingPlan(plan);
    setModalOpen(true);
  }

  const tabs = [
    { id: "todo", label: "To Do", count: counts.todo },
    { id: "high", label: "High Priority", count: counts.high },
    { id: "overdue", label: "Overdue", count: counts.overdue, danger: true },
    { id: "completed", label: "Completed", count: counts.completed },
    { id: "all", label: "All", count: counts.all },
  ];

  return (
    <AppShell
      title="Tasks"
      subtitle="Prioritize what matters and check off progress quickly"
      onNewPlan={() => {
        setEditingPlan(null);
        setModalOpen(true);
      }}
    >
      {/* Quick Add Card */}
      <section className="planora-card mb-6 rounded-3xl p-4 sm:p-5">
        <form
          onSubmit={handleQuickAdd}
          className="flex flex-col gap-3 lg:flex-row lg:items-center"
        >
          <div className="relative flex-1">
            <Plus
              size={18}
              className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#6D28D9]"
            />
            <input
              type="text"
              value={quickTitle}
              onChange={(event) => setQuickTitle(event.target.value)}
              placeholder="Quick add a task and press Enter..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50/60 py-3 pl-10 pr-4 text-sm font-medium outline-none transition placeholder:text-slate-400 focus:border-[#6D28D9] focus:bg-white focus:ring-4 focus:ring-violet-100"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              type="date"
              value={quickDate || todayKey}
              onChange={(event) => setQuickDate(event.target.value)}
              aria-label="Task date"
              className="rounded-xl border border-slate-200 bg-slate-50/60 px-3 py-2.5 text-sm font-medium outline-none focus:border-[#6D28D9] focus:bg-white"
            />

            <select
              value={quickPriority}
              onChange={(event) => setQuickPriority(event.target.value)}
              aria-label="Task priority"
              className="rounded-xl border border-slate-200 bg-slate-50/60 px-3 py-2.5 text-sm font-medium outline-none focus:border-[#6D28D9] focus:bg-white"
            >
              {PRIORITIES.map((priority) => (
                <option key={priority} value={priority}>
                  {getPriorityMeta(priority).label} priority
                </option>
              ))}
            </select>

            <button
              type="submit"
              disabled={!quickTitle.trim()}
              className="rounded-xl bg-[#6D28D9] px-5 py-2.5 text-sm font-bold text-white shadow-sm shadow-violet-200 transition hover:bg-[#5B21B6] disabled:opacity-40"
            >
              Add task
            </button>
          </div>
        </form>

        {isClient && (
          <p className="mt-2.5 px-1 text-[11px] text-slate-400">
            Quick Add defaults: {settings.defaultCategory || "Personal"} ·{" "}
            {formatTime(settings.defaultStartTime || "09:00", settings.timeFormat)}{" "}
            –{" "}
            {formatTime(
              settings.defaultEndTime &&
                settings.defaultEndTime > (settings.defaultStartTime || "09:00")
                ? settings.defaultEndTime
                : "10:00",
              settings.timeFormat
            )}{" "}
            ·{" "}
            {getReminderLabel(settings.defaultReminderMinutes) || "No reminder"}{" "}
            ·{" "}
            <Link
              href="/settings"
              className="font-semibold text-[#6D28D9] hover:underline"
            >
              Customize in Settings
            </Link>
          </p>
        )}
      </section>

      {/* Progress Strip */}
      <section className="planora-card mb-6 rounded-2xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-violet-50 text-[#6D28D9]">
              <CheckSquare size={20} />
            </div>
            <div>
              <h2 className="text-sm font-extrabold text-slate-900">
                Task completion
              </h2>
              <p className="text-xs text-slate-500">
                {isClient
                  ? `${counts.completed} of ${counts.all} completed · ${counts.high} high priority open`
                  : "Calculating progress..."}
              </p>
            </div>
          </div>

          <span className="text-2xl font-extrabold text-[#6D28D9]">
            {isClient ? `${counts.progress}%` : "—"}
          </span>
        </div>

        <div className="mt-4 h-2.5 overflow-hidden rounded-full bg-violet-100">
          <div
            className="h-full rounded-full bg-gradient-to-r from-[#7C3AED] to-[#5B21B6] transition-all duration-300"
            style={{ width: isClient ? `${counts.progress}%` : "0%" }}
          />
        </div>
      </section>

      {/* Filter Tabs + Clear Completed */}
      <section className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5 rounded-2xl border border-slate-200/80 bg-white p-1.5 shadow-xs">
          {tabs.map((tab) => {
            const active = filter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition sm:text-sm ${
                  active
                    ? "bg-[#6D28D9] text-white shadow-sm shadow-violet-200"
                    : "text-slate-600 hover:bg-violet-50 hover:text-[#6D28D9]"
                }`}
              >
                {tab.id === "high" && <Flame size={14} />}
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

        {isClient && counts.completed > 0 && (
          <button
            type="button"
            onClick={handleClearCompleted}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-rose-600 transition hover:border-rose-200 hover:bg-rose-50"
          >
            <Trash2 size={14} />
            Clear completed ({counts.completed})
          </button>
        )}
      </section>

      {/* Tasks List */}
      {!isClient ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-24 animate-pulse rounded-2xl bg-white/80"
            />
          ))}
        </div>
      ) : filteredTasks.length === 0 ? (
        <div className="planora-card rounded-3xl px-6 py-14 text-center">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600">
            <CheckCircle2 size={28} />
          </div>
          <h3 className="text-lg font-extrabold text-slate-900">
            {filter === "todo" || filter === "overdue"
              ? "All caught up!"
              : "No tasks in this view"}
          </h3>
          <p className="mt-1.5 text-sm text-slate-500">
            Use the quick-add bar above to capture your next priority.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredTasks.map((plan) => (
            <PlanCard
              key={plan.id}
              plan={plan}
              todayKey={todayKey}
              timeFormat={settings.timeFormat}
              onToggle={toggleComplete}
              onEdit={openEdit}
              onDelete={handleDeleteTask}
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
