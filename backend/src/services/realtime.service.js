import { randomUUID } from "crypto";
import prisma from "../config/prisma.js";

const clients = new Map();
const clientStates = new WeakMap();
const sourceId = randomUUID();
const seen = new Map();
const LOOKBACK_MS = 10_000;
const MAX_PENDING_SSE_EVENTS = 100;
let lastId = 0n;
let startedAt = null;
let pollRunning = false;
let lastPollErrorAt = 0;

function removeClient(userId, res) {
  const userClients = clients.get(userId);
  userClients?.delete(res);
  if (userClients?.size === 0) clients.delete(userId);
}

function disconnectSlowClient(res, state) {
  if (state.closed) return;
  state.closed = true;
  state.pending.length = 0;
  removeClient(state.userId, res);
  if (!res.destroyed && !res.writableEnded) res.destroy?.();
}

function flushPending(res, state) {
  if (state.closed || res.destroyed || res.writableEnded) {
    disconnectSlowClient(res, state);
    return;
  }
  state.blocked = false;
  while (state.pending.length) {
    const payload = state.pending.shift();
    try {
      if (!res.write(payload)) {
        state.blocked = true;
        return;
      }
    } catch {
      disconnectSlowClient(res, state);
      return;
    }
  }
}

function writeClientPayload(res, payload) {
  const state = clientStates.get(res);
  if (!state || state.closed || res.destroyed || res.writableEnded) return;
  if (state.blocked) {
    // Heartbeats do not carry state and may be dropped while a client drains.
    if (payload.startsWith(":")) return;
    if (state.pending.length >= MAX_PENDING_SSE_EVENTS) {
      disconnectSlowClient(res, state);
      return;
    }
    state.pending.push(payload);
    return;
  }
  try {
    if (!res.write(payload)) state.blocked = true;
  } catch {
    disconnectSlowClient(res, state);
  }
}

export function dispatch(userId, eventName, data) {
  const userClients = clients.get(userId);
  if (!userClients?.size) return;

  const payload = `event: ${eventName}\ndata: ${JSON.stringify(data)}\n\n`;
  for (const client of [...userClients]) writeClientPayload(client, payload);
}

/** Register a local SSE connection. */
export function addClient(userId, res) {
  if (!clients.has(userId)) clients.set(userId, new Set());
  const userClients = clients.get(userId);
  userClients.add(res);
  const state = { userId, blocked: false, closed: false, pending: [] };
  clientStates.set(res, state);
  res.on?.("drain", () => flushPending(res, state));
  res.on?.("close", () => disconnectSlowClient(res, state));
  res.on?.("error", () => disconnectSlowClient(res, state));
  return () => {
    state.closed = true;
    state.pending.length = 0;
    removeClient(userId, res);
  };
}

/** Write the initial SSE event through the same bounded backpressure path. */
export function sendClientEvent(res, eventName, data = {}) {
  writeClientPayload(res, `event: ${eventName}\ndata: ${JSON.stringify(data)}\n\n`);
}

/** Persist an event so every API process can deliver it to its local clients. */
export function sendToUser(userId, eventName, data = {}) {
  if (!userId || !eventName) return;
  // Preserve low latency for connections on this process.
  dispatch(userId, eventName, data);

  void prisma.realtimeMessage.create({
    data: { sourceId, userId, eventName, data: JSON.parse(JSON.stringify(data)) },
    select: { id: true },
  }).catch((error) => {
    console.error("Unable to publish shared realtime event:", error.message);
  });
}

export function sendQueueUpdate(userId, data = {}) {
  sendToUser(userId, "QUEUE_UPDATED", data);
}

async function pollSharedEvents() {
  if (!startedAt || pollRunning) return;
  pollRunning = true;
  try {
    const recentCutoff = new Date(Date.now() - LOOKBACK_MS);
    const messages = await prisma.realtimeMessage.findMany({
      where: {
        OR: [
          { id: { gt: lastId } },
          { createdAt: { gte: recentCutoff } },
        ],
      },
      orderBy: { id: "asc" },
      take: 1000,
    });

    for (const message of messages) {
      if (message.id > lastId) lastId = message.id;
      const id = message.id.toString();
      if (seen.has(id)) continue;
      seen.set(id, Date.now());
      if (message.sourceId !== sourceId) dispatch(message.userId, message.eventName, message.data);
    }

    const expireBefore = Date.now() - LOOKBACK_MS * 2;
    for (const [id, at] of seen) if (at < expireBefore) seen.delete(id);
  } catch (error) {
    if (Date.now() - lastPollErrorAt > 60_000) {
      console.error("Shared realtime polling error:", error.message);
      lastPollErrorAt = Date.now();
    }
  } finally {
    pollRunning = false;
  }
}

/** Start cross-process delivery after database migrations have been applied. */
export async function startRealtimeBus() {
  startedAt = new Date();
  const latest = await prisma.realtimeMessage.aggregate({ _max: { id: true } });
  lastId = latest._max.id ?? 0n;
  const pollTimer = setInterval(() => void pollSharedEvents(), 1000);
  const heartbeatTimer = setInterval(() => {
    for (const userClients of clients.values()) {
      for (const client of userClients) {
        writeClientPayload(client, ": heartbeat\n\n");
      }
    }
    for (const [userId, userClients] of clients) if (userClients.size === 0) clients.delete(userId);
  }, 25_000);
  pollTimer.unref?.();
  heartbeatTimer.unref?.();
  return () => { clearInterval(pollTimer); clearInterval(heartbeatTimer); };
}

export async function cleanupRealtimeMessages() {
  try {
    await prisma.realtimeMessage.deleteMany({
      where: { createdAt: { lt: new Date(Date.now() - 10 * 60 * 1000) } },
    });
  } catch (error) {
    console.error("Realtime event cleanup error:", error.message);
  }
}
