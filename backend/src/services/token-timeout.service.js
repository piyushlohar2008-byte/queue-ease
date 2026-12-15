import prisma from "../config/prisma.js";
import { createNotification } from "./notification.service.js";
import { publishQueueUpdate } from "./queue-update.service.js";

const TIMEOUT_REASON = "Timeout";
const BATCH_SIZE = 100;
let processing = false;

/** Atomically skip expired accepted tokens. Safe to run from multiple API instances. */
export async function processExpiredAcceptedTokens(now = new Date()) {
  if (processing) return;
  processing = true;

  try {
    const expiredTokens = await prisma.token.findMany({
      where: { status: "CALLED", arrivalDeadline: { lte: now } },
      orderBy: { arrivalDeadline: "asc" },
      take: BATCH_SIZE,
      select: { id: true, sessionId: true, userId: true, tokenNumber: true },
    });

    for (const token of expiredTokens) {
      const skipped = await prisma.$transaction(async (tx) => {
        const result = await tx.token.updateMany({
          where: { id: token.id, status: "CALLED", arrivalDeadline: { lte: now } },
          data: { status: "SKIPPED", skippedAt: now, skipReason: TIMEOUT_REASON, arrivalDeadline: null },
        });
        if (result.count !== 1) return false;

        await tx.queueEvent.create({
          data: {
            tokenId: token.id,
            eventType: "SKIPPED",
            eventTime: now,
            note: "Timeout: visitor did not reach the designated counter before the arrival deadline.",
          },
        });
        return true;
      });

      if (!skipped) continue;
      try {
        await publishQueueUpdate(token.sessionId, { reason: "QUEUE_UPDATED", changedTokenId: token.id });
      } catch (error) {
        console.error("Unable to broadcast token timeout:", error.message);
      }
      if (token.userId) {
        try {
          await createNotification({
            userId: token.userId,
            tokenId: token.id,
            type: "TOKEN_REJECTED",
            title: "Your token timed out",
            message: `Token DQ-${String(token.tokenNumber).padStart(4, "0")} was skipped. Reason: ${TIMEOUT_REASON}.`,
          });
        } catch (error) {
          console.error("Unable to notify visitor about token timeout:", error.message);
        }
      }
    }
  } catch (error) {
    console.error("Expired token processing failed:", error.message);
  } finally {
    processing = false;
  }
}

export function startTokenTimeoutWorker() {
  void processExpiredAcceptedTokens();
  const timer = setInterval(() => void processExpiredAcceptedTokens(), 1000);
  timer.unref?.();
  return timer;
}
