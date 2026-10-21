import { DEFAULT_TIME_ZONE } from "../config/timezone.js";

export function getOrganizationDate(timezone = DEFAULT_TIME_ZONE) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone || DEFAULT_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return new Date(Date.UTC(Number(values.year), Number(values.month) - 1, Number(values.day)));
}

function getLocalDateParts(date, timezone) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone || DEFAULT_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  return Object.fromEntries(parts.map(({ type, value }) => [type, value]));
}

function localMidnightToUtc(dateText, timezone) {
  const [year, month, day] = dateText.split("-").map(Number);
  const targetUtc = Date.UTC(year, month - 1, day);
  let timestamp = targetUtc;

  // Resolve the timezone offset iteratively so daylight-saving boundaries are
  // represented correctly for organizations outside the default timezone.
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const local = getLocalDateParts(new Date(timestamp), timezone);
    const localAsUtc = Date.UTC(
      Number(local.year),
      Number(local.month) - 1,
      Number(local.day),
      Number(local.hour),
      Number(local.minute),
      Number(local.second),
    );
    timestamp += targetUtc - localAsUtc;
  }
  return new Date(timestamp);
}

export function getOrganizationPeriodRange(timezone = DEFAULT_TIME_ZONE, month = null, now = new Date()) {
  const todayParts = getLocalDateParts(now, timezone);
  let firstDate;
  let nextDate;

  if (month == null || month === "") {
    firstDate = `${todayParts.year}-${todayParts.month}-${todayParts.day}`;
    const nextDay = new Date(Date.UTC(Number(todayParts.year), Number(todayParts.month) - 1, Number(todayParts.day) + 1));
    nextDate = nextDay.toISOString().slice(0, 10);
  } else {
    if (typeof month !== "string" || !/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) {
      throw new Error("Choose a valid history month.");
    }
    const [year, monthNumber] = month.split("-").map(Number);
    const nextMonth = new Date(Date.UTC(year, monthNumber, 1));
    firstDate = `${month}-01`;
    nextDate = nextMonth.toISOString().slice(0, 10);
  }

  return {
    start: localMidnightToUtc(firstDate, timezone),
    end: localMidnightToUtc(nextDate, timezone),
    period: month || "today",
  };
}
