export const STORAGE_KEY = "planora-plans";
export const SETTINGS_STORAGE_KEY = "planora-settings";
export const NOTIFIED_REMINDERS_KEY = "planora-notified-reminders";

export const DEFAULT_SETTINGS = {
  displayName: "",
  timeFormat: "12h", // "12h" | "24h"
  weekStart: "sunday", // "sunday" | "monday"
  defaultCategory: "Personal",
  defaultStartTime: "09:00",
  defaultEndTime: "10:00",
  defaultReminderMinutes: "15",
};

export const CATEGORIES = [
  "Personal",
  "Work",
  "Learning",
  "Health",
  "Meeting",
  "Other",
];

export const PRIORITIES = ["low", "medium", "high"];

export const PRIORITY_META = {
  high: {
    label: "High",
    badge: "bg-rose-50 text-rose-700 border-rose-200",
    dot: "bg-rose-500",
    rank: 3,
  },
  medium: {
    label: "Medium",
    badge: "bg-amber-50 text-amber-700 border-amber-200",
    dot: "bg-amber-500",
    rank: 2,
  },
  low: {
    label: "Low",
    badge: "bg-slate-100 text-slate-600 border-slate-200",
    dot: "bg-slate-400",
    rank: 1,
  },
};

export const REMINDER_OPTIONS = [
  { value: "", label: "No reminder" },
  { value: "0", label: "At start time" },
  { value: "15", label: "15 min before" },
  { value: "30", label: "30 min before" },
  { value: "60", label: "1 hour before" },
  { value: "1440", label: "1 day before" },
];

export const CATEGORY_STYLES = {
  Personal: {
    badge: "bg-violet-50 text-[#6D28D9] border-violet-200",
    pill: "bg-violet-50 text-[#6D28D9] border-violet-200",
    dot: "bg-[#6D28D9]",
    bar: "bg-[#6D28D9]",
    accent: "border-l-[#6D28D9]",
  },
  Work: {
    badge: "bg-blue-50 text-blue-700 border-blue-200",
    pill: "bg-blue-50 text-blue-700 border-blue-200",
    dot: "bg-blue-600",
    bar: "bg-blue-600",
    accent: "border-l-blue-600",
  },
  Learning: {
    badge: "bg-amber-50 text-amber-700 border-amber-200",
    pill: "bg-amber-50 text-amber-700 border-amber-200",
    dot: "bg-amber-500",
    bar: "bg-amber-500",
    accent: "border-l-amber-500",
  },
  Health: {
    badge: "bg-emerald-50 text-emerald-700 border-emerald-200",
    pill: "bg-emerald-50 text-emerald-700 border-emerald-200",
    dot: "bg-emerald-600",
    bar: "bg-emerald-600",
    accent: "border-l-emerald-600",
  },
  Meeting: {
    badge: "bg-pink-50 text-pink-700 border-pink-200",
    pill: "bg-pink-50 text-pink-700 border-pink-200",
    dot: "bg-pink-600",
    bar: "bg-pink-600",
    accent: "border-l-pink-600",
  },
  Other: {
    badge: "bg-slate-100 text-slate-700 border-slate-200",
    pill: "bg-slate-100 text-slate-700 border-slate-200",
    dot: "bg-slate-500",
    bar: "bg-slate-500",
    accent: "border-l-slate-400",
  },
};

export const WEEKDAYS_SUNDAY = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
export const WEEKDAYS_MONDAY = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export function getWeekdays(weekStart = "sunday") {
  return weekStart === "monday" ? WEEKDAYS_MONDAY : WEEKDAYS_SUNDAY;
}

export function getCategoryStyle(category) {
  return CATEGORY_STYLES[category] || CATEGORY_STYLES.Other;
}

export function getPriorityMeta(priority) {
  return PRIORITY_META[priority] || PRIORITY_META.medium;
}

export function getReminderLabel(minutes) {
  if (minutes === undefined || minutes === null || minutes === "") return "";
  const match = REMINDER_OPTIONS.find(
    (option) => option.value === String(minutes)
  );
  return match ? match.label : `${minutes} min before`;
}

export function hasReminderConfigured(plan) {
  if (!plan) return false;
  const raw = plan.reminderMinutes;
  if (raw === undefined || raw === null || raw === "") return false;
  const minutes = Number(raw);
  return Number.isFinite(minutes) && minutes >= 0;
}

/**
 * Returns the exact local Date when a plan's reminder should trigger,
 * or null if the plan has no valid reminder or start date/time.
 */
export function getReminderTriggerTime(plan) {
  if (!hasReminderConfigured(plan) || !plan.date) return null;
  const start = getPlanDateTime(plan.date, plan.startTime || "00:00");
  if (!start || Number.isNaN(start.getTime())) return null;
  const minutesBefore = Number(plan.reminderMinutes);
  return new Date(start.getTime() - minutesBefore * 60 * 1000);
}

/**
 * Generates a deterministic key for deduplicating a specific reminder instance.
 * Rescheduling the date, start time, or reminder offset creates a new key.
 */
export function getReminderKey(plan) {
  if (!plan || !plan.id) return "";
  return `${plan.id}|${plan.date || ""}|${plan.startTime || "00:00"}|${
    plan.reminderMinutes ?? ""
  }`;
}

/**
 * Returns true when a plan's reminder is currently due and has not yet been notified.
 * Ignores completed plans, plans without reminders, future triggers, and long-expired plans.
 */
export function isReminderDue(plan, nowMs, notifiedSet) {
  if (!plan || !plan.id || plan.completed) return false;
  const trigger = getReminderTriggerTime(plan);
  if (!trigger) return false;

  const key = getReminderKey(plan);
  if (notifiedSet && notifiedSet.has(key)) return false;

  const triggerMs = trigger.getTime();
  if (nowMs < triggerMs) return false;

  const end = getPlanDateTime(
    plan.date,
    plan.endTime || plan.startTime || "23:59"
  );
  const endMs =
    end && !Number.isNaN(end.getTime()) ? end.getTime() : triggerMs + 60 * 60 * 1000;
  // Allow reminders to surface anytime from trigger until the plan ends (at least 1 hour grace).
  const cutoffMs = Math.max(triggerMs + 60 * 60 * 1000, endMs);

  return nowMs <= cutoffMs;
}

/**
 * Returns all currently due reminders sorted chronologically by trigger time.
 */
export function getDueReminders(plans, nowMs = Date.now(), notifiedSet = new Set()) {
  if (!Array.isArray(plans)) return [];
  return plans
    .filter((plan) => isReminderDue(plan, nowMs, notifiedSet))
    .sort((a, b) => {
      const timeA = getReminderTriggerTime(a)?.getTime() ?? 0;
      const timeB = getReminderTriggerTime(b)?.getTime() ?? 0;
      return timeA - timeB;
    });
}

/**
 * Formats a Date object into a timezone-safe local "YYYY-MM-DD" string.
 * Unlike Date.prototype.toISOString(), this never shifts the date to UTC.
 */
export function formatDateKey(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function getTodayKey() {
  return formatDateKey(new Date());
}

export function addDaysToKey(dateKey, days) {
  const date = parseDateKey(dateKey);
  date.setDate(date.getDate() + days);
  return formatDateKey(date);
}

/**
 * Parses a "YYYY-MM-DD" string as a local calendar Date at midnight.
 */
export function parseDateKey(dateKey) {
  const [year, month, day] = dateKey.split("-").map(Number);
  return new Date(year, month - 1, day);
}

/**
 * Parses a plan's date + startTime into a local Date instance.
 */
export function getPlanDateTime(dateKey, time = "00:00") {
  if (!dateKey) return null;
  const [year, month, day] = dateKey.split("-").map(Number);
  const [hours = 0, minutes = 0] = (time || "00:00").split(":").map(Number);
  return new Date(year, month - 1, day, hours, minutes, 0, 0);
}

/**
 * Formats a "HH:mm" 24-hour time string into 12-hour or 24-hour format.
 */
export function formatTime(time, timeFormat = "12h") {
  if (!time) return "";
  if (timeFormat === "24h") return time;
  const [hours, minutes] = time.split(":");
  const hour = Number(hours);
  const suffix = hour >= 12 ? "PM" : "AM";
  const displayHour = hour % 12 || 12;
  return `${String(displayHour).padStart(2, "0")}:${minutes} ${suffix}`;
}

export function formatDuration(startTime, endTime) {
  if (!startTime || !endTime) return "";
  const [sh, sm] = startTime.split(":").map(Number);
  const [eh, em] = endTime.split(":").map(Number);
  const totalMinutes = eh * 60 + em - (sh * 60 + sm);
  if (totalMinutes <= 0) return "";
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours === 0) return `${minutes}m`;
  if (minutes === 0) return `${hours}h`;
  return `${hours}h ${minutes}m`;
}

export function formatMonthYear(year, month) {
  return new Date(year, month, 1).toLocaleDateString("en-US", {
    month: "long",
    year: "numeric",
  });
}

export function formatFullDate(dateKey) {
  if (!dateKey) return "";
  return parseDateKey(dateKey).toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
  });
}

export function formatShortDate(dateKey) {
  if (!dateKey) return "";
  return parseDateKey(dateKey).toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
}

export function formatRelativeDate(dateKey, todayKey) {
  if (!dateKey || !todayKey) return formatShortDate(dateKey);
  if (dateKey === todayKey) return "Today";
  if (dateKey === addDaysToKey(todayKey, 1)) return "Tomorrow";
  if (dateKey === addDaysToKey(todayKey, -1)) return "Yesterday";
  return formatShortDate(dateKey);
}

export function isPlanOverdue(plan, todayKey) {
  if (!plan || plan.completed || !plan.date || !todayKey) return false;
  return plan.date < todayKey;
}

export function sortPlansByDateTime(a, b) {
  const keyA = `${a.date || ""}T${a.startTime || "00:00"}`;
  const keyB = `${b.date || ""}T${b.startTime || "00:00"}`;
  return keyA.localeCompare(keyB);
}

/**
 * Single source of truth for Reminders page grouping so counts stay
 * identical across the Reminders page, sidebar, drawer, header bell, and mobile nav.
 */
export function getReminderGroups(plans, todayKey) {
  const overdue = [];
  const today = [];
  const upcoming = [];

  if (!Array.isArray(plans)) {
    return { overdue, today, upcoming, total: 0 };
  }

  for (const plan of plans) {
    if (!plan || plan.completed || !plan.date) continue;

    if (isPlanOverdue(plan, todayKey)) {
      overdue.push(plan);
    } else if (todayKey && plan.date === todayKey) {
      today.push(plan);
    } else if (
      todayKey &&
      plan.date > todayKey &&
      (hasReminderConfigured(plan) || plan.priority === "high")
    ) {
      upcoming.push(plan);
    }
  }

  overdue.sort(sortPlansByDateTime);
  today.sort(sortPlansByDateTime);
  upcoming.sort(sortPlansByDateTime);

  return {
    overdue,
    today,
    upcoming,
    total: overdue.length + today.length + upcoming.length,
  };
}

/**
 * Shared workspace metrics derived from plans with no duplicate counting.
 */
export function getPlanCounts(plans, todayKey) {
  const list = Array.isArray(plans) ? plans : [];
  const total = list.length;
  const completed = list.filter((plan) => plan.completed).length;
  const pending = total - completed;
  const todayPending = list.filter(
    (plan) => !plan.completed && todayKey && plan.date === todayKey
  ).length;
  const reminders = getReminderGroups(list, todayKey);
  const progress = total === 0 ? 0 : Math.round((completed / total) * 100);

  return {
    total,
    completed,
    pending,
    todayPending,
    overdue: reminders.overdue.length,
    remindersActive: reminders.total,
    progress,
  };
}

export function createPlanId() {
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

/**
 * Generates a fixed 42-cell (6 weeks × 7 days) monthly calendar grid.
 * Supports starting weeks on "sunday" or "monday".
 */
export function getCalendarDays(year, month, weekStart = "sunday") {
  const rawFirstWeekday = new Date(year, month, 1).getDay(); // 0 = Sun
  const firstWeekday =
    weekStart === "monday" ? (rawFirstWeekday + 6) % 7 : rawFirstWeekday;
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const daysInPrevMonth = new Date(year, month, 0).getDate();

  const cells = [];

  for (let i = firstWeekday - 1; i >= 0; i -= 1) {
    const date = new Date(year, month - 1, daysInPrevMonth - i);
    cells.push({
      key: formatDateKey(date),
      day: date.getDate(),
      month: date.getMonth(),
      year: date.getFullYear(),
      isCurrentMonth: false,
    });
  }

  for (let day = 1; day <= daysInMonth; day += 1) {
    const date = new Date(year, month, day);
    cells.push({
      key: formatDateKey(date),
      day,
      month: date.getMonth(),
      year: date.getFullYear(),
      isCurrentMonth: true,
    });
  }

  let nextDay = 1;
  while (cells.length < 42) {
    const date = new Date(year, month + 1, nextDay);
    cells.push({
      key: formatDateKey(date),
      day: date.getDate(),
      month: date.getMonth(),
      year: date.getFullYear(),
      isCurrentMonth: false,
    });
    nextDay += 1;
  }

  return cells;
}

export function shiftMonth(year, month, delta) {
  const date = new Date(year, month + delta, 1);
  return { year: date.getFullYear(), month: date.getMonth() };
}

export function getSamplePlans(todayKey) {
  const tomorrow = addDaysToKey(todayKey, 1);
  const inTwoDays = addDaysToKey(todayKey, 2);
  const inFourDays = addDaysToKey(todayKey, 4);

  return [
    {
      id: createPlanId(),
      title: "Morning planning & priorities review",
      description: "Map out the top 3 outcomes for today and clear inbox notes.",
      date: todayKey,
      startTime: "08:30",
      endTime: "09:15",
      category: "Personal",
      priority: "high",
      reminderMinutes: "15",
      completed: true,
    },
    {
      id: `${Date.now() + 1}-${Math.random().toString(36).slice(2)}`,
      title: "Project milestone check-in",
      description: "Walk through deliverables, blockers, and final timeline.",
      date: todayKey,
      startTime: "11:00",
      endTime: "12:00",
      category: "Meeting",
      priority: "high",
      reminderMinutes: "30",
      completed: false,
    },
    {
      id: `${Date.now() + 2}-${Math.random().toString(36).slice(2)}`,
      title: "Deep work session",
      description: "Focus uninterrupted on the most important deliverable.",
      date: todayKey,
      startTime: "14:00",
      endTime: "16:00",
      category: "Work",
      priority: "high",
      reminderMinutes: "15",
      completed: false,
    },
    {
      id: `${Date.now() + 3}-${Math.random().toString(36).slice(2)}`,
      title: "Evening walk & stretch",
      description: "30 minutes outdoors to reset energy.",
      date: tomorrow,
      startTime: "18:00",
      endTime: "18:45",
      category: "Health",
      priority: "medium",
      reminderMinutes: "15",
      completed: false,
    },
    {
      id: `${Date.now() + 4}-${Math.random().toString(36).slice(2)}`,
      title: "Study notes & weekly recap",
      description: "Review key takeaways and capture ideas for next week.",
      date: inTwoDays,
      startTime: "19:30",
      endTime: "20:30",
      category: "Learning",
      priority: "medium",
      reminderMinutes: "60",
      completed: false,
    },
    {
      id: `${Date.now() + 5}-${Math.random().toString(36).slice(2)}`,
      title: "Prepare presentation deck",
      description: "Polish summary slides, metrics, and talking points.",
      date: inFourDays,
      startTime: "10:00",
      endTime: "11:30",
      category: "Work",
      priority: "high",
      reminderMinutes: "1440",
      completed: false,
    },
  ];
}
