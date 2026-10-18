import test from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { addClient, dispatch } from "../src/services/realtime.service.js";

class SlowResponse extends EventEmitter {
  writes = [];
  blocked = true;
  destroyed = false;
  writableEnded = false;

  write(payload) {
    this.writes.push(payload);
    return !this.blocked;
  }

  destroy() {
    this.destroyed = true;
    this.emit("close");
  }
}

test("SSE delivery queues events until drain instead of writing through backpressure", () => {
  const response = new SlowResponse();
  const remove = addClient("test-user", response);

  dispatch("test-user", "ONE", { sequence: 1 });
  dispatch("test-user", "TWO", { sequence: 2 });
  assert.equal(response.writes.length, 1);

  response.blocked = false;
  response.emit("drain");
  assert.equal(response.writes.length, 2);
  assert.match(response.writes[1], /event: TWO/);
  remove();
});

test("SSE slow-client queue is bounded and disconnects stalled subscribers", () => {
  const response = new SlowResponse();
  const remove = addClient("slow-user", response);
  dispatch("slow-user", "FIRST", {});
  for (let i = 0; i < 101; i += 1) dispatch("slow-user", "UPDATE", { i });
  assert.equal(response.destroyed, true);
  remove();
});
