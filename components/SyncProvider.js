"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
} from "react";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/lib/supabase/useAuth";
import {
  applyPlanDiff,
  diffPlans,
  fetchCloudState,
  importLocalPlansToCloud,
  upsertCloudSettings,
} from "@/lib/supabase/sync";
import {
  activateCloudMode,
  applyCloudSnapshot,
  clearSyncError,
  getCloudBuffers,
  getSyncEpoch,
  markCloudLoadFailed,
  markCloudSaving,
  markPlansSaveFailed,
  markPlansSaveSucceeded,
  markSettingsSaveFailed,
  markSettingsSaveSucceeded,
  readLocalPlansSnapshot,
  readLocalSettingsSnapshot,
  registerCloudHandlers,
  resetToLocalMode,
  useSyncState,
} from "@/lib/usePlans";

const BROADCAST_CHANNEL_NAME = "planora-cloud-sync";
const SETTINGS_DEBOUNCE_MS = 400;

const SyncContext = createContext({
  refreshFromCloud: async () => ({ ok: false }),
  retrySync: async () => ({ ok: false }),
  importLocalPlans: async () => ({
    ok: false,
    importedCount: 0,
    skippedCount: 0,
    errors: ["Not signed in."],
  }),
  importLocalSettings: async () => ({ ok: false, error: "Not signed in." }),
  clearSyncError: () => {},
});

export function useSync() {
  return useContext(SyncContext);
}

export default function SyncProvider({ children }) {
  const { user, loading: authLoading, configured } = useAuth();
  const syncState = useSyncState();

  const channelRef = useRef(null);
  const lastUserIdRef = useRef(null);
  const plansInFlightRef = useRef(false);
  const plansQueuedRef = useRef(false);
  const settingsInFlightRef = useRef(false);
  const settingsQueuedRef = useRef(false);
  const settingsTimerRef = useRef(null);

  const broadcastUpdate = useCallback((userId, kind = "cloud-updated") => {
    try {
      channelRef.current?.postMessage({ type: kind, userId, at: Date.now() });
    } catch {
      // BroadcastChannel unavailable or closed; ignore gracefully.
    }
  }, []);

  const clearSettingsTimer = useCallback(() => {
    if (settingsTimerRef.current) {
      window.clearTimeout(settingsTimerRef.current);
      settingsTimerRef.current = null;
    }
  }, []);

  const flushPlanSync = useCallback(async () => {
    const supabase = createClient();
    const buffers = getCloudBuffers();
    if (!supabase || !buffers.userId) return { ok: false, error: "Not signed in." };

    if (plansInFlightRef.current) {
      plansQueuedRef.current = true;
      return { ok: true, queued: true };
    }

    plansInFlightRef.current = true;
    let lastResult = { ok: true, error: null };

    try {
      do {
        plansQueuedRef.current = false;
        const current = getCloudBuffers();
        if (!current.userId || current.epoch !== getSyncEpoch()) break;

        const targetEpoch = current.epoch;
        const targetUserId = current.userId;
        const targetSnapshot = current.activePlans;
        const diff = diffPlans(current.confirmedPlans, targetSnapshot);

        if (!diff.hasChanges) {
          markPlansSaveSucceeded(targetEpoch, targetSnapshot);
          break;
        }

        markCloudSaving(targetEpoch);
        const result = await applyPlanDiff(supabase, targetUserId, diff);
        lastResult = result;

        if (!result.ok) {
          markPlansSaveFailed(targetEpoch, result.error);
          break;
        }

        markPlansSaveSucceeded(targetEpoch, targetSnapshot);
        broadcastUpdate(targetUserId, "plans-updated");
      } while (plansQueuedRef.current);
    } finally {
      plansInFlightRef.current = false;
    }

    return lastResult;
  }, [broadcastUpdate]);

  const flushSettingsSync = useCallback(async () => {
    clearSettingsTimer();

    const supabase = createClient();
    const buffers = getCloudBuffers();
    if (!supabase || !buffers.userId) return { ok: false, error: "Not signed in." };

    if (settingsInFlightRef.current) {
      settingsQueuedRef.current = true;
      return { ok: true, queued: true };
    }

    settingsInFlightRef.current = true;
    let lastResult = { ok: true, error: null };

    try {
      do {
        settingsQueuedRef.current = false;
        const current = getCloudBuffers();
        if (!current.userId || current.epoch !== getSyncEpoch()) break;

        const targetEpoch = current.epoch;
        const targetUserId = current.userId;
        const targetSnapshot = current.activeSettings;

        markCloudSaving(targetEpoch);
        const result = await upsertCloudSettings(
          supabase,
          targetUserId,
          targetSnapshot
        );
        lastResult = result;

        if (!result.ok) {
          markSettingsSaveFailed(targetEpoch, result.error);
          break;
        }

        markSettingsSaveSucceeded(targetEpoch, targetSnapshot);
        broadcastUpdate(targetUserId, "settings-updated");
      } while (settingsQueuedRef.current);
    } finally {
      settingsInFlightRef.current = false;
    }

    return lastResult;
  }, [broadcastUpdate, clearSettingsTimer]);

  const schedulePlanSync = useCallback(() => {
    flushPlanSync();
  }, [flushPlanSync]);

  const scheduleSettingsSync = useCallback(() => {
    clearSettingsTimer();
    settingsTimerRef.current = window.setTimeout(() => {
      settingsTimerRef.current = null;
      flushSettingsSync();
    }, SETTINGS_DEBOUNCE_MS);
  }, [clearSettingsTimer, flushSettingsSync]);

  // Register cloud writers with lib/usePlans.js
  useEffect(() => {
    registerCloudHandlers({
      schedulePlanSync,
      scheduleSettingsSync,
    });

    return () => {
      clearSettingsTimer();
      registerCloudHandlers(null);
    };
  }, [schedulePlanSync, scheduleSettingsSync, clearSettingsTimer]);

  const refreshFromCloud = useCallback(
    async ({ forceOverwrite = false, targetEpoch = null } = {}) => {
      const supabase = createClient();
      const buffers = getCloudBuffers();
      if (!supabase || !buffers.userId) {
        return { ok: false, error: "Not signed in." };
      }

      const epoch = targetEpoch ?? buffers.epoch;
      const userId = buffers.userId;

      try {
        const cloudData = await fetchCloudState(supabase, userId);
        const applied = applyCloudSnapshot({
          epoch,
          plans: cloudData.plans,
          settings: cloudData.settings,
          forceOverwrite,
        });
        return { ok: applied, error: null };
      } catch (error) {
        const message =
          error?.message || "Could not load your schedule from Supabase.";
        markCloudLoadFailed(epoch, message);
        return { ok: false, error: message };
      }
    },
    []
  );

  // Switch cleanly between Local mode and Account-scoped Cloud mode
  useEffect(() => {
    if (authLoading) return;

    const nextUserId = configured && user?.id ? user.id : null;
    if (nextUserId === lastUserIdRef.current) return;

    clearSettingsTimer();
    plansQueuedRef.current = false;
    settingsQueuedRef.current = false;
    lastUserIdRef.current = nextUserId;

    if (!nextUserId) {
      resetToLocalMode();
      return;
    }

    // Immediately wipe previous account's cloud data from memory before loading the new account.
    const epoch = activateCloudMode(nextUserId);
    refreshFromCloud({ forceOverwrite: true, targetEpoch: epoch });
  }, [authLoading, configured, user?.id, clearSettingsTimer, refreshFromCloud]);

  // Multi-tab BroadcastChannel listener
  useEffect(() => {
    if (typeof window === "undefined" || !("BroadcastChannel" in window)) {
      return undefined;
    }

    const channel = new window.BroadcastChannel(BROADCAST_CHANNEL_NAME);
    channelRef.current = channel;

    channel.onmessage = (event) => {
      const payload = event?.data;
      const buffers = getCloudBuffers();
      if (!payload || !buffers.userId || payload.userId !== buffers.userId) {
        return;
      }
      if (buffers.pendingPlans || buffers.pendingSettings) {
        // Do not clobber unsynced pending edits in this tab.
        return;
      }
      refreshFromCloud();
    };

    return () => {
      channel.close();
      channelRef.current = null;
    };
  }, [refreshFromCloud]);

  // Refresh when returning to an idle tab, or flush pending settings when hiding
  useEffect(() => {
    function handleVisibilityChange() {
      const buffers = getCloudBuffers();
      if (!buffers.userId) return;

      if (document.visibilityState === "hidden") {
        if (settingsTimerRef.current) {
          flushSettingsSync();
        }
      } else if (
        document.visibilityState === "visible" &&
        !buffers.pendingPlans &&
        !buffers.pendingSettings
      ) {
        refreshFromCloud();
      }
    }

    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () =>
      document.removeEventListener("visibilitychange", handleVisibilityChange);
  }, [flushSettingsSync, refreshFromCloud]);

  // Warn before closing tab if cloud edits failed / have not been confirmed yet
  useEffect(() => {
    if (
      syncState.mode !== "cloud" ||
      (!syncState.pendingPlans && !syncState.pendingSettings)
    ) {
      return undefined;
    }

    function handleBeforeUnload(event) {
      event.preventDefault();
      event.returnValue = "";
    }

    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [syncState.mode, syncState.pendingPlans, syncState.pendingSettings]);

  const retrySync = useCallback(async () => {
    const buffers = getCloudBuffers();
    if (!buffers.userId) return { ok: false, error: "Not signed in." };

    let ok = true;
    let lastError = null;

    if (buffers.pendingPlans) {
      const res = await flushPlanSync();
      if (!res.ok) {
        ok = false;
        lastError = res.error;
      }
    }

    if (buffers.pendingSettings) {
      const res = await flushSettingsSync();
      if (!res.ok) {
        ok = false;
        lastError = res.error;
      }
    }

    if (!buffers.pendingPlans && !buffers.pendingSettings) {
      const res = await refreshFromCloud();
      if (!res.ok) {
        ok = false;
        lastError = res.error;
      }
    }

    return { ok, error: lastError };
  }, [flushPlanSync, flushSettingsSync, refreshFromCloud]);

  const importLocalPlans = useCallback(async () => {
    const supabase = createClient();
    const buffers = getCloudBuffers();
    if (!supabase || !buffers.userId) {
      return {
        ok: false,
        importedCount: 0,
        skippedCount: 0,
        errors: ["Please sign in before importing local plans."],
      };
    }

    if (buffers.pendingPlans) {
      return {
        ok: false,
        importedCount: 0,
        skippedCount: 0,
        errors: [
          "You have unsynced plan changes. Please click Retry sync first before importing local plans.",
        ],
      };
    }

    const localPlans = readLocalPlansSnapshot();
    const result = await importLocalPlansToCloud(
      supabase,
      buffers.userId,
      localPlans,
      buffers.activePlans
    );

    if (result.ok && result.importedCount > 0) {
      await refreshFromCloud();
      broadcastUpdate(buffers.userId, "plans-updated");
    }

    return result;
  }, [refreshFromCloud, broadcastUpdate]);

  const importLocalSettings = useCallback(async () => {
    const supabase = createClient();
    const buffers = getCloudBuffers();
    if (!supabase || !buffers.userId) {
      return { ok: false, error: "Please sign in first." };
    }

    const localSettings = readLocalSettingsSnapshot();
    const result = await upsertCloudSettings(
      supabase,
      buffers.userId,
      localSettings
    );

    if (result.ok) {
      await refreshFromCloud({ forceOverwrite: false });
      broadcastUpdate(buffers.userId, "settings-updated");
    }

    return result;
  }, [refreshFromCloud, broadcastUpdate]);

  const value = useMemo(
    () => ({
      refreshFromCloud,
      retrySync,
      importLocalPlans,
      importLocalSettings,
      clearSyncError,
    }),
    [refreshFromCloud, retrySync, importLocalPlans, importLocalSettings]
  );

  return <SyncContext.Provider value={value}>{children}</SyncContext.Provider>;
}
