import prisma from "../config/prisma.js";
import { DEFAULT_TIME_ZONE } from "../config/timezone.js";
import { getOrganizationDate } from "./date.service.js";

const ACTIVE_QUEUE_STATUSES = ["WAITING", "CALLED", "SERVING"];

/**
 * Rank active counters for one service by current queue load. Staff presence
 * does not affect visitor token creation or counter recommendations.
 */
export async function getCounterLoadSnapshot({
  organizationId,
  serviceId,
  timezone = DEFAULT_TIME_ZONE,
  db = prisma,
}) {
  const [counters, session] = await Promise.all([
    db.counter.findMany({
      where: { organizationId, serviceId, status: "ACTIVE" },
      select: {
        id: true,
        label: true,
        location: true,
      },
      orderBy: { label: "asc" },
    }),
    db.queueSession.findFirst({
      where: {
        organizationId,
        serviceId,
        sessionDate: getOrganizationDate(timezone),
        status: "OPEN",
      },
      select: { id: true },
    }),
  ]);

  const tokenCounts = session
    ? await db.token.groupBy({
      by: ["counterId"],
      where: { sessionId: session.id, status: { in: ACTIVE_QUEUE_STATUSES } },
      _count: { id: true },
    })
    : [];
  const countByCounter = new Map(tokenCounts.map((item) => [item.counterId, item._count.id]));

  const counterLoads = counters.map((counter) => {
    return {
      id: counter.id,
      label: counter.label,
      location: counter.location,
      activeTokens: countByCounter.get(counter.id) || 0,
    };
  });
  const ranked = [...counterLoads].sort((first, second) => (
    first.activeTokens - second.activeTokens
    || first.label.localeCompare(second.label)
  ));
  const recommendedCounterId = ranked[0]?.id || null;

  return {
    counters: counterLoads.map((counter) => ({
      ...counter,
      recommended: counter.id === recommendedCounterId,
    })),
    recommendedCounterId,
  };
}
