/**
 * Format API timestamps consistently in India Standard Time. Prisma
 * serializes PostgreSQL DateTime values as ISO timestamps, so parsing
 * preserves the actual instant; forcing UTC made displayed times lag IST.
 */
function parseTimestamp(value) {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

const DISPLAY_TIME_ZONE = "Asia/Kolkata";

export function formatStoredDateTime(value) {
  const date = parseTimestamp(value);
  if (!date) return "—";
  return new Intl.DateTimeFormat(undefined, {
    year: "numeric", month: "numeric", day: "numeric",
    hour: "numeric", minute: "2-digit", timeZone: DISPLAY_TIME_ZONE,
  }).format(date);
}

export function formatStoredTime(value) {
  const date = parseTimestamp(value);
  if (!date) return "";
  return new Intl.DateTimeFormat(undefined, {
    hour: "numeric", minute: "2-digit", timeZone: DISPLAY_TIME_ZONE,
  }).format(date);
}

export function formatStoredDate(value) {
  const date = parseTimestamp(value);
  if (!date) return "";
  return new Intl.DateTimeFormat(undefined, {
    day: "numeric", month: "short", year: "numeric", timeZone: DISPLAY_TIME_ZONE,
  }).format(date);
}
