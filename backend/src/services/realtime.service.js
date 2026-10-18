import { randomUUID } from "crypto";
import prisma from "../config/prisma.js";

const clients = new Map();
const sourceId = randomUUID();
const seen = new Map();
const LOOKBACK_MS = 10_000;
let lastId = 0n;
let startedAt = null;
let pollRunning = false;
let lastPollErrorAt = 0;

function dispatch(userId, eventName, data) {
  const userClients = clients.get(userId);
  if (!userClients?.size) return;

  const payload = `event: ${eventName}\ndata: ${JSON.stringify(data)}\n\n`;
  for (const client of userClients) {
    try {
      client.write(payload);
    } catch {
      userClients.delete(client);
    }
  }
  if (userClients.size === 0) clients.delete(userId);
}

/** Register a local SSE connection. */
export function addClient(userId, res) {
  if (!clients.has(userId)) clients.set(userId, new Set());
  const userClients = clients.get(userId);
  userClients.add(res);
  return () => {
    userClients.delete(res);
    if (userClients.size === 0) clients.delete(userId);
  };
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
        try { client.write(": heartbeat\n\n"); } catch { userClients.delete(client); }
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
