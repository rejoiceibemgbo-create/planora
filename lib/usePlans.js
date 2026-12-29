"use client";

import { useCallback, useSyncExternalStore } from "react";
import {
  DEFAULT_SETTINGS,
  NOTIFIED_REMINDERS_KEY,
  SETTINGS_STORAGE_KEY,
  STORAGE_KEY,
  getTodayKey,
} from "@/lib/plans";

const PLANS_CHANGE_EVENT = "planora-plans-change";
const SETTINGS_CHANGE_EVENT = "planora-settings-change";
const SYNC_CHANGE_EVENT = "planora-sync-change";
const EMPTY_PLANS = [];

// Local storage caches (NEVER overwritten by cloud data when signed in)
let cachedLocalPlansRaw = null;
let cachedLocalPlansParsed = EMPTY_PLANS;

let cachedLocalSettingsRaw = null;
let cachedLocalSettingsParsed = DEFAULT_SETTINGS;

// Account-scoped in-memory cloud store
let syncState = {
  mode: "local", // "local" | "cloud"
  userId: null,
  status: "idle", // "idle" | "loading" | "saving" | "synced" | "error"
  error: null,
  lastSyncedAt: null,
  pendingPlans: false,
  pendingSettings: false,
};

let syncEpoch = 0;
let cloudConfirmedPlans = EMPTY_PLANS;
let cloudActivePlans = EMPTY_PLANS;
let cloudConfirmedSettings = DEFAULT_SETTINGS;
let cloudActiveSettings = DEFAULT_SETTINGS;

let cloudHandlers = {
  schedulePlanSync: null,
  scheduleSettingsSync: null,
};

function emit(eventName) {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(eventName));
  }
}

export function registerCloudHandlers(handlers) {
  cloudHandlers = {
    schedulePlanSync: handlers?.schedulePlanSync || null,
    scheduleSettingsSync: handlers?.scheduleSettingsSync || null,
  };
}

export function getSyncEpoch() {
  return syncEpoch;
}

export function getSyncSnapshot() {
  return syncState;
}

function setSyncState(partial) {
  syncState = { ...syncState, ...partial };
  emit(SYNC_CHANGE_EVENT);
}

/**
 * Immediately clears any previous account's cloud state from memory and switches
 * to cloud loading mode for `userId`.
 */
export function activateCloudMode(userId) {
  syncEpoch += 1;
  cloudConfirmedPlans = EMPTY_PLANS;
  cloudActivePlans = EMPTY_PLANS;
  cloudConfirmedSettings = DEFAULT_SETTINGS;
  cloudActiveSettings = DEFAULT_SETTINGS;

  syncState = {
    mode: "cloud",
    userId,
    status: "loading",
    error: null,
    lastSyncedAt: null,
    pendingPlans: false,
    pendingSettings: false,
  };

  emit(PLANS_CHANGE_EVENT);
  emit(SETTINGS_CHANGE_EVENT);
  emit(SYNC_CHANGE_EVENT);
  return syncEpoch;
}

/**
 * Immediately clears cloud state from memory and returns cleanly to localStorage mode.
 * Does NOT modify or delete any localStorage key.
 */
export function resetToLocalMode() {
  syncEpoch += 1;
  cloudConfirmedPlans = EMPTY_PLANS;
  cloudActivePlans = EMPTY_PLANS;
  cloudConfirmedSettings = DEFAULT_SETTINGS;
  cloudActiveSettings = DEFAULT_SETTINGS;

  syncState = {
    mode: "local",
    userId: null,
    status: "idle",
    error: null,
    lastSyncedAt: null,
    pendingPlans: false,
    pendingSettings: false,
  };

  emit(PLANS_CHANGE_EVENT);
  emit(SETTINGS_CHANGE_EVENT);
  emit(SYNC_CHANGE_EVENT);
}

export function getCloudBuffers() {
  return {
    userId: syncState.userId,
    epoch: syncEpoch,
    confirmedPlans: cloudConfirmedPlans,
    activePlans: cloudActivePlans,
    confirmedSettings: cloudConfirmedSettings,
    activeSettings: cloudActiveSettings,
    pendingPlans: syncState.pendingPlans,
    pendingSettings: syncState.pendingSettings,
  };
}

/**
 * Applies a fresh snapshot fetched from Supabase.
 * Ignores stale responses from a previous account/epoch and preserves unsynced
 * local edits unless `forceOverwrite` is true.
 */
export function applyCloudSnapshot({
  epoch,
  plans,
  settings,
  forceOverwrite = false,
}) {
  if (epoch !== syncEpoch || syncState.mode !== "cloud") return false;

  const nextPlans = Array.isArray(plans) ? plans : EMPTY_PLANS;
  const nextSettings = settings
    ? { ...DEFAULT_SETTINGS, ...settings }
    : DEFAULT_SETTINGS;

  cloudConfirmedPlans = nextPlans;
  cloudConfirmedSettings = nextSettings;

  if (forceOverwrite || !syncState.pendingPlans) {
    cloudActivePlans = nextPlans;
  }
  if (forceOverwrite || !syncState.pendingSettings) {
    cloudActiveSettings = nextSettings;
  }

  const stillPending =
    (forceOverwrite ? false : syncState.pendingPlans) ||
    (forceOverwrite ? false : syncState.pendingSettings);

  setSyncState({
    status: stillPending ? "error" : "synced",
    error: stillPending ? syncState.error : null,
    lastSyncedAt: new Date().toISOString(),
    pendingPlans: forceOverwrite ? false : syncState.pendingPlans,
    pendingSettings: forceOverwrite ? false : syncState.pendingSettings,
  });

  emit(PLANS_CHANGE_EVENT);
  emit(SETTINGS_CHANGE_EVENT);
  return true;
}

export function markCloudLoadFailed(epoch, errorMessage) {
  if (epoch !== syncEpoch || syncState.mode !== "cloud") return;
  setSyncState({
    status: "error",
    error: errorMessage || "Could not load your cloud schedule.",
  });
}

export function markCloudSaving(epoch) {
  if (epoch !== syncEpoch || syncState.mode !== "cloud") return;
  setSyncState({
    status: "saving",
    error: null,
  });
}

export function markPlansSaveSucceeded(epoch, confirmedSnapshot) {
  if (epoch !== syncEpoch || syncState.mode !== "cloud") return;
  cloudConfirmedPlans = confirmedSnapshot;
  const hasMorePlanEdits = cloudActivePlans !== confirmedSnapshot;
  const stillPending = hasMorePlanEdits || syncState.pendingSettings;

  setSyncState({
    pendingPlans: hasMorePlanEdits,
    status: stillPending ? "saving" : "synced",
    error: null,
    lastSyncedAt: stillPending
      ? syncState.lastSyncedAt
      : new Date().toISOString(),
  });
}

export function markPlansSaveFailed(epoch, errorMessage) {
  if (epoch !== syncEpoch || syncState.mode !== "cloud") return;
  // IMPORTANT: Never overwrite or roll back `cloudActivePlans` so the user's edit is preserved.
  setSyncState({
    pendingPlans: true,
    status: "error",
    error:
      errorMessage ||
      "Failed to sync plan changes to Supabase. Your edits are preserved—click Retry.",
  });
}

export function markSettingsSaveSucceeded(epoch, confirmedSnapshot) {
  if (epoch !== syncEpoch || syncState.mode !== "cloud") return;
  cloudConfirmedSettings = confirmedSnapshot;
  const hasMoreSettingsEdits = cloudActiveSettings !== confirmedSnapshot;
  const stillPending = hasMoreSettingsEdits || syncState.pendingPlans;

  setSyncState({
    pendingSettings: hasMoreSettingsEdits,
    status: stillPending ? "saving" : "synced",
    error: null,
    lastSyncedAt: stillPending
      ? syncState.lastSyncedAt
      : new Date().toISOString(),
  });
}

export function markSettingsSaveFailed(epoch, errorMessage) {
  if (epoch !== syncEpoch || syncState.mode !== "cloud") return;
  // IMPORTANT: Keep `cloudActiveSettings` intact so the user does not lose changes.
  setSyncState({
    pendingSettings: true,
    status: "error",
    error:
      errorMessage ||
      "Failed to sync settings to Supabase. Your changes are preserved—click Retry.",
  });
}

export function clearSyncError() {
  if (syncState.status === "error" && !syncState.pendingPlans && !syncState.pendingSettings) {
    setSyncState({ status: "idle", error: null });
  } else {
    setSyncState({ error: null });
  }
}

// ---------------------------------------------------------------------------
// Subscriptions & Local Storage Helpers (always safe to call on client)
// ---------------------------------------------------------------------------

function subscribeToPlans(callback) {
  function handleStorage(event) {
    if (event.key === STORAGE_KEY || event.key === null) {
      callback();
    }
  }

  window.addEventListener("storage", handleStorage);
  window.addEventListener(PLANS_CHANGE_EVENT, callback);

  return () => {
    window.removeEventListener("storage", handleStorage);
    window.removeEventListener(PLANS_CHANGE_EVENT, callback);
  };
}

function subscribeToLocalPlansOnly(callback) {
  function handleStorage(event) {
    if (event.key === STORAGE_KEY || event.key === null) {
      callback();
    }
  }

  window.addEventListener("storage", handleStorage);
  window.addEventListener(PLANS_CHANGE_EVENT, callback);

  return () => {
    window.removeEventListener("storage", handleStorage);
    window.removeEventListener(PLANS_CHANGE_EVENT, callback);
  };
}

export function readLocalPlansSnapshot() {
  if (typeof window === "undefined") return EMPTY_PLANS;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw === cachedLocalPlansRaw) {
      return cachedLocalPlansParsed;
    }

    cachedLocalPlansRaw = raw;
    if (!raw) {
      cachedLocalPlansParsed = EMPTY_PLANS;
    } else {
      const parsed = JSON.parse(raw);
      cachedLocalPlansParsed = Array.isArray(parsed) ? parsed : EMPTY_PLANS;
    }

    return cachedLocalPlansParsed;
  } catch (error) {
    console.error("Could not load saved local plans:", error);
    return EMPTY_PLANS;
  }
}

function getActivePlansSnapshot() {
  if (syncState.mode === "cloud") {
    return cloudActivePlans;
  }
  return readLocalPlansSnapshot();
}

export function usePlans() {
  return useSyncExternalStore(
    subscribeToPlans,
    getActivePlansSnapshot,
    () => EMPTY_PLANS
  );
}

/**
 * Always reads raw localStorage plans (used by Settings -> Import Local Plans).
 */
export function useLocalPlans() {
  return useSyncExternalStore(
    subscribeToLocalPlansOnly,
    readLocalPlansSnapshot,
    () => EMPTY_PLANS
  );
}

export function writePlans(nextPlans) {
  if (syncState.mode === "cloud") {
    cloudActivePlans = Array.isArray(nextPlans) ? nextPlans : EMPTY_PLANS;
    setSyncState({
      pendingPlans: true,
      status: "saving",
      error: null,
    });
    emit(PLANS_CHANGE_EVENT);

    if (cloudHandlers.schedulePlanSync) {
      cloudHandlers.schedulePlanSync();
    }
    return true;
  }

  try {
    const serialized = JSON.stringify(nextPlans);
    window.localStorage.setItem(STORAGE_KEY, serialized);
    cachedLocalPlansRaw = serialized;
    cachedLocalPlansParsed = nextPlans;
    emit(PLANS_CHANGE_EVENT);
    return true;
  } catch (error) {
    console.error("Could not save plans:", error);
    return false;
  }
}

function subscribeToSettings(callback) {
  function handleStorage(event) {
    if (event.key === SETTINGS_STORAGE_KEY || event.key === null) {
      callback();
    }
  }

  window.addEventListener("storage", handleStorage);
  window.addEventListener(SETTINGS_CHANGE_EVENT, callback);

  return () => {
    window.removeEventListener("storage", handleStorage);
    window.removeEventListener(SETTINGS_CHANGE_EVENT, callback);
  };
}

export function readLocalSettingsSnapshot() {
  if (typeof window === "undefined") return DEFAULT_SETTINGS;
  try {
    const raw = window.localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (raw === cachedLocalSettingsRaw) {
      return cachedLocalSettingsParsed;
    }

    cachedLocalSettingsRaw = raw;
    if (!raw) {
      cachedLocalSettingsParsed = DEFAULT_SETTINGS;
    } else {
      const parsed = JSON.parse(raw);
      cachedLocalSettingsParsed = {
        ...DEFAULT_SETTINGS,
        ...(parsed && typeof parsed === "object" ? parsed : {}),
      };
    }

    return cachedLocalSettingsParsed;
  } catch (error) {
    console.error("Could not load local settings:", error);
    return DEFAULT_SETTINGS;
  }
}

function getActiveSettingsSnapshot() {
  if (syncState.mode === "cloud") {
    return cloudActiveSettings;
  }
  return readLocalSettingsSnapshot();
}

export function useSettings() {
  return useSyncExternalStore(
    subscribeToSettings,
    getActiveSettingsSnapshot,
    () => DEFAULT_SETTINGS
  );
}

export function writeSettings(partialSettings) {
  if (syncState.mode === "cloud") {
    cloudActiveSettings = {
      ...cloudActiveSettings,
      ...(partialSettings && typeof partialSettings === "object"
        ? partialSettings
        : {}),
    };
    setSyncState({
      pendingSettings: true,
      status: "saving",
      error: null,
    });
    emit(SETTINGS_CHANGE_EVENT);

    if (cloudHandlers.scheduleSettingsSync) {
      cloudHandlers.scheduleSettingsSync();
    }
    return true;
  }

  try {
    const current = readLocalSettingsSnapshot();
    const nextSettings = { ...current, ...partialSettings };
    const serialized = JSON.stringify(nextSettings);
    window.localStorage.setItem(SETTINGS_STORAGE_KEY, serialized);
    cachedLocalSettingsRaw = serialized;
    cachedLocalSettingsParsed = nextSettings;
    emit(SETTINGS_CHANGE_EVENT);
    return true;
  } catch (error) {
    console.error("Could not save settings:", error);
    return false;
  }
}

function subscribeToSync(callback) {
  window.addEventListener(SYNC_CHANGE_EVENT, callback);
  return () => {
    window.removeEventListener(SYNC_CHANGE_EVENT, callback);
  };
}

const SERVER_SYNC_SNAPSHOT = Object.freeze({
  mode: "local",
  userId: null,
  status: "idle",
  error: null,
  lastSyncedAt: null,
  pendingPlans: false,
  pendingSettings: false,
});

function getServerSyncSnapshot() {
  return SERVER_SYNC_SNAPSHOT;
}

export function useSyncState() {
  return useSyncExternalStore(
    subscribeToSync,
    getSyncSnapshot,
    getServerSyncSnapshot
  );
}

export function readNotifiedReminders() {
  try {
    const raw = window.localStorage.getItem(NOTIFIED_REMINDERS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((entry) => typeof entry === "string")
      : [];
  } catch (error) {
    console.error("Could not load notified reminders:", error);
    return [];
  }
}

export function writeNotifiedReminders(keys) {
  try {
    const safeKeys = Array.isArray(keys)
      ? keys.filter((entry) => typeof entry === "string")
      : [];
    window.localStorage.setItem(
      NOTIFIED_REMINDERS_KEY,
      JSON.stringify(safeKeys)
    );
    return true;
  } catch (error) {
    console.error("Could not save notified reminders:", error);
    return false;
  }
}

const emptySubscribe = () => () => {};

export function useIsClient() {
  return useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
}

export function useTodayKey() {
  return useSyncExternalStore(emptySubscribe, getTodayKey, () => "");
}

/**
 * Shared plan mutation actions backed by the active store (localStorage when
 * signed out, Supabase cloud store when signed in).
 */
export function usePlanActions() {
  const toggleComplete = useCallback((id) => {
    const current = getActivePlansSnapshot();
    return writePlans(
      current.map((plan) =>
        plan.id === id ? { ...plan, completed: !plan.completed } : plan
      )
    );
  }, []);

  const deletePlan = useCallback(
    (id, confirmMessage = "Are you sure you want to delete this plan?") => {
      if (confirmMessage && !window.confirm(confirmMessage)) return false;
      const current = getActivePlansSnapshot();
      return writePlans(current.filter((plan) => plan.id !== id));
    },
    []
  );

  const reschedulePlan = useCallback((id, targetDate) => {
    const current = getActivePlansSnapshot();
    return writePlans(
      current.map((plan) =>
        plan.id === id ? { ...plan, date: targetDate } : plan
      )
    );
  }, []);

  const clearCompleted = useCallback((confirmMessage) => {
    const current = getActivePlansSnapshot();
    const completedCount = current.filter((plan) => plan.completed).length;
    if (completedCount === 0) return false;
    const promptText =
      confirmMessage ||
      `Remove all ${completedCount} completed plan(s) permanently?`;
    if (!window.confirm(promptText)) return false;
    return writePlans(current.filter((plan) => !plan.completed));
  }, []);

  return {
    toggleComplete,
    deletePlan,
    reschedulePlan,
    clearCompleted,
  };
}
