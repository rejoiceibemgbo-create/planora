"use client";

import { useEffect, useState } from "react";
import { Bell, Calendar, Clock, Flag, X } from "lucide-react";
import {
  CATEGORIES,
  PRIORITIES,
  REMINDER_OPTIONS,
  createPlanId,
  formatDuration,
  getCategoryStyle,
  getPriorityMeta,
  getTodayKey,
} from "@/lib/plans";
import { usePlans, useSettings, writePlans } from "@/lib/usePlans";

export default function PlanModal({
  isOpen,
  onClose,
  editingPlan = null,
  initialDate = "",
  onSaved,
}) {
  const plans = usePlans();
  const settings = useSettings();

  const [formError, setFormError] = useState("");
  const [form, setForm] = useState(() =>
    buildInitialForm(editingPlan, initialDate, settings)
  );

  // Sync form fields whenever modal opens or target plan changes
  useEffect(() => {
    if (!isOpen) return;

    function handleKeyDown(event) {
      if (event.key === "Escape") {
        onClose();
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const duration = formatDuration(form.startTime, form.endTime);

  function handleSubmit(event) {
    event.preventDefault();
    setFormError("");

    const trimmedTitle = form.title.trim();
    if (!trimmedTitle) {
      setFormError("Please enter a title for this plan.");
      return;
    }

    if (!form.date || !form.startTime || !form.endTime) {
      setFormError("Please select a date, start time, and end time.");
      return;
    }

    if (form.endTime <= form.startTime) {
      setFormError("End time must be later than start time.");
      return;
    }

    if (editingPlan) {
      const updated = {
        ...editingPlan,
        title: trimmedTitle,
        description: form.description.trim(),
        category: form.category,
        priority: form.priority,
        date: form.date,
        startTime: form.startTime,
        endTime: form.endTime,
        reminderMinutes: form.reminderMinutes,
      };
      writePlans(
        plans.map((plan) => (plan.id === editingPlan.id ? updated : plan))
      );
      if (onSaved) onSaved(updated);
    } else {
      const created = {
        id: createPlanId(),
        title: trimmedTitle,
        description: form.description.trim(),
        category: form.category,
        priority: form.priority,
        date: form.date,
        startTime: form.startTime,
        endTime: form.endTime,
        reminderMinutes: form.reminderMinutes,
        completed: false,
      };
      writePlans([...plans, created]);
      if (onSaved) onSaved(created);
    }

    onClose();
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-950/45 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="plan-modal-heading"
      onClick={onClose}
    >
      <div
        className="my-auto w-full max-w-xl overflow-hidden rounded-3xl border border-slate-200/80 bg-white shadow-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        {/* Top bar */}
        <div className="flex items-start justify-between border-b border-slate-100 bg-gradient-to-r from-[#F5F3FF] via-white to-white px-6 py-5 sm:px-7">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-widest text-[#6D28D9]">
              {editingPlan ? "Update Plan" : "New Plan"}
            </p>
            <h2
              id="plan-modal-heading"
              className="mt-1 text-xl font-extrabold tracking-tight text-slate-900"
            >
              {editingPlan ? "Edit scheduled plan" : "Schedule something important"}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="rounded-xl p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
          >
            <X size={20} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5 px-6 py-5 sm:px-7 sm:py-6">
          {/* Title */}
          <div>
            <label
              htmlFor="plan-title"
              className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-slate-500"
            >
              Title *
            </label>
            <input
              id="plan-title"
              type="text"
              value={form.title}
              onChange={(event) =>
                setForm((prev) => ({ ...prev, title: event.target.value }))
              }
              placeholder="e.g. Final presentation rehearsal"
              className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-4 py-3 text-sm font-medium text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-[#6D28D9] focus:bg-white focus:ring-4 focus:ring-violet-100"
              autoFocus
              required
            />
          </div>

          {/* Description */}
          <div>
            <label
              htmlFor="plan-description"
              className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-slate-500"
            >
              Notes / Description
            </label>
            <textarea
              id="plan-description"
              rows={2}
              value={form.description}
              onChange={(event) =>
                setForm((prev) => ({ ...prev, description: event.target.value }))
              }
              placeholder="Add key details, agenda items, or links..."
              className="w-full resize-none rounded-xl border border-slate-200 bg-slate-50/50 px-4 py-2.5 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-[#6D28D9] focus:bg-white focus:ring-4 focus:ring-violet-100"
            />
          </div>

          {/* Category pills */}
          <div>
            <span className="mb-2 block text-xs font-bold uppercase tracking-wider text-slate-500">
              Category
            </span>
            <div className="flex flex-wrap gap-2">
              {CATEGORIES.map((category) => {
                const style = getCategoryStyle(category);
                const selected = form.category === category;
                return (
                  <button
                    key={category}
                    type="button"
                    onClick={() =>
                      setForm((prev) => ({ ...prev, category }))
                    }
                    className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                      selected
                        ? "border-[#6D28D9] bg-[#6D28D9] text-white shadow-sm shadow-violet-200"
                        : `${style.badge} hover:border-violet-300`
                    }`}
                  >
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        selected ? "bg-white" : style.dot
                      }`}
                    />
                    {category}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Date + Priority */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="plan-date"
                className="mb-1.5 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500"
              >
                <Calendar size={13} className="text-[#6D28D9]" />
                Date *
              </label>
              <input
                id="plan-date"
                type="date"
                value={form.date}
                onChange={(event) =>
                  setForm((prev) => ({ ...prev, date: event.target.value }))
                }
                className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 text-sm font-medium text-slate-900 outline-none transition focus:border-[#6D28D9] focus:bg-white focus:ring-4 focus:ring-violet-100"
                required
              />
            </div>

            <div>
              <span className="mb-1.5 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500">
                <Flag size={13} className="text-[#6D28D9]" />
                Priority
              </span>
              <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-slate-100/80 p-1">
                {PRIORITIES.map((level) => {
                  const meta = getPriorityMeta(level);
                  const active = form.priority === level;
                  return (
                    <button
                      key={level}
                      type="button"
                      onClick={() =>
                        setForm((prev) => ({ ...prev, priority: level }))
                      }
                      className={`rounded-lg py-2 text-xs font-bold transition ${
                        active
                          ? "bg-white text-slate-900 shadow-sm ring-1 ring-slate-200/80"
                          : "text-slate-500 hover:text-slate-800"
                      }`}
                    >
                      {meta.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Time Range */}
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="plan-start"
                className="mb-1.5 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500"
              >
                <Clock size={13} className="text-[#6D28D9]" />
                Start time *
              </label>
              <input
                id="plan-start"
                type="time"
                value={form.startTime}
                onChange={(event) =>
                  setForm((prev) => ({ ...prev, startTime: event.target.value }))
                }
                className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3 py-2.5 text-sm font-medium text-slate-900 outline-none transition focus:border-[#6D28D9] focus:bg-white focus:ring-4 focus:ring-violet-100"
                required
              />
            </div>

            <div>
              <label
                htmlFor="plan-end"
                className="mb-1.5 flex items-center justify-between text-xs font-bold uppercase tracking-wider text-slate-500"
              >
                <span>End time *</span>
                {duration && (
                  <span className="rounded-md bg-violet-50 px-1.5 py-0.5 text-[10px] font-bold normal-case text-[#6D28D9]">
                    {duration}
                  </span>
                )}
              </label>
              <input
                id="plan-end"
                type="time"
                value={form.endTime}
                onChange={(event) =>
                  setForm((prev) => ({ ...prev, endTime: event.target.value }))
                }
                className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3 py-2.5 text-sm font-medium text-slate-900 outline-none transition focus:border-[#6D28D9] focus:bg-white focus:ring-4 focus:ring-violet-100"
                required
              />
            </div>
          </div>

          {/* Reminder */}
          <div>
            <label
              htmlFor="plan-reminder"
              className="mb-1.5 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500"
            >
              <Bell size={13} className="text-[#6D28D9]" />
              Reminder
            </label>
            <select
              id="plan-reminder"
              value={form.reminderMinutes}
              onChange={(event) =>
                setForm((prev) => ({
                  ...prev,
                  reminderMinutes: event.target.value,
                }))
              }
              className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 text-sm font-medium text-slate-900 outline-none transition focus:border-[#6D28D9] focus:bg-white focus:ring-4 focus:ring-violet-100"
            >
              {REMINDER_OPTIONS.map((option) => (
                <option key={option.label} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>

          {formError && (
            <p className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm font-medium text-rose-700">
              {formError}
            </p>
          )}

          {/* Actions */}
          <div className="flex flex-col-reverse gap-2.5 border-t border-slate-100 pt-4 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-200 px-5 py-2.5 text-sm font-semibold text-slate-600 transition hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-xl bg-[#6D28D9] px-6 py-2.5 text-sm font-bold text-white shadow-md shadow-violet-200 transition hover:bg-[#5B21B6]"
            >
              {editingPlan ? "Save changes" : "Save plan"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function buildInitialForm(editingPlan, initialDate, settings) {
  const defaultCategory = settings?.defaultCategory || "Personal";
  const defaultStartTime = settings?.defaultStartTime || "09:00";
  const defaultEndTime =
    settings?.defaultEndTime && settings.defaultEndTime > defaultStartTime
      ? settings.defaultEndTime
      : "10:00";
  const defaultReminderMinutes =
    settings?.defaultReminderMinutes !== undefined &&
    settings?.defaultReminderMinutes !== null
      ? String(settings.defaultReminderMinutes)
      : "15";

  if (editingPlan) {
    return {
      title: editingPlan.title || "",
      description: editingPlan.description || "",
      category: editingPlan.category || defaultCategory,
      priority: editingPlan.priority || "medium",
      date: editingPlan.date || initialDate || getTodayKey(),
      startTime: editingPlan.startTime || defaultStartTime,
      endTime: editingPlan.endTime || defaultEndTime,
      reminderMinutes:
        editingPlan.reminderMinutes !== undefined &&
        editingPlan.reminderMinutes !== null
          ? String(editingPlan.reminderMinutes)
          : "",
    };
  }

  return {
    title: "",
    description: "",
    category: defaultCategory,
    priority: "medium",
    date: initialDate || getTodayKey(),
    startTime: defaultStartTime,
    endTime: defaultEndTime,
    reminderMinutes: defaultReminderMinutes,
  };
}
