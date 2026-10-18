import test from "node:test";
import assert from "node:assert/strict";
import { getOperatingHoursStatus, getScheduleStatus, normalizeSchedule } from "../src/services/schedule.service.js";

const saturdaySchedule = {
  days: [6],
  openTime: "10:00",
  closeTime: "17:00",
  queueCutoffTime: null,
  closedDates: [],
};

test("schedule checks use organization-local weekday and time, independent of server zone", () => {
  const saturdayAtNoonIndia = new Date("2026-10-17T06:30:00.000Z");
  assert.equal(getScheduleStatus(saturdaySchedule, "Asia/Kolkata", saturdayAtNoonIndia).open, true);
  assert.equal(getScheduleStatus(saturdaySchedule, "UTC", saturdayAtNoonIndia).open, false);
});

test("operating schedule allows opening time and closes at the exact closing boundary", () => {
  const atOpening = new Date("2026-10-17T04:30:00.000Z");
  const atClosing = new Date("2026-10-17T11:30:00.000Z");
  assert.equal(getScheduleStatus(saturdaySchedule, "Asia/Kolkata", atOpening).open, true);
  assert.equal(getScheduleStatus(saturdaySchedule, "Asia/Kolkata", atClosing).open, false);
});

test("queue cutoff blocks token issuance at and after the configured cutoff", () => {
  const schedule = { ...saturdaySchedule, queueCutoffTime: "16:45" };
  const beforeCutoff = new Date("2026-10-17T11:14:00.000Z");
  const atCutoff = new Date("2026-10-17T11:15:00.000Z");
  assert.equal(getScheduleStatus(schedule, "Asia/Kolkata", beforeCutoff).open, true);
  assert.equal(getScheduleStatus(schedule, "Asia/Kolkata", atCutoff).code, "QUEUE_CUTOFF");
});

test("closed dates block tokens and trigger scheduled staff offline regardless of weekday hours", () => {
  const schedule = { ...saturdaySchedule, closedDates: ["2026-10-17"] };
  const duringHours = new Date("2026-10-17T06:30:00.000Z");
  assert.equal(getScheduleStatus(schedule, "Asia/Kolkata", duringHours).code, "CLOSED_DATE");
  assert.equal(getOperatingHoursStatus(schedule, "Asia/Kolkata", duringHours).code, "CLOSED_DATE");
});

test("schedule normalization validates, deduplicates, and sorts closed calendar dates", () => {
  const value = normalizeSchedule({ ...saturdaySchedule, closedDates: ["2026-12-25", "2026-01-01", "2026-12-25"] }, { required: true });
  assert.deepEqual(value.closedDates, ["2026-01-01", "2026-12-25"]);
  assert.throws(() => normalizeSchedule({ ...saturdaySchedule, closedDates: ["2026-02-30"] }, { required: true }), /valid calendar dates/);
});
