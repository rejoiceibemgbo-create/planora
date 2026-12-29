"use client";

import { useMemo, useState } from "react";
import {
  AlertCircle,
  Bell,
  BellRing,
  CalendarClock,
  CheckCircle2,
  Clock,
} from "lucide-react";
import AppShell from "@/components/AppShell";
import PlanCard from "@/components/PlanCard";
import PlanModal from "@/components/PlanModal";
import { addDaysToKey, getReminderGroups } from "@/lib/plans";
import {
  useIsClient,
  usePlanActions,
  usePlans,
  useSettings,
  useTodayKey,
} from "@/lib/usePlans";

export default function RemindersPage() {
  const plans = usePlans();
  const settings = useSettings();
  const isClient = useIsClient();
  const todayKey = useTodayKey();
  const { toggleComplete, deletePlan, reschedulePlan } = usePlanActions();

  const [modalOpen, setModalOpen] = useState(false);
  const [editingPlan, setEditingPlan] = useState(null);
  const [notificationState, setNotificationState] = useState(() => {
    if (typeof window === "undefined" || !("Notification" in window)) {
      return "unknown";
    }
    return window.Notification.permission;
  });
  const [feedback, setFeedback] = useState("");

  const groups = useMemo(
    () => getReminderGroups(plans, todayKey),
    [plans, todayKey]
  );

  const effectivePermission =
    isClient && typeof window !== "undefined" && "Notification" in window
      ? notificationState === "unknown"
        ? window.Notification.permission
        : notificationState
      : "unsupported";

  async function handleEnableNotifications() {
    if (typeof window === "undefined" || !("Notification" in window)) {
      setFeedback("Browser notifications are not supported on this device.");
      return;
    }

    try {
      const result = await window.Notification.requestPermission();
      setNotificationState(result);
      if (result === "granted") {
        setFeedback("Browser alerts enabled for this device.");
      } else if (result === "denied") {
        setFeedback(
          "Notifications are blocked by your browser. You can enable them in site settings anytime."
        );
      }
    } catch (error) {
      console.error("Notification permission error:", error);
    }
  }

  function handleSendTestAlert() {
    if (
      typeof window === "undefined" ||
      !("Notification" in window) ||
      window.Notification.permission !== "granted"
    ) {
      setFeedback("Enable browser notifications first to test system pop-ups.");
      return;
    }

    try {
      new window.Notification("Planora: Test reminder", {
        body: "Alerts are working while Planora is open in your browser.",
        tag: "planora-test-notification",
        icon: "/icon.svg",
      });
      setFeedback("Test browser notification sent.");
    } catch (error) {
      console.warn("Could not display test notification:", error);
      setFeedback(
        "Your browser blocked the pop-up test, but in-app reminder banners will still appear."
      );
    }
  }

  function handleDeleteReminder(id) {
    deletePlan(id, "Delete this plan and its reminder?");
  }

  function handleReschedule(plan, targetDate) {
    reschedulePlan(plan.id, targetDate);
    setFeedback(
      `Moved "${plan.title}" to ${targetDate === todayKey ? "today" : targetDate}.`
    );
  }

  function openEdit(plan) {
    setEditingPlan(plan);
    setModalOpen(true);
  }

  const totalActive = groups.total;

  return (
    <AppShell
      title="Reminders"
      subtitle="Stay ahead of overdue items, today's deadlines, and upcoming alerts"
      onNewPlan={() => {
        setEditingPlan(null);
        setModalOpen(true);
      }}
    >
      {/* Browser Notifications Banner */}
      <section className="planora-card mb-6 flex flex-col justify-between gap-4 rounded-3xl p-5 sm:flex-row sm:items-center sm:p-6">
        <div className="flex items-start gap-4">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-violet-50 text-[#6D28D9]">
            <BellRing size={22} />
          </div>
          <div>
            <h2 className="text-base font-extrabold text-slate-900">
              Reminder center
            </h2>
            <p className="mt-1 text-xs leading-5 text-slate-500 sm:text-sm">
              {!isClient
                ? "Checking notification preferences..."
                : effectivePermission === "granted"
                ? "Browser pop-ups and in-app alerts are active while Planora is open in your browser."
                : effectivePermission === "denied"
                ? "Browser pop-ups are blocked in your browser settings. You will still receive in-app reminder banners while Planora is open."
                : effectivePermission === "unsupported"
                ? "Browser pop-ups are unavailable on this device. In-app reminder banners still work while Planora is open."
                : "Enable browser notifications for pop-up alerts in addition to in-app banners while Planora is open."}
            </p>
            <p className="mt-1.5 text-[11px] text-slate-400">
              Note: Browser alerts only fire while Planora is open in a browser tab. Notifications when the browser is completely closed require a backend server and Web Push.
            </p>
            {feedback && (
              <p className="mt-2 text-xs font-semibold text-[#6D28D9]">
                {feedback}
              </p>
            )}
          </div>
        </div>

        {isClient && effectivePermission === "default" && (
          <button
            type="button"
            onClick={handleEnableNotifications}
            className="inline-flex w-fit shrink-0 items-center gap-2 rounded-xl bg-[#6D28D9] px-4 py-2.5 text-sm font-bold text-white shadow-sm shadow-violet-200 transition hover:bg-[#5B21B6]"
          >
            <Bell size={16} />
            Enable alerts
          </button>
        )}

        {isClient && effectivePermission === "granted" && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-emerald-50 px-3.5 py-1.5 text-xs font-bold text-emerald-700">
              <CheckCircle2 size={14} />
              Alerts active
            </span>
            <button
              type="button"
              onClick={handleSendTestAlert}
              className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:border-violet-200 hover:bg-violet-50 hover:text-[#6D28D9]"
            >
              Send test alert
            </button>
          </div>
        )}
      </section>

      {/* Summary Chips */}
      <section className="mb-6 grid grid-cols-1 gap-3 sm:grid-cols-3 sm:gap-4">
        <SummaryChip
          label="Overdue"
          value={isClient ? groups.overdue.length : "—"}
          icon={<AlertCircle size={18} />}
          tone="rose"
        />
        <SummaryChip
          label="Today"
          value={isClient ? groups.today.length : "—"}
          icon={<Clock size={18} />}
          tone="brand"
        />
        <SummaryChip
          label="Upcoming alerts"
          value={isClient ? groups.upcoming.length : "—"}
          icon={<CalendarClock size={18} />}
          tone="violet"
        />
      </section>

      {!isClient ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-24 animate-pulse rounded-2xl bg-white/80"
            />
          ))}
        </div>
      ) : totalActive === 0 ? (
        <div className="planora-card rounded-3xl px-6 py-14 text-center">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600">
            <CheckCircle2 size={28} />
          </div>
          <h3 className="text-lg font-extrabold text-slate-900">
            You&apos;re completely caught up
          </h3>
          <p className="mt-1.5 text-sm text-slate-500">
            No overdue plans or active reminders right now.
          </p>
        </div>
      ) : (
        <div className="space-y-8">
          {groups.overdue.length > 0 && (
            <section>
              <div className="mb-3 flex items-center gap-2 px-1">
                <span className="h-2 w-2 rounded-full bg-rose-500" />
                <h2 className="text-sm font-extrabold uppercase tracking-wider text-rose-700">
                  Needs attention · Overdue ({groups.overdue.length})
                </h2>
              </div>
              <div className="space-y-3">
                {groups.overdue.map((plan) => (
                  <PlanCard
                    key={plan.id}
                    plan={plan}
                    todayKey={todayKey}
                    timeFormat={settings.timeFormat}
                    onToggle={toggleComplete}
                    onEdit={openEdit}
                    onDelete={handleDeleteReminder}
                    extraActions={
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => handleReschedule(plan, todayKey)}
                          className="rounded-lg border border-violet-200 bg-violet-50 px-2.5 py-1 text-xs font-semibold text-[#6D28D9] transition hover:bg-[#6D28D9] hover:text-white"
                        >
                          Move to today
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            handleReschedule(plan, addDaysToKey(todayKey, 1))
                          }
                          className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-600 transition hover:bg-slate-50"
                        >
                          Move to tomorrow
                        </button>
                      </div>
                    }
                  />
                ))}
              </div>
            </section>
          )}

          {groups.today.length > 0 && (
            <section>
              <div className="mb-3 flex items-center gap-2 px-1">
                <span className="h-2 w-2 rounded-full bg-[#6D28D9]" />
                <h2 className="text-sm font-extrabold uppercase tracking-wider text-[#6D28D9]">
                  Today ({groups.today.length})
                </h2>
              </div>
              <div className="space-y-3">
                {groups.today.map((plan) => (
                  <PlanCard
                    key={plan.id}
                    plan={plan}
                    todayKey={todayKey}
                    timeFormat={settings.timeFormat}
                    onToggle={toggleComplete}
                    onEdit={openEdit}
                    onDelete={handleDeleteReminder}
                    extraActions={
                      <button
                        type="button"
                        onClick={() =>
                          handleReschedule(plan, addDaysToKey(todayKey, 1))
                        }
                        className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-600 transition hover:border-violet-200 hover:bg-violet-50 hover:text-[#6D28D9]"
                      >
                        Snooze to tomorrow
                      </button>
                    }
                  />
                ))}
              </div>
            </section>
          )}

          {groups.upcoming.length > 0 && (
            <section>
              <div className="mb-3 flex items-center gap-2 px-1">
                <span className="h-2 w-2 rounded-full bg-violet-400" />
                <h2 className="text-sm font-extrabold uppercase tracking-wider text-slate-600">
                  Upcoming alerts ({groups.upcoming.length})
                </h2>
              </div>
              <div className="space-y-3">
                {groups.upcoming.map((plan) => (
                  <PlanCard
                    key={plan.id}
                    plan={plan}
                    todayKey={todayKey}
                    timeFormat={settings.timeFormat}
                    onToggle={toggleComplete}
                    onEdit={openEdit}
                    onDelete={handleDeleteReminder}
                  />
                ))}
              </div>
            </section>
          )}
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

function SummaryChip({ label, value, icon, tone = "violet" }) {
  const styles = {
    rose: "bg-rose-50 text-rose-600",
    brand: "bg-[#6D28D9] text-white",
    violet: "bg-violet-50 text-[#6D28D9]",
  };

  return (
    <div className="planora-card flex items-center justify-between rounded-2xl px-4 py-4">
      <div>
        <p className="text-xs font-semibold text-slate-500">{label}</p>
        <p className="mt-1 text-2xl font-extrabold text-slate-900">{value}</p>
      </div>
      <div
        className={`flex h-10 w-10 items-center justify-center rounded-xl ${styles[tone]}`}
      >
        {icon}
      </div>
    </div>
  );
}
