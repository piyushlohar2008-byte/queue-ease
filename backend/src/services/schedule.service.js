import { DEFAULT_TIME_ZONE } from "../config/timezone.js";

const DAY_NAMES = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

export function normalizeSchedule(input, { required = false } = {}) {
  if (input == null || input === "") {
    if (required) throw new Error("Operating days and timings are required.");
    return null;
  }
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new Error("Enter valid operating days and timings.");
  const days = [...new Set((input.days || []).map(Number))].filter((day) => Number.isInteger(day) && day >= 1 && day <= 7).sort();
  const openTime = String(input.openTime || "");
  const closeTime = String(input.closeTime || "");
  const queueCutoffTime = input.queueCutoffTime ? String(input.queueCutoffTime) : null;
  if (!days.length || !TIME_PATTERN.test(openTime) || !TIME_PATTERN.test(closeTime) || openTime >= closeTime) {
    throw new Error("Choose at least one day and valid opening and closing times.");
  }
  if (queueCutoffTime && (!TIME_PATTERN.test(queueCutoffTime) || queueCutoffTime < openTime || queueCutoffTime > closeTime)) {
    throw new Error("Queue cutoff must fall between the opening and closing time.");
  }
  return { days, openTime, closeTime, queueCutoffTime };
}

export function getEffectiveSchedule(settings, counterId = null) {
  const overrides = settings?.counterSchedules && typeof settings.counterSchedules === "object"
    ? settings.counterSchedules
    : {};
  return (counterId && overrides[counterId]) || settings?.operatingSchedule || null;
}

export function updateServiceSettings(settings, changes = {}) {
  return {
    ...(settings && typeof settings === "object" ? settings : {}),
    ...changes,
  };
}

function currentParts(timezone = DEFAULT_TIME_ZONE, now = new Date()) {
  const formatter = new Intl.DateTimeFormat("en-GB", {
    timeZone: timezone,
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
  const parts = Object.fromEntries(formatter.formatToParts(now)
    .filter((part) => part.type !== "literal")
    .map((part) => [part.type, part.value]));
  return { day: DAY_NAMES.indexOf(parts.weekday) + 1, time: `${parts.hour}:${parts.minute}` };
}

export function getScheduleStatus(schedule, timezone = DEFAULT_TIME_ZONE, now = new Date()) {
  if (!schedule) return { open: false, code: "SCHEDULE_MISSING", hours: "Schedule not configured" };
  const { day, time } = currentParts(timezone, now);
  const hours = `${schedule.openTime}–${schedule.closeTime}`;
  if (!schedule.days?.includes(day) || time < schedule.openTime || time >= schedule.closeTime) {
    return { open: false, code: "CLOSED_HOURS", hours };
  }
  if (schedule.queueCutoffTime && time >= schedule.queueCutoffTime) {
    return { open: false, code: "QUEUE_CUTOFF", hours, cutoff: schedule.queueCutoffTime };
  }
  return { open: true, code: "OPEN", hours, cutoff: schedule.queueCutoffTime || null };
}

export function getOperatingHoursStatus(schedule, timezone = DEFAULT_TIME_ZONE, now = new Date()) {
  if (!schedule) return { open: false, code: "SCHEDULE_MISSING", hours: "Schedule not configured" };
  const { day, time } = currentParts(timezone, now);
  const hours = `${schedule.openTime}–${schedule.closeTime}`;
  const open = schedule.days?.includes(day) && time >= schedule.openTime && time < schedule.closeTime;
  return { open, code: open ? "OPEN" : "CLOSED_HOURS", hours };
}

export function formatSchedule(schedule) {
  if (!schedule) return "Schedule not configured";
  const days = schedule.days?.map((day) => DAY_NAMES[day - 1]).join(", ") || "No days";
  return `${days} · ${schedule.openTime}–${schedule.closeTime}${schedule.queueCutoffTime ? ` · cutoff ${schedule.queueCutoffTime}` : ""}`;
}
