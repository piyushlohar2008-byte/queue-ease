import prisma from "../config/prisma.js";

export const DEFAULT_COUNTER_HANDLING_MINUTES = 5;

const averageOf = (rows) => {
  if (!rows.length) return null;
  const recentDurations = rows.slice(0, 20)
    .map((row) => Math.max(0, (row.completedAt.getTime() - row.servingAt.getTime()) / 60000))
    .sort((first, second) => first - second);
  const trimmedDurations = recentDurations.length >= 5
    ? recentDurations.slice(1, -1)
    : recentDurations;
  const minutes = trimmedDurations.reduce((sum, duration) => sum + duration, 0) / trimmedDurations.length;
  return Math.max(0.5, minutes);
};

export async function getHandlingAverages(serviceIds) {
  const ids = [...new Set(serviceIds.filter(Boolean))];
  if (!ids.length) return new Map();
  const history = await prisma.token.findMany({
    where: {
      status: "COMPLETED",
      servingAt: { not: null },
      completedAt: { not: null },
      session: { serviceId: { in: ids } },
    },
    orderBy: { completedAt: "desc" },
    take: 1000,
    select: {
      counterId: true,
      servingAt: true,
      completedAt: true,
      session: { select: { serviceId: true } },
    },
  });

  const perCounter = new Map();
  for (const token of history) {
    const serviceId = token.session.serviceId;
    if (token.counterId) {
      const key = `${serviceId}:${token.counterId}`;
      const counterRows = perCounter.get(key) || [];
      counterRows.push(token);
      perCounter.set(key, counterRows);
    }
  }

  const averages = new Map();
  for (const [key, rows] of perCounter) averages.set(key, averageOf(rows));
  return averages;
}

export function getAdaptiveHandlingMinutes(averages, serviceId, counterId, fallback = 0) {
  const average = counterId ? averages.get(`${serviceId}:${counterId}`) : null;
  return average ?? Math.max(0, Number(fallback) || 0);
}

export function compareQueueOrder(first, second) {
  const firstOrder = (first.queueOrderAt || first.requeuedAt || first.issuedAt).getTime();
  const secondOrder = (second.queueOrderAt || second.requeuedAt || second.issuedAt).getTime();
  const timeDifference = firstOrder - secondOrder;
  return timeDifference || String(first.id).localeCompare(String(second.id));
}

export function estimateQueueWaitMinutes({ token, sessionTokens, averageHandlingMinutes, now = new Date() }) {
  if (["SERVING", "COMPLETED", "CANCELLED", "SKIPPED"].includes(token.status)) return 0;
  const duration = Math.max(0, Number(averageHandlingMinutes) || 0);
  const belongsToQueue = (candidate) => (
    (!token.counterId || !candidate.counterId || candidate.counterId === token.counterId)
    && ["WAITING", "CALLED", "SERVING"].includes(candidate.status)
  );
  const earlierTokens = sessionTokens.filter((candidate) => (
    belongsToQueue(candidate)
    && candidate.id !== token.id
    && compareQueueOrder(candidate, token) < 0
  ));
  // Show the expected time through this visitor's own service, not just the
  // time until staff is free. This keeps the initial estimate consistent with
  // the per-visitor handling time shown before token creation.
  const remainingArrivalMinutes = (candidate) => candidate.arrivalDeadline
    ? Math.max(0, (candidate.arrivalDeadline.getTime() - now.getTime()) / 60000)
    : 0;
  const ownArrivalMinutes = token.status === "CALLED" ? remainingArrivalMinutes(token) : 0;
  const wait = duration + ownArrivalMinutes + earlierTokens.reduce((minutes, candidate) => {
    if (candidate.status === "CALLED") return minutes + duration + remainingArrivalMinutes(candidate);
    if (candidate.status !== "SERVING" || !candidate.servingAt) return minutes + duration;
    const elapsed = Math.max(0, (now.getTime() - candidate.servingAt.getTime()) / 60000);
    return minutes + Math.max(0, duration - elapsed);
  }, 0);
  return Math.max(0, Math.ceil(wait));
}
