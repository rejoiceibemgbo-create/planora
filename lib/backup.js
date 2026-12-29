import {
  CATEGORIES,
  DEFAULT_SETTINGS,
  PRIORITIES,
  getReminderKey,
} from "@/lib/plans";

export const BACKUP_APP_NAME = "Planora";
export const SUPPORTED_BACKUP_VERSION = 1;
export const MAX_BACKUP_FILE_BYTES = 5 * 1024 * 1024; // 5 MB
export const MAX_NOTIFIED_KEYS = 200;

const DATE_KEY_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const TIME_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;
const ALLOWED_TIME_FORMATS = new Set(["12h", "24h"]);
const ALLOWED_WEEK_STARTS = new Set(["sunday", "monday"]);
const ALLOWED_CATEGORIES = new Set(CATEGORIES);
const ALLOWED_PRIORITIES = new Set(PRIORITIES);
const ALLOWED_SETTINGS_KEYS = new Set(Object.keys(DEFAULT_SETTINGS));
const MAX_REMINDER_MINUTES = 43200; // 30 days
const MAX_TITLE_LENGTH = 300;
const MAX_DESCRIPTION_LENGTH = 4000;
const MAX_DISPLAY_NAME_LENGTH = 80;

function isPlainObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

/**
 * Verifies a "YYYY-MM-DD" string represents a real calendar date
 * (rejects dates like "2026-02-30" or "2026-13-01").
 */
export function isValidDateKey(value) {
  if (typeof value !== "string" || !DATE_KEY_REGEX.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const date = new Date(year, month - 1, day);
  return (
    date.getFullYear() === year &&
    date.getMonth() === month - 1 &&
    date.getDate() === day
  );
}

export function isValidTime(value) {
  return typeof value === "string" && TIME_REGEX.test(value);
}

/**
 * Validates and normalizes a single plan object.
 * Returns { plan, errors }.
 */
export function validatePlanRecord(rawPlan, index) {
  const label = `Plan #${index + 1}`;
  const errors = [];

  if (!isPlainObject(rawPlan)) {
    return {
      plan: null,
      errors: [`${label}: must be a JSON object.`],
    };
  }

  // id (required non-empty string)
  const rawId = rawPlan.id;
  const id = typeof rawId === "string" ? rawId.trim() : "";
  if (!id) {
    errors.push(`${label}: missing or invalid "id" (non-empty string required).`);
  }

  // title (required non-empty string)
  const rawTitle = rawPlan.title;
  const title = typeof rawTitle === "string" ? rawTitle.trim() : "";
  if (!title) {
    errors.push(`${label}: missing or empty "title".`);
  } else if (title.length > MAX_TITLE_LENGTH) {
    errors.push(`${label}: "title" exceeds ${MAX_TITLE_LENGTH} characters.`);
  }

  // description (optional string)
  let description = "";
  if (rawPlan.description !== undefined && rawPlan.description !== null) {
    if (typeof rawPlan.description !== "string") {
      errors.push(`${label}: "description" must be a string.`);
    } else if (rawPlan.description.length > MAX_DESCRIPTION_LENGTH) {
      errors.push(
        `${label}: "description" exceeds ${MAX_DESCRIPTION_LENGTH} characters.`
      );
    } else {
      description = rawPlan.description.trim();
    }
  }

  // date (required valid calendar YYYY-MM-DD)
  if (!isValidDateKey(rawPlan.date)) {
    errors.push(
      `${label}: invalid "date" (expected a real calendar date in YYYY-MM-DD format).`
    );
  }

  // startTime / endTime (required valid HH:mm and endTime > startTime)
  const startValid = isValidTime(rawPlan.startTime);
  const endValid = isValidTime(rawPlan.endTime);

  if (!startValid) {
    errors.push(`${label}: invalid "startTime" (expected 24-hour HH:mm).`);
  }
  if (!endValid) {
    errors.push(`${label}: invalid "endTime" (expected 24-hour HH:mm).`);
  }
  if (startValid && endValid && rawPlan.endTime <= rawPlan.startTime) {
    errors.push(`${label}: "endTime" must be later than "startTime".`);
  }

  // category (required allowed value)
  if (
    typeof rawPlan.category !== "string" ||
    !ALLOWED_CATEGORIES.has(rawPlan.category)
  ) {
    errors.push(
      `${label}: invalid "category" (must be one of ${CATEGORIES.join(", ")}).`
    );
  }

  // completed (required boolean)
  if (typeof rawPlan.completed !== "boolean") {
    errors.push(`${label}: "completed" must be a boolean (true or false).`);
  }

  // priority (optional for backward compatibility; default "medium")
  let priority = "medium";
  if (rawPlan.priority !== undefined && rawPlan.priority !== null && rawPlan.priority !== "") {
    if (
      typeof rawPlan.priority !== "string" ||
      !ALLOWED_PRIORITIES.has(rawPlan.priority)
    ) {
      errors.push(
        `${label}: invalid "priority" (must be low, medium, or high).`
      );
    } else {
      priority = rawPlan.priority;
    }
  }

  // reminderMinutes (optional; "" / null / undefined means disabled)
  let reminderMinutes = "";
  if (
    rawPlan.reminderMinutes !== undefined &&
    rawPlan.reminderMinutes !== null &&
    rawPlan.reminderMinutes !== ""
  ) {
    const isValidType =
      typeof rawPlan.reminderMinutes === "number" ||
      (typeof rawPlan.reminderMinutes === "string" &&
        rawPlan.reminderMinutes.trim() !== "");
    const numeric = isValidType ? Number(rawPlan.reminderMinutes) : Number.NaN;

    if (
      !Number.isFinite(numeric) ||
      !Number.isInteger(numeric) ||
      numeric < 0 ||
      numeric > MAX_REMINDER_MINUTES
    ) {
      errors.push(
        `${label}: invalid "reminderMinutes" (expected a whole number from 0 to ${MAX_REMINDER_MINUTES}).`
      );
    } else {
      reminderMinutes = String(numeric);
    }
  }

  if (errors.length > 0) {
    return { plan: null, errors };
  }

  return {
    plan: {
      id,
      title,
      description,
      date: rawPlan.date,
      startTime: rawPlan.startTime,
      endTime: rawPlan.endTime,
      category: rawPlan.category,
      priority,
      reminderMinutes,
      completed: rawPlan.completed,
    },
    errors: [],
  };
}

/**
 * Validates settings object against recognized keys and allowed values.
 * Returns { settings, errors, ignoredKeys }.
 */
export function validateSettingsRecord(rawSettings) {
  if (rawSettings === undefined || rawSettings === null) {
    return { settings: null, errors: [], ignoredKeys: [] };
  }

  if (!isPlainObject(rawSettings)) {
    return {
      settings: null,
      errors: ['Settings: "settings" must be a JSON object.'],
      ignoredKeys: [],
    };
  }

  const sanitized = {};
  const errors = [];
  const ignoredKeys = [];

  for (const key of Object.keys(rawSettings)) {
    if (!ALLOWED_SETTINGS_KEYS.has(key)) {
      ignoredKeys.push(key);
      continue;
    }

    const value = rawSettings[key];

    if (key === "displayName") {
      if (typeof value !== "string") {
        errors.push('Settings: "displayName" must be a string.');
      } else if (value.trim().length > MAX_DISPLAY_NAME_LENGTH) {
        errors.push(
          `Settings: "displayName" exceeds ${MAX_DISPLAY_NAME_LENGTH} characters.`
        );
      } else {
        sanitized.displayName = value.trim();
      }
    } else if (key === "timeFormat") {
      if (typeof value !== "string" || !ALLOWED_TIME_FORMATS.has(value)) {
        errors.push('Settings: "timeFormat" must be "12h" or "24h".');
      } else {
        sanitized.timeFormat = value;
      }
    } else if (key === "weekStart") {
      if (typeof value !== "string" || !ALLOWED_WEEK_STARTS.has(value)) {
        errors.push('Settings: "weekStart" must be "sunday" or "monday".');
      } else {
        sanitized.weekStart = value;
      }
    } else if (key === "defaultCategory") {
      if (typeof value !== "string" || !ALLOWED_CATEGORIES.has(value)) {
        errors.push(
          `Settings: "defaultCategory" must be one of ${CATEGORIES.join(", ")}.`
        );
      } else {
        sanitized.defaultCategory = value;
      }
    } else if (key === "defaultStartTime") {
      if (!isValidTime(value)) {
        errors.push(
          'Settings: "defaultStartTime" must be a valid 24-hour HH:mm time.'
        );
      } else {
        sanitized.defaultStartTime = value;
      }
    } else if (key === "defaultEndTime") {
      if (!isValidTime(value)) {
        errors.push(
          'Settings: "defaultEndTime" must be a valid 24-hour HH:mm time.'
        );
      } else {
        sanitized.defaultEndTime = value;
      }
    } else if (key === "defaultReminderMinutes") {
      if (value === "" || value === null || value === undefined) {
        sanitized.defaultReminderMinutes = "";
      } else {
        const isValidType =
          typeof value === "number" ||
          (typeof value === "string" && value.trim() !== "");
        const numeric = isValidType ? Number(value) : Number.NaN;
        if (
          !Number.isFinite(numeric) ||
          !Number.isInteger(numeric) ||
          numeric < 0 ||
          numeric > MAX_REMINDER_MINUTES
        ) {
          errors.push(
            `Settings: "defaultReminderMinutes" must be empty or a whole number from 0 to ${MAX_REMINDER_MINUTES}.`
          );
        } else {
          sanitized.defaultReminderMinutes = String(numeric);
        }
      }
    }
  }

  if (
    sanitized.defaultStartTime &&
    sanitized.defaultEndTime &&
    sanitized.defaultEndTime <= sanitized.defaultStartTime
  ) {
    errors.push(
      'Settings: "defaultEndTime" must be later than "defaultStartTime".'
    );
  }

  return {
    settings: Object.keys(sanitized).length > 0 ? sanitized : null,
    errors,
    ignoredKeys,
  };
}

/**
 * Validates optional notifiedReminders metadata array.
 */
function validateNotifiedReminders(rawNotified) {
  if (rawNotified === undefined || rawNotified === null) {
    return { notifiedReminders: null, errors: [] };
  }

  if (!Array.isArray(rawNotified)) {
    return {
      notifiedReminders: null,
      errors: ['Backup: "notifiedReminders" must be an array of strings.'],
    };
  }

  const invalid = rawNotified.some((entry) => typeof entry !== "string");
  if (invalid) {
    return {
      notifiedReminders: null,
      errors: ['Backup: every item in "notifiedReminders" must be a string.'],
    };
  }

  const unique = [...new Set(rawNotified.filter((entry) => entry.trim() !== ""))];
  return {
    notifiedReminders: unique.slice(-MAX_NOTIFIED_KEYS),
    errors: [],
  };
}

/**
 * Strictly parses and validates a Planora JSON backup string.
 * Supports both `{ app: "Planora", version: 1, plans: [...], settings?: {...} }`
 * and legacy raw plan arrays `[...]`.
 * Never mutates any storage.
 */
export function parseAndValidateBackup(jsonText) {
  if (typeof jsonText !== "string" || !jsonText.trim()) {
    return {
      ok: false,
      errors: ["The selected file is empty."],
      data: null,
    };
  }

  let parsed;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    return {
      ok: false,
      errors: ["Malformed JSON: the file could not be parsed. Please choose a valid .json backup."],
      data: null,
    };
  }

  let rawPlans = null;
  let rawSettings = undefined;
  let rawNotified = undefined;
  let exportedAt = null;
  let version = 1;
  let format = "object";

  if (Array.isArray(parsed)) {
    rawPlans = parsed;
    format = "array";
  } else if (isPlainObject(parsed)) {
    if (parsed.app !== undefined && parsed.app !== BACKUP_APP_NAME) {
      return {
        ok: false,
        errors: [
          `Unrecognized backup source "${String(parsed.app)}". Expected a Planora backup file.`,
        ],
        data: null,
      };
    }

    if (parsed.version !== undefined) {
      if (parsed.version !== SUPPORTED_BACKUP_VERSION) {
        return {
          ok: false,
          errors: [
            `Unsupported backup version "${String(parsed.version)}". Supported version: ${SUPPORTED_BACKUP_VERSION}.`,
          ],
          data: null,
        };
      }
      version = parsed.version;
    }

    if (!Array.isArray(parsed.plans)) {
      return {
        ok: false,
        errors: ['Invalid backup structure: missing a valid "plans" array.'],
        data: null,
      };
    }

    rawPlans = parsed.plans;
    rawSettings = parsed.settings;
    rawNotified = parsed.notifiedReminders;
    if (
      typeof parsed.exportedAt === "string" &&
      !Number.isNaN(Date.parse(parsed.exportedAt))
    ) {
      exportedAt = parsed.exportedAt;
    }
  } else {
    return {
      ok: false,
      errors: [
        "Invalid backup structure: expected a Planora backup object or an array of plans.",
      ],
      data: null,
    };
  }

  const errors = [];
  const validPlans = [];
  const seenIds = new Set();

  for (let i = 0; i < rawPlans.length; i += 1) {
    const result = validatePlanRecord(rawPlans[i], i);
    if (result.errors.length > 0) {
      errors.push(...result.errors);
      continue;
    }

    if (seenIds.has(result.plan.id)) {
      errors.push(
        `Plan #${i + 1}: duplicate plan id "${result.plan.id}" inside backup file.`
      );
      continue;
    }

    seenIds.add(result.plan.id);
    validPlans.push(result.plan);
  }

  const settingsResult = validateSettingsRecord(rawSettings);
  if (settingsResult.errors.length > 0) {
    errors.push(...settingsResult.errors);
  }

  const notifiedResult = validateNotifiedReminders(rawNotified);
  if (notifiedResult.errors.length > 0) {
    errors.push(...notifiedResult.errors);
  }

  if (errors.length > 0) {
    return {
      ok: false,
      errors,
      data: null,
    };
  }

  return {
    ok: true,
    errors: [],
    data: {
      format,
      version,
      exportedAt,
      plans: validPlans,
      settings: settingsResult.settings,
      ignoredSettingsKeys: settingsResult.ignoredKeys,
      notifiedReminders: notifiedResult.notifiedReminders,
    },
  };
}

/**
 * Computes merge preview & resulting plans/notified keys without modifying storage.
 */
export function buildMergePlan(
  existingPlans,
  importedPlans,
  existingNotifiedKeys = [],
  importedNotifiedKeys = null
) {
  const existingIds = new Set(existingPlans.map((plan) => plan.id));
  const plansToAdd = [];
  let duplicateCount = 0;

  for (const plan of importedPlans) {
    if (existingIds.has(plan.id)) {
      duplicateCount += 1;
    } else {
      existingIds.add(plan.id);
      plansToAdd.push(plan);
    }
  }

  const nextPlans = [...existingPlans, ...plansToAdd];
  const mergedNotified = new Set(existingNotifiedKeys);
  if (Array.isArray(importedNotifiedKeys)) {
    for (const key of importedNotifiedKeys) {
      mergedNotified.add(key);
    }
  }

  return {
    nextPlans,
    addedCount: plansToAdd.length,
    duplicateCount,
    nextNotifiedKeys: [...mergedNotified].slice(-MAX_NOTIFIED_KEYS),
  };
}

/**
 * Computes replace preview & resulting plans/notified keys without modifying storage.
 * Keeps only deduplication keys relevant to the restored plans so replaced plans
 * do not leave stale keys behind while preserving already-sent alerts for restored plans.
 */
export function buildReplacePlan(
  importedPlans,
  existingNotifiedKeys = [],
  importedNotifiedKeys = null
) {
  const activeReminderKeys = new Set(
    importedPlans.map((plan) => getReminderKey(plan)).filter(Boolean)
  );
  const candidateKeys = new Set(existingNotifiedKeys);
  if (Array.isArray(importedNotifiedKeys)) {
    for (const key of importedNotifiedKeys) {
      candidateKeys.add(key);
    }
  }

  const nextNotifiedKeys = [...candidateKeys]
    .filter((key) => activeReminderKeys.has(key))
    .slice(-MAX_NOTIFIED_KEYS);

  return {
    nextPlans: [...importedPlans],
    replacedCount: importedPlans.length,
    nextNotifiedKeys,
  };
}

/**
 * Builds the canonical Planora backup payload for JSON export.
 */
export function buildBackupPayload({ plans, settings, notifiedReminders = [] }) {
  return {
    app: BACKUP_APP_NAME,
    version: SUPPORTED_BACKUP_VERSION,
    exportedAt: new Date().toISOString(),
    plans,
    settings,
    notifiedReminders: Array.isArray(notifiedReminders)
      ? notifiedReminders.slice(-MAX_NOTIFIED_KEYS)
      : [],
  };
}
