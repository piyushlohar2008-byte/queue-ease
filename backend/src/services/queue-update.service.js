import prisma from "../config/prisma.js";
import { sendQueueUpdate } from "./realtime.service.js";

export async function publishQueueUpdate(sessionId, details = {}) {
  try {
    const session = await prisma.queueSession.findUnique({
      where: { id: sessionId },
      select: { serviceId: true },
    });
    if (!session) return;

    const [tokens, assignments, changedToken] = await Promise.all([
      prisma.token.findMany({
        where: {
          sessionId,
          userId: { not: null },
          status: { in: ["WAITING", "CALLED", "SERVING"] },
        },
        select: { userId: true },
      }),
      prisma.staffService.findMany({
        where: { serviceId: session.serviceId },
        select: { staffId: true },
      }),
      details.changedTokenId ? prisma.token.findUnique({
        where: { id: details.changedTokenId },
        select: { userId: true },
      }) : Promise.resolve(null),
    ]);

    const userIds = new Set([
      ...tokens.map((token) => token.userId),
      ...assignments.map((assignment) => assignment.staffId),
      changedToken?.userId,
    ].filter(Boolean));

    for (const userId of userIds) sendQueueUpdate(userId, details);
  } catch (error) {
    console.error("Queue update broadcast error:", error);
  }
}
