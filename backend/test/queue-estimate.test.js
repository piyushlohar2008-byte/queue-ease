import test from "node:test";
import assert from "node:assert/strict";
import {
  compareQueueOrder,
  estimateQueueWaitMinutes,
  getAdaptiveHandlingMinutes,
} from "../src/services/queue-estimate.service.js";

const at = (minutes) => new Date(Date.UTC(2026, 0, 1, 10, minutes));
const token = (id, issuedAt, status = "WAITING", counterId = "counter-a", servingAt = null) => ({
  id, issuedAt: at(issuedAt), status, counterId, servingAt,
});

test("new token estimate includes its own expected service time", () => {
  assert.equal(estimateQueueWaitMinutes({
    token: token("current", 10), sessionTokens: [], averageHandlingMinutes: 8,
  }), 8);
});

test("estimate counts earlier visitors on the same counter and excludes other counters", () => {
  const current = token("current", 12);
  const sessionTokens = [
    token("first", 9),
    token("other-counter", 10, "WAITING", "counter-b"),
    token("later", 13),
  ];
  assert.equal(estimateQueueWaitMinutes({ token: current, sessionTokens, averageHandlingMinutes: 8 }), 16);
});

test("estimate reduces time for an in-progress visitor using elapsed serving time", () => {
  const current = token("current", 11);
  const sessionTokens = [token("serving", 10, "SERVING", "counter-a", at(5))];
  assert.equal(estimateQueueWaitMinutes({
    token: current,
    sessionTokens,
    averageHandlingMinutes: 10,
    now: at(12),
  }), 13);
});

test("completed and cancelled tokens have no remaining wait", () => {
  for (const status of ["SERVING", "COMPLETED", "CANCELLED", "SKIPPED"]) {
    assert.equal(estimateQueueWaitMinutes({
      token: token("current", 10, status), sessionTokens: [], averageHandlingMinutes: 8,
    }), 0);
  }
});

test("queue ordering uses issue time and stable id ordering for ties", () => {
  assert.ok(compareQueueOrder(token("a", 10), token("b", 11)) < 0);
  assert.ok(compareQueueOrder(token("b", 10), token("a", 10)) > 0);
});

test("adaptive duration prefers counter history, then service history, then configured fallback", () => {
  const averages = new Map([["service:counter", 6], ["service:*", 9]]);
  assert.equal(getAdaptiveHandlingMinutes(averages, "service", "counter", 12), 6);
  assert.equal(getAdaptiveHandlingMinutes(averages, "service", "other", 12), 9);
  assert.equal(getAdaptiveHandlingMinutes(new Map(), "service", "other", 12), 12);
});
