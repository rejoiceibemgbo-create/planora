"use client";

import Link from "next/link";
import {
  Bell,
  CalendarDays,
  Check,
  Clock,
  Pencil,
  Trash2,
} from "lucide-react";
import {
  formatDuration,
  formatRelativeDate,
  formatTime,
  getCategoryStyle,
  getPriorityMeta,
  getReminderLabel,
  isPlanOverdue,
} from "@/lib/plans";

export default function PlanCard({
  plan,
  todayKey = "",
  timeFormat = "12h",
  showDate = true,
  compact = false,
  onToggle,
  onEdit,
  onDelete,
  extraActions = null,
}) {
  const categoryStyle = getCategoryStyle(plan.category);
  const priorityMeta = getPriorityMeta(plan.priority);
  const overdue = isPlanOverdue(plan, todayKey);
  const duration = formatDuration(plan.startTime, plan.endTime);
  const reminderLabel = getReminderLabel(plan.reminderMinutes);

  return (
    <article
      className={`group relative rounded-2xl border border-l-4 border-slate-200/80 bg-white transition ${
        categoryStyle.accent
      } ${
        plan.completed
          ? "opacity-70"
          : "shadow-[0_1px_2px_rgba(15,23,42,0.03)] hover:border-violet-200 hover:shadow-[0_10px_24px_-16px_rgba(109,40,217,0.3)]"
      } ${compact ? "p-3.5" : "p-4 sm:p-5"}`}
    >
      <div className="flex items-start gap-3 sm:gap-3.5">
        {/* Completion Toggle */}
        <button
          type="button"
          onClick={() => onToggle?.(plan.id)}
          aria-label={
            plan.completed
              ? `Mark "${plan.title}" as pending`
              : `Mark "${plan.title}" as completed`
          }
          className={`mt-0.5 flex h-5.5 w-5.5 shrink-0 items-center justify-center rounded-full border-2 transition ${
            plan.completed
              ? "border-emerald-500 bg-emerald-500 text-white"
              : "border-slate-300 bg-white text-transparent hover:border-[#6D28D9] hover:text-violet-200"
          }`}
        >
          <Check size={13} strokeWidth={3} />
        </button>

        {/* Body */}
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span
              className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold ${categoryStyle.badge}`}
            >
              {plan.category || "Other"}
            </span>

            {plan.priority === "high" && !plan.completed && (
              <span
                className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-semibold ${priorityMeta.badge}`}
              >
                <span className={`h-1.5 w-1.5 rounded-full ${priorityMeta.dot}`} />
                High
              </span>
            )}

            {overdue && (
              <span className="rounded-md border border-rose-200 bg-rose-50 px-2 py-0.5 text-[11px] font-bold text-rose-700">
                Overdue
              </span>
            )}

            {plan.completed && (
              <span className="rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
                Completed
              </span>
            )}
          </div>

          <h3
            className={`mt-2 font-bold leading-snug break-words ${
              compact ? "text-sm" : "text-[15px]"
            } ${
              plan.completed ? "text-slate-400 line-through" : "text-slate-900"
            }`}
          >
            {plan.title}
          </h3>

          {plan.description && (
            <p
              className={`mt-1 text-slate-500 break-words ${
                compact ? "line-clamp-2 text-xs leading-5" : "text-sm leading-relaxed"
              }`}
            >
              {plan.description}
            </p>
          )}

          {/* Meta row */}
          <div className="mt-3 flex flex-wrap items-center gap-x-3.5 gap-y-1.5 text-xs font-medium text-slate-500">
            {showDate && plan.date && (
              <Link
                href={`/calendar?date=${plan.date}`}
                className="inline-flex items-center gap-1.5 transition hover:text-[#6D28D9]"
              >
                <CalendarDays size={13} className="text-[#6D28D9]" />
                {formatRelativeDate(plan.date, todayKey)}
              </Link>
            )}

            <span className="inline-flex items-center gap-1.5">
              <Clock size={13} className="text-[#6D28D9]" />
              {formatTime(plan.startTime, timeFormat)} –{" "}
              {formatTime(plan.endTime, timeFormat)}
              {duration && (
                <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
                  {duration}
                </span>
              )}
            </span>

            {reminderLabel && !plan.completed && (
              <span className="inline-flex items-center gap-1 text-[#6D28D9]">
                <Bell size={12} />
                {reminderLabel}
              </span>
            )}
          </div>

          {extraActions && <div className="mt-3">{extraActions}</div>}
        </div>

        {/* Actions */}
        {(onEdit || onDelete) && (
          <div className="flex shrink-0 items-center gap-1">
            {onEdit && (
              <button
                type="button"
                onClick={() => onEdit(plan)}
                aria-label={`Edit "${plan.title}"`}
                title="Edit plan"
                className="rounded-lg p-1.5 text-slate-400 transition hover:bg-violet-50 hover:text-[#6D28D9]"
              >
                <Pencil size={15} />
              </button>
            )}

            {onDelete && (
              <button
                type="button"
                onClick={() => onDelete(plan.id)}
                aria-label={`Delete "${plan.title}"`}
                title="Delete plan"
                className="rounded-lg p-1.5 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600"
              >
                <Trash2 size={15} />
              </button>
            )}
          </div>
        )}
      </div>
    </article>
  );
}
