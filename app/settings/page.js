"use client";

import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  CheckCircle2,
  Cloud,
  Download,
  FileJson,
  GitMerge,
  Loader2,
  LogIn,
  LogOut,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  User,
  UserPlus,
  X,
} from "lucide-react";
import AppShell from "@/components/AppShell";
import {
  CATEGORIES,
  NOTIFIED_REMINDERS_KEY,
  REMINDER_OPTIONS,
  SETTINGS_STORAGE_KEY,
  STORAGE_KEY,
  getSamplePlans,
} from "@/lib/plans";
import {
  MAX_BACKUP_FILE_BYTES,
  buildBackupPayload,
  buildMergePlan,
  buildReplacePlan,
  parseAndValidateBackup,
} from "@/lib/backup";
import {
  readNotifiedReminders,
  useIsClient,
  useLocalPlans,
  usePlans,
  useSettings,
  useSyncState,
  useTodayKey,
  writeNotifiedReminders,
  writePlans,
  writeSettings,
} from "@/lib/usePlans";
import { analyzeLocalImport } from "@/lib/supabase/sync";
import { useAuth } from "@/lib/supabase/useAuth";
import { useSync } from "@/components/SyncProvider";

export default function SettingsPage() {
  const plans = usePlans();
  const localPlans = useLocalPlans();
  const settings = useSettings();
  const syncState = useSyncState();
  const isClient = useIsClient();
  const todayKey = useTodayKey();
  const {
    user,
    loading: authLoading,
    configured: supabaseConfigured,
    signOut,
  } = useAuth();
  const {
    importLocalPlans,
    importLocalSettings,
    refreshFromCloud,
    retrySync,
  } = useSync();

  const fileInputRef = useRef(null);
  const [signingOut, setSigningOut] = useState(false);
  const [importingLocal, setImportingLocal] = useState(false);
  const [importingLocalSettings, setImportingLocalSettings] = useState(false);
  const [refreshingCloud, setRefreshingCloud] = useState(false);
  const [message, setMessage] = useState(null);
  const [validationErrors, setValidationErrors] = useState([]);
  const [importPreview, setImportPreview] = useState(null);
  const [applySettings, setApplySettings] = useState(true);
  const [confirmReplaceOpen, setConfirmReplaceOpen] = useState(false);
  const [defaultTimeError, setDefaultTimeError] = useState("");

  function notify(text, tone = "success") {
    setMessage({ text, tone });
  }

  function resetImportState() {
    setImportPreview(null);
    setConfirmReplaceOpen(false);
    setApplySettings(true);
  }

  const localImportAnalysis = useMemo(() => {
    if (!isClient || syncState.mode !== "cloud") return null;
    return analyzeLocalImport(localPlans, plans);
  }, [isClient, syncState.mode, localPlans, plans]);

  const mergePreview = useMemo(() => {
    if (!importPreview) return null;
    return buildMergePlan(
      plans,
      importPreview.data.plans,
      [],
      importPreview.data.notifiedReminders
    );
  }, [plans, importPreview]);

  function handleExportBackup() {
    const payload = buildBackupPayload({
      plans,
      settings,
      notifiedReminders: readNotifiedReminders(),
    });
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `planora-backup-${todayKey || "export"}.json`;
    link.click();
    URL.revokeObjectURL(url);
    notify(`Exported ${plans.length} plan(s) and settings to your backup file.`);
  }

  async function handleSelectBackupFile(event) {
    const file = event.target.files?.[0];
    if (!file) return;

    setMessage(null);
    setValidationErrors([]);
    resetImportState();

    try {
      if (file.size > MAX_BACKUP_FILE_BYTES) {
        setValidationErrors([
          "Backup file is too large (maximum supported size is 5 MB).",
        ]);
        notify("Import rejected. Your existing data was not modified.", "error");
        return;
      }

      const text = await file.text();
      const result = parseAndValidateBackup(text);

      if (!result.ok) {
        setValidationErrors(result.errors);
        notify(
          `Validation failed (${result.errors.length} issue${
            result.errors.length === 1 ? "" : "s"
          }). Your existing data was not modified.`,
          "error"
        );
        return;
      }

      setImportPreview({
        fileName: file.name,
        data: result.data,
      });
      setApplySettings(Boolean(result.data.settings));
      setConfirmReplaceOpen(false);
    } catch (error) {
      console.error("Backup file read failed:", error);
      setValidationErrors([
        "Could not read the selected file. Please choose a valid UTF-8 .json file.",
      ]);
      notify("Import failed. Your existing data was not modified.", "error");
    } finally {
      event.target.value = "";
    }
  }

  function handleConfirmMerge() {
    if (!importPreview) return;

    const existingNotified = readNotifiedReminders();
    const merged = buildMergePlan(
      plans,
      importPreview.data.plans,
      existingNotified,
      importPreview.data.notifiedReminders
    );

    const saved = writePlans(merged.nextPlans);
    if (!saved) {
      notify(
        "Failed to save merged plans (storage limit reached or blocked). Existing data was left unchanged.",
        "error"
      );
      return;
    }

    writeNotifiedReminders(merged.nextNotifiedKeys);

    let settingsNote = "";
    if (applySettings && importPreview.data.settings) {
      const settingsSaved = writeSettings(importPreview.data.settings);
      settingsNote = settingsSaved
        ? " Validated settings were applied."
        : " Settings could not be saved.";
    }

    resetImportState();
    setValidationErrors([]);
    notify(
      `Merge complete: added ${merged.addedCount} new plan(s), skipped ${merged.duplicateCount} duplicate(s).${settingsNote}`
    );
  }

  function handleConfirmReplace() {
    if (!importPreview) return;

    const existingNotified = readNotifiedReminders();
    const replaced = buildReplacePlan(
      importPreview.data.plans,
      existingNotified,
      importPreview.data.notifiedReminders
    );

    const saved = writePlans(replaced.nextPlans);
    if (!saved) {
      notify(
        "Failed to replace plans (storage limit reached or blocked). Existing data was left unchanged.",
        "error"
      );
      return;
    }

    writeNotifiedReminders(replaced.nextNotifiedKeys);

    let settingsNote = "";
    if (applySettings && importPreview.data.settings) {
      const settingsSaved = writeSettings(importPreview.data.settings);
      settingsNote = settingsSaved
        ? " Validated settings were applied."
        : " Settings could not be saved.";
    }

    resetImportState();
    setValidationErrors([]);
    notify(
      `Restore complete: replaced workspace with ${replaced.replacedCount} plan(s).${settingsNote}`
    );
  }

  function handleLoadSamples() {
    if (!todayKey) return;
    const samples = getSamplePlans(todayKey);
    const saved = writePlans([...plans, ...samples]);
    if (!saved) {
      notify("Could not add sample plans due to a storage error.", "error");
      return;
    }
    notify(`Added ${samples.length} sample plans to your workspace.`);
  }

  function handleDefaultStartTimeChange(nextStart) {
    if (!nextStart) return;
    const currentEnd = settings.defaultEndTime || "10:00";
    if (currentEnd <= nextStart) {
      setDefaultTimeError(
        "Default end time must be later than the default start time."
      );
      return;
    }
    setDefaultTimeError("");
    writeSettings({ defaultStartTime: nextStart });
  }

  function handleDefaultEndTimeChange(nextEnd) {
    if (!nextEnd) return;
    const currentStart = settings.defaultStartTime || "09:00";
    if (nextEnd <= currentStart) {
      setDefaultTimeError(
        "Default end time must be later than the default start time."
      );
      return;
    }
    setDefaultTimeError("");
    writeSettings({ defaultEndTime: nextEnd });
  }

  async function handleImportLocalPlans() {
    setImportingLocal(true);
    setValidationErrors([]);
    try {
      const result = await importLocalPlans();
      if (!result.ok) {
        setValidationErrors(result.errors || []);
        notify(
          result.errors?.[0] || "Could not import local plans to your account.",
          "error"
        );
        return;
      }
      notify(
        `Cloud import complete: added ${result.importedCount} new plan(s), skipped ${result.skippedCount} duplicate(s). Local plans on this device were preserved.`
      );
    } catch (error) {
      console.error("Local import error:", error);
      notify("Could not import local plans. Please try again.", "error");
    } finally {
      setImportingLocal(false);
    }
  }

  async function handleImportLocalSettings() {
    setImportingLocalSettings(true);
    try {
      const result = await importLocalSettings();
      if (!result.ok) {
        notify(
          result.error || "Could not import local settings to your account.",
          "error"
        );
        return;
      }
      notify("Local settings copied to your cloud account.");
    } catch (error) {
      console.error("Local settings import error:", error);
      notify("Could not import local settings. Please try again.", "error");
    } finally {
      setImportingLocalSettings(false);
    }
  }

  async function handleManualRefresh() {
    setRefreshingCloud(true);
    try {
      const result =
        syncState.pendingPlans || syncState.pendingSettings
          ? await retrySync()
          : await refreshFromCloud();
      if (!result.ok) {
        notify(result.error || "Could not sync with Supabase right now.", "error");
        return;
      }
      notify("Synchronized with Supabase.");
    } finally {
      setRefreshingCloud(false);
    }
  }

  async function handleSignOut() {
    setSigningOut(true);
    try {
      const { error } = await signOut();
      if (error) {
        notify(`Could not sign out: ${error.message}`, "error");
        return;
      }
      notify("Signed out successfully. Your local plans remain safe on this device.");
    } catch (error) {
      console.error("Sign out error:", error);
      notify("Could not sign out. Please try again.", "error");
    } finally {
      setSigningOut(false);
    }
  }

  function handleClearAll() {
    if (
      !window.confirm(
        "This will permanently delete all saved plans from this browser. Export a backup first if they are important. Continue?"
      )
    ) {
      return;
    }
    const saved = writePlans([]);
    if (!saved) {
      notify("Could not clear plans due to a storage error.", "error");
      return;
    }
    resetImportState();
    notify("All plans have been cleared from local storage.");
  }

  return (
    <AppShell
      title="Settings"
      subtitle="Personalize your workspace and protect your important schedule"
    >
      {message && (
        <div
          role={message.tone === "error" ? "alert" : "status"}
          className={`mb-6 flex items-start gap-2.5 rounded-2xl border px-4 py-3 text-sm font-semibold ${
            message.tone === "error"
              ? "border-rose-200 bg-rose-50 text-rose-700"
              : "border-emerald-200 bg-emerald-50 text-emerald-700"
          }`}
        >
          {message.tone === "error" ? (
            <AlertCircle size={18} className="mt-0.5 shrink-0" />
          ) : (
            <CheckCircle2 size={18} className="mt-0.5 shrink-0" />
          )}
          <span className="flex-1">{message.text}</span>
          <button
            type="button"
            onClick={() => setMessage(null)}
            aria-label="Dismiss message"
            className="rounded-lg p-0.5 opacity-70 hover:opacity-100"
          >
            <X size={16} />
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Account & Authentication (Stage 4A) */}
        <section className="planora-card rounded-3xl p-6 lg:col-span-2">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div className="flex items-start gap-3.5">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-violet-50 text-[#6D28D9]">
                <User size={20} />
              </div>
              <div>
                <h2 className="text-base font-extrabold text-slate-900">
                  Account &amp; authentication
                </h2>
                {!isClient || authLoading ? (
                  <p className="mt-1 text-xs text-slate-500">
                    Checking authentication status...
                  </p>
                ) : user ? (
                  <>
                    <p className="mt-1 text-sm font-semibold text-slate-800">
                      {user.user_metadata?.display_name
                        ? `${user.user_metadata.display_name} · ${user.email}`
                        : user.email}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500">
                      Signed in with Supabase Auth ·{" "}
                      {syncState.status === "synced"
                        ? "Cloud synced"
                        : syncState.status === "saving" ||
                          syncState.status === "loading"
                        ? "Syncing…"
                        : syncState.status === "error"
                        ? "Sync error — pending edits preserved"
                        : "Connected"}
                      . Your browser&apos;s localStorage backup remains untouched.
                    </p>
                  </>
                ) : (
                  <>
                    <p className="mt-1 text-xs leading-5 text-slate-500 sm:text-sm">
                      You are currently using Planora in local mode. Sign in or create a free account to prepare for cloud backup and sync.
                    </p>
                    {!supabaseConfigured && (
                      <p className="mt-1.5 text-xs font-semibold text-amber-700">
                        Supabase URL/key is not configured cleanly yet in{" "}
                        <code className="font-mono">.env.local</code>.
                      </p>
                    )}
                  </>
                )}
              </div>
            </div>

            {isClient && !authLoading && (
              <div className="flex flex-wrap items-center gap-2.5">
                {user ? (
                  <>
                    <button
                      type="button"
                      onClick={handleManualRefresh}
                      disabled={refreshingCloud}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-violet-200 bg-violet-50 px-3.5 py-2.5 text-xs font-bold text-[#6D28D9] transition hover:bg-violet-100 disabled:opacity-50 sm:text-sm"
                    >
                      <RefreshCw
                        size={14}
                        className={refreshingCloud ? "animate-spin" : ""}
                      />
                      {syncState.pendingPlans || syncState.pendingSettings
                        ? "Retry sync"
                        : "Refresh"}
                    </button>
                    <button
                      type="button"
                      onClick={handleSignOut}
                      disabled={signingOut}
                      className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-bold text-slate-700 transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-50 sm:text-sm"
                    >
                      {signingOut ? (
                        <Loader2 size={15} className="animate-spin" />
                      ) : (
                        <LogOut size={15} />
                      )}
                      {signingOut ? "Signing out..." : "Sign out"}
                    </button>
                  </>
                ) : (
                  <>
                    <Link
                      href="/login"
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#6D28D9] px-4 py-2.5 text-xs font-bold text-white shadow-sm shadow-violet-200 transition hover:bg-[#5B21B6] sm:text-sm"
                    >
                      <LogIn size={15} />
                      Sign in
                    </Link>
                    <Link
                      href="/signup"
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-bold text-slate-700 transition hover:border-violet-200 hover:bg-violet-50 hover:text-[#6D28D9] sm:text-sm"
                    >
                      <UserPlus size={15} />
                      Create account
                    </Link>
                  </>
                )}
              </div>
            )}
          </div>

          {/* Explicit Local -> Cloud Import (never automatic on login) */}
          {isClient && user && syncState.mode === "cloud" && (
            <div className="mt-5 rounded-2xl border border-violet-100 bg-[#FAF9FE] p-4 sm:p-5">
              <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                <div className="flex items-start gap-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white text-[#6D28D9] shadow-xs">
                    <Cloud size={18} />
                  </div>
                  <div>
                    <h3 className="text-sm font-extrabold text-slate-900">
                      Local plans on this device
                    </h3>
                    <p className="mt-0.5 text-xs leading-5 text-slate-500">
                      {!localImportAnalysis || localImportAnalysis.totalLocal === 0
                        ? "No local plans found in this browser's localStorage."
                        : `${localImportAnalysis.totalLocal} local plan(s) found · ${localImportAnalysis.newCount} new to import · ${localImportAnalysis.duplicateCount} already in your account.`}
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-400">
                      Importing never overwrites existing cloud plans and never deletes your localStorage data.
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleImportLocalPlans}
                    disabled={
                      importingLocal ||
                      !localImportAnalysis ||
                      localImportAnalysis.newCount === 0 ||
                      localImportAnalysis.invalidErrors.length > 0
                    }
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#6D28D9] px-4 py-2 text-xs font-bold text-white shadow-sm shadow-violet-200 transition hover:bg-[#5B21B6] disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    {importingLocal ? (
                      <Loader2 size={14} className="animate-spin" />
                    ) : (
                      <Upload size={14} />
                    )}
                    Import Local Plans to My Account
                  </button>

                  <button
                    type="button"
                    onClick={handleImportLocalSettings}
                    disabled={importingLocalSettings}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:border-violet-200 hover:bg-violet-50 hover:text-[#6D28D9] disabled:opacity-50"
                  >
                    {importingLocalSettings && (
                      <Loader2 size={13} className="animate-spin" />
                    )}
                    Import local settings
                  </button>
                </div>
              </div>

              {localImportAnalysis?.invalidErrors?.length > 0 && (
                <p className="mt-2.5 text-xs font-semibold text-rose-700">
                  {localImportAnalysis.invalidErrors[0]}
                </p>
              )}
            </div>
          )}
        </section>

        {/* Profile & Display */}
        <section className="planora-card rounded-3xl p-6">
          <div className="mb-5 flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-violet-50 text-[#6D28D9]">
              <User size={20} />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-slate-900">
                Personalization
              </h2>
              <p className="text-xs text-slate-500">
                Customize how Planora greets you and formats dates
              </p>
            </div>
          </div>

          <div className="space-y-5">
            <div>
              <label
                htmlFor="setting-name"
                className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-slate-500"
              >
                Your display name
              </label>
              <input
                id="setting-name"
                type="text"
                value={settings.displayName || ""}
                onChange={(event) =>
                  writeSettings({ displayName: event.target.value })
                }
                placeholder="e.g. Alex"
                className="w-full rounded-xl border border-slate-200 bg-slate-50/60 px-4 py-2.5 text-sm font-medium outline-none transition focus:border-[#6D28D9] focus:bg-white focus:ring-4 focus:ring-violet-100"
              />
            </div>

            <div>
              <span className="mb-2 block text-xs font-bold uppercase tracking-wider text-slate-500">
                Time format
              </span>
              <div className="grid grid-cols-2 gap-2 rounded-xl bg-slate-100/80 p-1">
                {[
                  { value: "12h", label: "12-hour (09:30 AM)" },
                  { value: "24h", label: "24-hour (09:30)" },
                ].map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => writeSettings({ timeFormat: option.value })}
                    className={`rounded-lg py-2 text-xs font-bold transition ${
                      settings.timeFormat === option.value
                        ? "bg-white text-[#6D28D9] shadow-sm"
                        : "text-slate-500 hover:text-slate-800"
                    }`}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <span className="mb-2 block text-xs font-bold uppercase tracking-wider text-slate-500">
                Calendar week starts on
              </span>
              <div className="grid grid-cols-2 gap-2 rounded-xl bg-slate-100/80 p-1">
                {[
                  { value: "sunday", label: "Sunday" },
                  { value: "monday", label: "Monday" },
                ].map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => writeSettings({ weekStart: option.value })}
                    className={`rounded-lg py-2 text-xs font-bold transition ${
                      settings.weekStart === option.value
                        ? "bg-white text-[#6D28D9] shadow-sm"
                        : "text-slate-500 hover:text-slate-800"
                    }`}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label
                htmlFor="setting-default-category"
                className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-slate-500"
              >
                Default category for new plans
              </label>
              <select
                id="setting-default-category"
                value={settings.defaultCategory || "Personal"}
                onChange={(event) =>
                  writeSettings({ defaultCategory: event.target.value })
                }
                className="w-full rounded-xl border border-slate-200 bg-slate-50/60 px-4 py-2.5 text-sm font-medium outline-none focus:border-[#6D28D9] focus:bg-white"
              >
                {CATEGORIES.map((category) => (
                  <option key={category} value={category}>
                    {category}
                  </option>
                ))}
              </select>
            </div>

            <div className="border-t border-slate-100 pt-4">
              <p className="mb-3 text-xs font-bold uppercase tracking-wider text-[#6D28D9]">
                Quick Add &amp; new plan defaults
              </p>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="setting-default-start"
                    className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-slate-500"
                  >
                    Start time
                  </label>
                  <input
                    id="setting-default-start"
                    type="time"
                    value={settings.defaultStartTime || "09:00"}
                    onChange={(event) =>
                      handleDefaultStartTimeChange(event.target.value)
                    }
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3 py-2.5 text-sm font-medium outline-none transition focus:border-[#6D28D9] focus:bg-white focus:ring-4 focus:ring-violet-100"
                  />
                </div>

                <div>
                  <label
                    htmlFor="setting-default-end"
                    className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-slate-500"
                  >
                    End time
                  </label>
                  <input
                    id="setting-default-end"
                    type="time"
                    value={settings.defaultEndTime || "10:00"}
                    onChange={(event) =>
                      handleDefaultEndTimeChange(event.target.value)
                    }
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3 py-2.5 text-sm font-medium outline-none transition focus:border-[#6D28D9] focus:bg-white focus:ring-4 focus:ring-violet-100"
                  />
                </div>
              </div>

              {defaultTimeError && (
                <p className="mt-2 text-xs font-semibold text-rose-600">
                  {defaultTimeError}
                </p>
              )}

              <div className="mt-3">
                <label
                  htmlFor="setting-default-reminder"
                  className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-slate-500"
                >
                  Default reminder
                </label>
                <select
                  id="setting-default-reminder"
                  value={
                    settings.defaultReminderMinutes !== undefined &&
                    settings.defaultReminderMinutes !== null
                      ? String(settings.defaultReminderMinutes)
                      : "15"
                  }
                  onChange={(event) =>
                    writeSettings({
                      defaultReminderMinutes: event.target.value,
                    })
                  }
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/60 px-4 py-2.5 text-sm font-medium outline-none focus:border-[#6D28D9] focus:bg-white"
                >
                  {REMINDER_OPTIONS.map((option) => (
                    <option key={option.label} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>
        </section>

        {/* Data & Backup */}
        <section className="planora-card rounded-3xl p-6">
          <div className="mb-5 flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
              <ShieldCheck size={20} />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-slate-900">
                Backup & data safety
              </h2>
              <p className="text-xs text-slate-500">
                Validated JSON export and safe Merge / Replace restore
              </p>
            </div>
          </div>

          <div className="mb-5 rounded-2xl border border-violet-100 bg-violet-50/50 p-4">
            <p className="text-xs font-bold uppercase tracking-wider text-[#6D28D9]">
              {syncState.mode === "cloud"
                ? "Active cloud workspace"
                : "Local storage status"}
            </p>
            <p className="mt-1 text-2xl font-extrabold text-slate-900">
              {isClient ? `${plans.length} saved plans` : "—"}
            </p>
            <p className="mt-1.5 text-[11px] leading-5 text-slate-500">
              {syncState.mode === "cloud"
                ? `Synced with your Supabase account · ${localPlans.length} local backup plan(s) preserved in `
                : "Keys: "}
              <code className="font-mono text-[#6D28D9]">{STORAGE_KEY}</code>
              {syncState.mode !== "cloud" && (
                <>
                  ,{" "}
                  <code className="font-mono text-[#6D28D9]">
                    {SETTINGS_STORAGE_KEY}
                  </code>
                  ,{" "}
                  <code className="font-mono text-[#6D28D9]">
                    {NOTIFIED_REMINDERS_KEY}
                  </code>
                </>
              )}
            </p>
          </div>

          <div className="space-y-3">
            <button
              type="button"
              onClick={handleExportBackup}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#6D28D9] px-4 py-3 text-sm font-bold text-white shadow-sm shadow-violet-200 transition hover:bg-[#5B21B6]"
            >
              <Download size={17} />
              Export backup (.json)
            </button>

            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              className="hidden"
              onChange={handleSelectBackupFile}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-700 transition hover:border-violet-200 hover:bg-violet-50 hover:text-[#6D28D9]"
            >
              <Upload size={17} />
              Choose backup file (.json)
            </button>

            <button
              type="button"
              onClick={handleLoadSamples}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-violet-200 bg-violet-50/60 px-4 py-3 text-sm font-semibold text-[#6D28D9] transition hover:bg-violet-100"
            >
              <Sparkles size={17} />
              Add sample starter plans
            </button>

            <button
              type="button"
              onClick={handleClearAll}
              disabled={!isClient || plans.length === 0}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-rose-200 bg-white px-4 py-3 text-sm font-semibold text-rose-600 transition hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Trash2 size={17} />
              Clear all plans
            </button>
          </div>

          {/* Validation Errors */}
          {validationErrors.length > 0 && (
            <div className="mt-5 rounded-2xl border border-rose-200 bg-rose-50 p-4">
              <div className="flex items-start justify-between gap-2">
                <p className="text-xs font-bold uppercase tracking-wider text-rose-700">
                  Backup validation errors
                </p>
                <button
                  type="button"
                  onClick={() => setValidationErrors([])}
                  aria-label="Clear validation errors"
                  className="text-rose-500 hover:text-rose-700"
                >
                  <X size={14} />
                </button>
              </div>
              <ul className="mt-2 list-disc space-y-1 pl-4 text-xs text-rose-700">
                {validationErrors.slice(0, 6).map((err, idx) => (
                  <li key={idx}>{err}</li>
                ))}
              </ul>
              {validationErrors.length > 6 && (
                <p className="mt-2 text-xs font-semibold text-rose-700">
                  + {validationErrors.length - 6} more validation issue(s)
                </p>
              )}
            </div>
          )}

          {/* Validated Import Preview */}
          {importPreview && mergePreview && (
            <div className="mt-5 rounded-2xl border border-violet-200 bg-[#FAF9FE] p-4 sm:p-5">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-2.5 min-w-0">
                  <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-violet-100 text-[#6D28D9]">
                    <FileJson size={17} />
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-extrabold text-slate-900">
                      {importPreview.fileName}
                    </p>
                    <p className="text-xs text-slate-500">
                      Validated · {importPreview.data.plans.length} plan(s) found
                      {importPreview.data.exportedAt
                        ? ` · Exported ${new Date(
                            importPreview.data.exportedAt
                          ).toLocaleDateString()}`
                        : ""}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={resetImportState}
                  aria-label="Cancel import preview"
                  className="rounded-lg p-1 text-slate-400 hover:bg-white hover:text-slate-700"
                >
                  <X size={16} />
                </button>
              </div>

              {/* Merge vs Replace summary */}
              <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <div className="rounded-xl border border-violet-200 bg-white p-3">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#6D28D9]">
                    Merge preview
                  </p>
                  <p className="mt-1 text-sm font-bold text-slate-900">
                    +{mergePreview.addedCount} new plan(s)
                  </p>
                  <p className="text-xs text-slate-500">
                    {mergePreview.duplicateCount} duplicate ID(s) skipped
                  </p>
                </div>

                <div className="rounded-xl border border-rose-200 bg-white p-3">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-rose-600">
                    Replace preview
                  </p>
                  <p className="mt-1 text-sm font-bold text-slate-900">
                    {importPreview.data.plans.length} total plan(s)
                  </p>
                  <p className="text-xs text-slate-500">
                    Replaces {plans.length} existing plan(s)
                  </p>
                </div>
              </div>

              {/* Settings checkbox */}
              {importPreview.data.settings && (
                <label className="mt-4 flex cursor-pointer items-center gap-2.5 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs font-medium text-slate-700">
                  <input
                    type="checkbox"
                    checked={applySettings}
                    onChange={(event) => setApplySettings(event.target.checked)}
                    className="h-4 w-4 accent-[#6D28D9]"
                  />
                  <span>
                    Also apply validated settings (
                    {Object.keys(importPreview.data.settings).join(", ")})
                  </span>
                </label>
              )}

              {importPreview.data.ignoredSettingsKeys?.length > 0 && (
                <p className="mt-2.5 text-[11px] text-amber-700">
                  Ignored unrecognized setting key(s):{" "}
                  {importPreview.data.ignoredSettingsKeys.join(", ")}.
                </p>
              )}

              {/* Actions */}
              {!confirmReplaceOpen ? (
                <div className="mt-4 flex flex-col gap-2 sm:flex-row">
                  <button
                    type="button"
                    onClick={handleConfirmMerge}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#6D28D9] px-4 py-2.5 text-xs font-bold text-white shadow-sm shadow-violet-200 transition hover:bg-[#5B21B6] sm:text-sm"
                  >
                    <GitMerge size={15} />
                    Merge plans
                  </button>

                  <button
                    type="button"
                    onClick={() => setConfirmReplaceOpen(true)}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-rose-200 bg-white px-4 py-2.5 text-xs font-bold text-rose-600 transition hover:bg-rose-50 sm:text-sm"
                  >
                    <RefreshCw size={15} />
                    Replace all plans…
                  </button>
                </div>
              ) : (
                <div className="mt-4 rounded-xl border border-rose-300 bg-rose-50 p-3.5">
                  <p className="text-xs font-bold text-rose-800">
                    Confirm replace: this will overwrite all {plans.length}{" "}
                    existing plan(s) with {importPreview.data.plans.length}{" "}
                    imported plan(s).
                  </p>
                  <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                    <button
                      type="button"
                      onClick={handleConfirmReplace}
                      className="flex-1 rounded-xl bg-rose-600 px-4 py-2 text-xs font-bold text-white transition hover:bg-rose-700"
                    >
                      Confirm replace
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmReplaceOpen(false)}
                      className="flex-1 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </section>
      </div>
    </AppShell>
  );
}
