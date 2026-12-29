"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { BellRing, CalendarDays, Check, Clock, X } from "lucide-react";
import {
  NOTIFIED_REMINDERS_KEY,
  formatRelativeDate,
  formatTime,
  getCategoryStyle,
  getDueReminders,
  getReminderKey,
  getReminderLabel,
} from "@/lib/plans";
import {
  useIsClient,
  usePlans,
  useSettings,
  useTodayKey,
  writePlans,
} from "@/lib/usePlans";

const CHECK_INTERVAL_MS = 20_000;
const TOAST_AUTO_DISMISS_MS = 15_000;
const MAX_STORED_KEYS = 200;

function readNotifiedKeys(fallbackSet) {
  try {
    const raw = window.localStorage.getItem(NOTIFIED_REMINDERS_KEY);
    if (!raw) return new Set(fallbackSet);
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return new Set(fallbackSet);
    const merged = new Set(parsed.filter((item) => typeof item === "string"));
    for (const key of fallbackSet) {
      merged.add(key);
    }
    return merged;
  } catch (error) {
    console.error("Could not read notified reminders:", error);
    return new Set(fallbackSet);
  }
}

function persistNotifiedKeys(keySet) {
  try {
    const trimmed = [...keySet].slice(-MAX_STORED_KEYS);
    window.localStorage.setItem(
      NOTIFIED_REMINDERS_KEY,
      JSON.stringify(trimmed)
    );
  } catch (error) {
    console.error("Could not save notified reminders:", error);
  }
}

function fireBrowserNotification(plan, timeFormat, todayKey, tag) {
  if (
    typeof window === "undefined" ||
    !("Notification" in window) ||
    window.Notification.permission !== "granted"
  ) {
    return;
  }

  const whenText = `${formatRelativeDate(plan.date, todayKey)} · ${formatTime(
    plan.startTime,
    timeFormat
  )} – ${formatTime(plan.endTime, timeFormat)}`;
  const leadLabel = getReminderLabel(plan.reminderMinutes);
  const body = leadLabel ? `${whenText} (${leadLabel})` : whenText;

  try {
    const notification = new window.Notification(`Planora: ${plan.title}`, {
      body,
      tag,
      icon: "/icon.svg",
      requireInteraction: false,
    });

    notification.onclick = () => {
      try {
        window.focus();
      } catch {
        // Ignore focus restrictions
      }
      notification.close();
    };
  } catch (error) {
    // Some mobile browsers disallow direct `new Notification()` calls; in-app toast still alerts the user.
    console.warn("Browser notification could not be shown:", error);
  }
}

export default function ReminderWatcher() {
  const plans = usePlans();
  const settings = useSettings();
  const isClient = useIsClient();
  const todayKey = useTodayKey();

  const [toasts, setToasts] = useState([]);

  const plansRef = useRef(plans);
  const settingsRef = useRef(settings);
  const todayKeyRef = useRef(todayKey);
  const notifiedMemoryRef = useRef(new Set());
  const dismissTimersRef = useRef(new Map());

  useEffect(() => {
    plansRef.current = plans;
  }, [plans]);

  useEffect(() => {
    settingsRef.current = settings;
  }, [settings]);

  useEffect(() => {
    todayKeyRef.current = todayKey;
  }, [todayKey]);

  const dismissToast = useCallback((toastKey) => {
    const timerId = dismissTimersRef.current.get(toastKey);
    if (timerId) {
      window.clearTimeout(timerId);
      dismissTimersRef.current.delete(toastKey);
    }
    setToasts((current) => current.filter((item) => item.key !== toastKey));
  }, []);

  const scheduleAutoDismiss = useCallback(
    (toastKey) => {
      const existing = dismissTimersRef.current.get(toastKey);
      if (existing) {
        window.clearTimeout(existing);
      }
      const timerId = window.setTimeout(() => {
        dismissTimersRef.current.delete(toastKey);
        setToasts((current) =>
          current.filter((item) => item.key !== toastKey)
        );
      }, TOAST_AUTO_DISMISS_MS);
      dismissTimersRef.current.set(toastKey, timerId);
    },
    []
  );

  const checkDueReminders = useCallback(() => {
    const currentPlans = plansRef.current;
    if (!Array.isArray(currentPlans) || currentPlans.length === 0) return;

    const notified = readNotifiedKeys(notifiedMemoryRef.current);
    const duePlans = getDueReminders(currentPlans, Date.now(), notified);
    if (duePlans.length === 0) return;

    const newToasts = [];

    for (const plan of duePlans) {
      const key = getReminderKey(plan);
      if (!key || notified.has(key)) continue;

      notified.add(key);
      notifiedMemoryRef.current.add(key);

      fireBrowserNotification(
        plan,
        settingsRef.current.timeFormat,
        todayKeyRef.current,
        key
      );

      newToasts.push({
        key,
        planId: plan.id,
        title: plan.title,
        date: plan.date,
        startTime: plan.startTime,
        endTime: plan.endTime,
        category: plan.category || "Other",
        reminderMinutes: plan.reminderMinutes,
      });
    }

    if (newToasts.length === 0) return;

    persistNotifiedKeys(notified);

    setToasts((current) => {
      const existingKeys = new Set(current.map((item) => item.key));
      const uniqueAdditions = newToasts.filter(
        (item) => !existingKeys.has(item.key)
      );
      if (uniqueAdditions.length === 0) return current;
      return [...current, ...uniqueAdditions].slice(-4);
    });

    for (const toast of newToasts) {
      scheduleAutoDismiss(toast.key);
    }
  }, [scheduleAutoDismiss]);

  // Single interval + visibility listener + clean teardown
  useEffect(() => {
    if (!isClient) return undefined;

    const initialTimer = window.setTimeout(checkDueReminders, 0);
    const intervalId = window.setInterval(checkDueReminders, CHECK_INTERVAL_MS);

    function handleVisibilityChange() {
      if (document.visibilityState === "visible") {
        checkDueReminders();
      }
    }

    document.addEventListener("visibilitychange", handleVisibilityChange);

    const dismissTimers = dismissTimersRef.current;

    return () => {
      window.clearTimeout(initialTimer);
      window.clearInterval(intervalId);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      for (const timerId of dismissTimers.values()) {
        window.clearTimeout(timerId);
      }
      dismissTimers.clear();
    };
  }, [isClient, checkDueReminders]);

  // Trigger a lightweight check when plans change (e.g. a user adds a reminder due right now)
  useEffect(() => {
    if (!isClient) return undefined;
    const timer = window.setTimeout(checkDueReminders, 0);
    return () => window.clearTimeout(timer);
  }, [isClient, plans, checkDueReminders]);

  // Hide toasts immediately if the corresponding plan was completed or deleted
  const plansById = useMemo(
    () => new Map(plans.map((plan) => [plan.id, plan])),
    [plans]
  );

  const visibleToasts = useMemo(
    () =>
      toasts.filter((toast) => {
        const livePlan = plansById.get(toast.planId);
        return Boolean(livePlan && !livePlan.completed);
      }),
    [toasts, plansById]
  );

  function handleMarkDone(toast) {
    const nextPlans = plans.map((plan) =>
      plan.id === toast.planId ? { ...plan, completed: true } : plan
    );
    writePlans(nextPlans);
    dismissToast(toast.key);
  }

  if (!isClient || visibleToasts.length === 0) {
    return null;
  }

  return (
    <div
      aria-live="polite"
      aria-label="Plan reminders"
      className="pointer-events-none fixed inset-x-4 bottom-20 z-50 flex flex-col gap-3 sm:inset-x-auto sm:bottom-5 sm:right-5 sm:w-[360px]"
    >
      {visibleToasts.map((toast) => {
        const categoryStyle = getCategoryStyle(toast.category);
        const leadLabel = getReminderLabel(toast.reminderMinutes);

        return (
          <div
            key={toast.key}
            role="status"
            className="pointer-events-auto overflow-hidden rounded-2xl border border-violet-200 bg-white shadow-[0_16px_40px_-14px_rgba(109,40,217,0.35)]"
          >
            <div className="h-1 w-full bg-gradient-to-r from-[#7C3AED] to-[#5B21B6]" />

            <div className="p-4">
              <div className="flex items-start gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-violet-50 text-[#6D28D9]">
                  <BellRing size={18} />
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-[#6D28D9]">
                      Reminder due
                    </span>
                    <button
                      type="button"
                      onClick={() => dismissToast(toast.key)}
                      aria-label="Dismiss reminder"
                      className="rounded-lg p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
                    >
                      <X size={14} />
                    </button>
                  </div>

                  <p className="mt-0.5 truncate text-sm font-bold text-slate-900">
                    {toast.title}
                  </p>

                  <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] font-medium text-slate-500">
                    <span
                      className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${categoryStyle.badge}`}
                    >
                      {toast.category}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <CalendarDays size={11} className="text-[#6D28D9]" />
                      {formatRelativeDate(toast.date, todayKey)}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Clock size={11} className="text-[#6D28D9]" />
                      {formatTime(toast.startTime, settings.timeFormat)}
                    </span>
                    {leadLabel && (
                      <span className="text-slate-400">({leadLabel})</span>
                    )}
                  </div>

                  <div className="mt-3 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleMarkDone(toast)}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#6D28D9] px-2.5 py-1.5 text-xs font-bold text-white transition hover:bg-[#5B21B6]"
                    >
                      <Check size={12} strokeWidth={3} />
                      Mark done
                    </button>

                    <Link
                      href={`/calendar?date=${toast.date}`}
                      onClick={() => dismissToast(toast.key)}
                      className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-600 transition hover:border-violet-200 hover:bg-violet-50 hover:text-[#6D28D9]"
                    >
                      View
                    </Link>
                  </div>
                </div>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
