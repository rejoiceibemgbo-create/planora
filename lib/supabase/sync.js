import { CATEGORIES, DEFAULT_SETTINGS, PRIORITIES } from "@/lib/plans";
import { validatePlanRecord } from "@/lib/backup";

const ALLOWED_CATEGORIES = new Set(CATEGORIES);
const ALLOWED_PRIORITIES = new Set(PRIORITIES);
const ALLOWED_TIME_FORMATS = new Set(["12h", "24h"]);
const ALLOWED_WEEK_STARTS = new Set(["sunday", "monday"]);
const TIME_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;

/**
 * Converts a Supabase `public.plans` row into Planora's UI plan shape.
 * Uses `client_id` as `plan.id` so reminders, calendar links, and backups match.
 */
export function rowToPlan(row) {
  if (!row || typeof row !== "object") return null;
  const id = typeof row.client_id === "string" && row.client_id.trim()
    ? row.client_id.trim()
    : String(row.id || "");
  if (!id) return null;

  return {
    id,
    title: typeof row.title === "string" ? row.title : "",
    description: typeof row.description === "string" ? row.description : "",
    date: typeof row.date === "string" ? row.date : "",
    startTime: typeof row.start_time === "string" ? row.start_time : "09:00",
    endTime: typeof row.end_time === "string" ? row.end_time : "10:00",
    category: ALLOWED_CATEGORIES.has(row.category) ? row.category : "Other",
    priority: ALLOWED_PRIORITIES.has(row.priority) ? row.priority : "medium",
    reminderMinutes:
      row.reminder_minutes === null || row.reminder_minutes === undefined
        ? ""
        : String(row.reminder_minutes),
    completed: Boolean(row.completed),
  };
}

/**
 * Converts a Planora UI plan object into a `public.plans` row payload.
 */
export function planToRow(plan, userId) {
  const reminderRaw = plan?.reminderMinutes;
  let reminderMinutes = null;
  if (
    reminderRaw !== undefined &&
    reminderRaw !== null &&
    String(reminderRaw).trim() !== ""
  ) {
    const parsed = Number(reminderRaw);
    if (Number.isInteger(parsed) && parsed >= 0 && parsed <= 43200) {
      reminderMinutes = parsed;
    }
  }

  return {
    user_id: userId,
    client_id: String(plan.id),
    title: String(plan.title || "").trim(),
    description: String(plan.description || "").trim(),
    date: plan.date,
    start_time: plan.startTime,
    end_time: plan.endTime,
    category: ALLOWED_CATEGORIES.has(plan.category) ? plan.category : "Personal",
    priority: ALLOWED_PRIORITIES.has(plan.priority) ? plan.priority : "medium",
    reminder_minutes: reminderMinutes,
    completed: Boolean(plan.completed),
  };
}

/**
 * Converts a Supabase `public.user_settings` row into Planora's settings shape.
 */
export function rowToSettings(row) {
  if (!row || typeof row !== "object") {
    return { ...DEFAULT_SETTINGS };
  }

  const startTime =
    typeof row.default_start_time === "string" &&
    TIME_REGEX.test(row.default_start_time)
      ? row.default_start_time
      : DEFAULT_SETTINGS.defaultStartTime;
  const endTime =
    typeof row.default_end_time === "string" &&
    TIME_REGEX.test(row.default_end_time) &&
    row.default_end_time > startTime
      ? row.default_end_time
      : DEFAULT_SETTINGS.defaultEndTime;

  return {
    displayName: typeof row.display_name === "string" ? row.display_name : "",
    timeFormat: ALLOWED_TIME_FORMATS.has(row.time_format)
      ? row.time_format
      : DEFAULT_SETTINGS.timeFormat,
    weekStart: ALLOWED_WEEK_STARTS.has(row.week_start)
      ? row.week_start
      : DEFAULT_SETTINGS.weekStart,
    defaultCategory: ALLOWED_CATEGORIES.has(row.default_category)
      ? row.default_category
      : DEFAULT_SETTINGS.defaultCategory,
    defaultStartTime: startTime,
    defaultEndTime: endTime,
    defaultReminderMinutes:
      row.default_reminder_minutes === null ||
      row.default_reminder_minutes === undefined
        ? ""
        : String(row.default_reminder_minutes),
  };
}

/**
 * Converts Planora's settings object into a `public.user_settings` row payload.
 */
export function settingsToRow(settings, userId) {
  const merged = { ...DEFAULT_SETTINGS, ...(settings || {}) };
  const startTime = TIME_REGEX.test(merged.defaultStartTime)
    ? merged.defaultStartTime
    : DEFAULT_SETTINGS.defaultStartTime;
  const endTime =
    TIME_REGEX.test(merged.defaultEndTime) && merged.defaultEndTime > startTime
      ? merged.defaultEndTime
      : DEFAULT_SETTINGS.defaultEndTime;

  let reminderMinutes = null;
  if (
    merged.defaultReminderMinutes !== undefined &&
    merged.defaultReminderMinutes !== null &&
    String(merged.defaultReminderMinutes).trim() !== ""
  ) {
    const parsed = Number(merged.defaultReminderMinutes);
    if (Number.isInteger(parsed) && parsed >= 0 && parsed <= 43200) {
      reminderMinutes = parsed;
    }
  }

  return {
    user_id: userId,
    display_name: String(merged.displayName || "").trim().slice(0, 80),
    time_format: ALLOWED_TIME_FORMATS.has(merged.timeFormat)
      ? merged.timeFormat
      : DEFAULT_SETTINGS.timeFormat,
    week_start: ALLOWED_WEEK_STARTS.has(merged.weekStart)
      ? merged.weekStart
      : DEFAULT_SETTINGS.weekStart,
    default_category: ALLOWED_CATEGORIES.has(merged.defaultCategory)
      ? merged.defaultCategory
      : DEFAULT_SETTINGS.defaultCategory,
    default_start_time: startTime,
    default_end_time: endTime,
    default_reminder_minutes: reminderMinutes,
  };
}

function plansAreEqual(a, b) {
  return (
    a.title === b.title &&
    (a.description || "") === (b.description || "") &&
    a.date === b.date &&
    a.startTime === b.startTime &&
    a.endTime === b.endTime &&
    (a.category || "Personal") === (b.category || "Personal") &&
    (a.priority || "medium") === (b.priority || "medium") &&
    String(a.reminderMinutes ?? "") === String(b.reminderMinutes ?? "") &&
    Boolean(a.completed) === Boolean(b.completed)
  );
}

/**
 * Computes exact create, update, and delete sets between the last
 * Supabase-confirmed plans snapshot and the desired next plans snapshot.
 */
export function diffPlans(confirmedPlans, nextPlans) {
  const prevById = new Map();
  for (const plan of Array.isArray(confirmedPlans) ? confirmedPlans : []) {
    if (plan?.id) prevById.set(plan.id, plan);
  }

  const nextById = new Map();
  for (const plan of Array.isArray(nextPlans) ? nextPlans : []) {
    if (plan?.id) nextById.set(plan.id, plan);
  }

  const toInsert = [];
  const toUpdate = [];
  const toDeleteIds = [];

  for (const [id, plan] of nextById.entries()) {
    const prev = prevById.get(id);
    if (!prev) {
      toInsert.push(plan);
    } else if (!plansAreEqual(prev, plan)) {
      toUpdate.push(plan);
    }
  }

  for (const id of prevById.keys()) {
    if (!nextById.has(id)) {
      toDeleteIds.push(id);
    }
  }

  return {
    toInsert,
    toUpdate,
    toDeleteIds,
    hasChanges:
      toInsert.length > 0 || toUpdate.length > 0 || toDeleteIds.length > 0,
  };
}

/**
 * Loads the signed-in user's plans and settings from Supabase.
 */
export async function fetchCloudState(supabase, userId) {
  const [plansRes, settingsRes] = await Promise.all([
    supabase
      .from("plans")
      .select(
        "id, user_id, client_id, title, description, date, start_time, end_time, category, priority, reminder_minutes, completed"
      )
      .eq("user_id", userId)
      .order("date", { ascending: true })
      .order("start_time", { ascending: true }),
    supabase
      .from("user_settings")
      .select(
        "user_id, display_name, time_format, week_start, default_category, default_start_time, default_end_time, default_reminder_minutes"
      )
      .eq("user_id", userId)
      .maybeSingle(),
  ]);

  if (plansRes.error) {
    throw new Error(plansRes.error.message || "Failed to load plans from cloud.");
  }

  if (settingsRes.error) {
    throw new Error(
      settingsRes.error.message || "Failed to load settings from cloud."
    );
  }

  const plans = Array.isArray(plansRes.data)
    ? plansRes.data.map(rowToPlan).filter(Boolean)
    : [];
  const settings = rowToSettings(settingsRes.data);

  return { plans, settings };
}

/**
 * Applies a computed diff against Supabase `public.plans`.
 * Returns { ok, error } and throws nothing so callers can preserve pending edits.
 */
export async function applyPlanDiff(supabase, userId, diff) {
  if (!diff?.hasChanges) {
    return { ok: true, error: null };
  }

  try {
    if (diff.toInsert.length > 0) {
      const rows = diff.toInsert.map((plan) => planToRow(plan, userId));
      const { error } = await supabase
        .from("plans")
        .upsert(rows, { onConflict: "user_id,client_id" });
      if (error) {
        return {
          ok: false,
          error: error.message || "Failed to save new plans to Supabase.",
        };
      }
    }

    for (const plan of diff.toUpdate) {
      const row = planToRow(plan, userId);
      const { user_id, client_id, ...updateFields } = row;
      const { error } = await supabase
        .from("plans")
        .update(updateFields)
        .eq("user_id", user_id)
        .eq("client_id", client_id);
      if (error) {
        return {
          ok: false,
          error: error.message || `Failed to update "${plan.title}" in Supabase.`,
        };
      }
    }

    if (diff.toDeleteIds.length > 0) {
      const { error } = await supabase
        .from("plans")
        .delete()
        .eq("user_id", userId)
        .in("client_id", diff.toDeleteIds);
      if (error) {
        return {
          ok: false,
          error: error.message || "Failed to delete plans from Supabase.",
        };
      }
    }

    return { ok: true, error: null };
  } catch (error) {
    return {
      ok: false,
      error: error?.message || "Network error while syncing plans to Supabase.",
    };
  }
}

/**
 * Upserts user settings in Supabase and keeps `profiles.display_name` aligned.
 */
export async function upsertCloudSettings(supabase, userId, settings) {
  try {
    const row = settingsToRow(settings, userId);
    const { error } = await supabase
      .from("user_settings")
      .upsert(row, { onConflict: "user_id" });

    if (error) {
      return {
        ok: false,
        error: error.message || "Failed to save settings to Supabase.",
      };
    }

    // Best-effort profile display_name sync (never fails settings save if skipped).
    await supabase
      .from("profiles")
      .update({ display_name: row.display_name })
      .eq("id", userId);

    return { ok: true, error: null };
  } catch (error) {
    return {
      ok: false,
      error: error?.message || "Network error while saving settings.",
    };
  }
}

/**
 * Previews how many localStorage plans are valid, new, or already present
 * in the signed-in user's cloud account (matched by client_id).
 */
export function analyzeLocalImport(localPlans, cloudPlans) {
  const cloudIds = new Set(
    (Array.isArray(cloudPlans) ? cloudPlans : []).map((plan) => String(plan.id))
  );
  const validPlans = [];
  const invalidErrors = [];
  const seenLocalIds = new Set();
  let duplicateCount = 0;

  const list = Array.isArray(localPlans) ? localPlans : [];
  for (let i = 0; i < list.length; i += 1) {
    const result = validatePlanRecord(list[i], i);
    if (result.errors.length > 0) {
      invalidErrors.push(...result.errors);
      continue;
    }

    const id = result.plan.id;
    if (seenLocalIds.has(id) || cloudIds.has(id)) {
      duplicateCount += 1;
      continue;
    }

    seenLocalIds.add(id);
    validPlans.push(result.plan);
  }

  return {
    totalLocal: list.length,
    newPlans: validPlans,
    newCount: validPlans.length,
    duplicateCount,
    invalidErrors,
  };
}

/**
 * Safely imports local plans into Supabase WITHOUT overwriting existing cloud
 * plans (uses ignoreDuplicates: true on (user_id, client_id)) and WITHOUT
 * modifying or deleting localStorage.
 */
export async function importLocalPlansToCloud(
  supabase,
  userId,
  localPlans,
  cloudPlans
) {
  const analysis = analyzeLocalImport(localPlans, cloudPlans);
  if (analysis.invalidErrors.length > 0) {
    return {
      ok: false,
      importedCount: 0,
      skippedCount: analysis.duplicateCount,
      errors: analysis.invalidErrors,
    };
  }

  if (analysis.newPlans.length === 0) {
    return {
      ok: true,
      importedCount: 0,
      skippedCount: analysis.duplicateCount,
      errors: [],
    };
  }

  try {
    const rows = analysis.newPlans.map((plan) => planToRow(plan, userId));
    const { data, error } = await supabase
      .from("plans")
      .upsert(rows, {
        onConflict: "user_id,client_id",
        ignoreDuplicates: true,
      })
      .select("client_id");

    if (error) {
      return {
        ok: false,
        importedCount: 0,
        skippedCount: analysis.duplicateCount,
        errors: [error.message || "Failed to import local plans to Supabase."],
      };
    }

    const importedCount = Array.isArray(data)
      ? data.length
      : analysis.newPlans.length;
    const skippedCount =
      analysis.totalLocal - importedCount;

    return {
      ok: true,
      importedCount,
      skippedCount: Math.max(0, skippedCount),
      errors: [],
    };
  } catch (error) {
    return {
      ok: false,
      importedCount: 0,
      skippedCount: analysis.duplicateCount,
      errors: [
        error?.message || "Network error while importing local plans.",
      ],
    };
  }
}
