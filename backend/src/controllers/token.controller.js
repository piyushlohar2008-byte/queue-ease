import { Prisma } from "@prisma/client";
import prisma from "../config/prisma.js";
import { getOrganizationDate, getOrganizationPeriodRange } from "../services/date.service.js";
import { DEFAULT_TIME_ZONE } from "../config/timezone.js";
import { compareQueueOrder, DEFAULT_COUNTER_HANDLING_MINUTES, getAdaptiveHandlingMinutes, getHandlingAverages, estimateQueueWaitMinutes } from "../services/queue-estimate.service.js";
import { publishQueueUpdate } from "../services/queue-update.service.js";
import { getCounterLoadSnapshot } from "../services/counter-load.service.js";
import { createNotification } from "../services/notification.service.js";
import { getEffectiveSchedule, getScheduleStatus } from "../services/schedule.service.js";

const isValidUUID = (value) =>
  typeof value === "string" &&
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
    value
  );

const scheduleClosedMessage = (scheduleStatus) => scheduleStatus.code === "CLOSED_DATE"
  ? `This service is closed on ${scheduleStatus.date}. Please return during operating hours: ${scheduleStatus.hours}.`
  : `This service is currently closed. Please return during operating hours: ${scheduleStatus.hours}.`;

// POST /api/tokens
export const createToken = async (req, res) => {
  try {
    const { organizationId, serviceId, counterId = null } = req.body;

    if (!isValidUUID(organizationId) || !isValidUUID(serviceId) || (counterId !== null && !isValidUUID(counterId))) {
      return res.status(400).json({
        message: "Valid organizationId, serviceId, and optional counterId are required.",
      });
    }

    // Confirm that the organization and service are active
    // and that the service belongs to the selected organization.
    const service = await prisma.service.findFirst({
      where: {
        id: serviceId,
        organizationId,
        status: "ACTIVE",
        organization: {
          status: "ACTIVE",
          OR: [
            { mainOrganizationId: null },
            { mainOrganization: { is: { status: "ACTIVE" } } },
          ],
        },
      },
      include: {
        organization: {
          select: {
            id: true,
            name: true,
            timezone: true,
            settings: true,
          },
        },
      },
    });

    if (!service) {
      return res.status(404).json({
        message: "Active organization or service not found.",
      });
    }

    const counterLoad = await getCounterLoadSnapshot({
      organizationId,
      serviceId,
      timezone: service.organization.timezone,
    });
    const activeCounters = counterLoad.counters;
    if (!activeCounters.length) {
      const serviceSchedule = getScheduleStatus(getEffectiveSchedule(service.settings) || service.organization.settings?.operatingSchedule, service.organization.timezone);
      return res.status(409).json({
        code: serviceSchedule.open ? "NO_ACTIVE_COUNTERS" : serviceSchedule.code,
        message: serviceSchedule.open
          ? "No active counter is configured for this service. Please contact the organization administrator."
          : scheduleClosedMessage(serviceSchedule),
      });
    }
    const viableCounters = activeCounters.filter((counter) => {
      const scheduleStatus = getScheduleStatus(getEffectiveSchedule(service.settings, counter.id) || service.organization.settings?.operatingSchedule, service.organization.timezone);
      return scheduleStatus.open;
    });
    const assignedCounterId = counterId || viableCounters.sort((first, second) => first.activeTokens - second.activeTokens || first.label.localeCompare(second.label))[0]?.id || null;
    if (counterId && !activeCounters.some((counter) => counter.id === counterId)) {
      return res.status(400).json({ message: "Choose an active counter for the selected service." });
    }
    if (!assignedCounterId && activeCounters.length) {
      const openCounterSchedule = activeCounters.some((counter) => getScheduleStatus(getEffectiveSchedule(service.settings, counter.id) || service.organization.settings?.operatingSchedule, service.organization.timezone).open);
      const serviceSchedule = openCounterSchedule
        ? { open: true }
        : getScheduleStatus(getEffectiveSchedule(service.settings, activeCounters[0].id) || service.organization.settings?.operatingSchedule, service.organization.timezone);
      return res.status(409).json({
        code: serviceSchedule.open ? "CLOSED_HOURS" : serviceSchedule.code,
        message: scheduleClosedMessage(serviceSchedule),
      });
    }
    if (assignedCounterId) {
      const scheduleStatus = getScheduleStatus(getEffectiveSchedule(service.settings, assignedCounterId) || service.organization.settings?.operatingSchedule, service.organization.timezone);
      if (!scheduleStatus.open) {
        return res.status(409).json({ code: scheduleStatus.code, message: scheduleClosedMessage(scheduleStatus) });
      }
    }

    const sessionDate = getOrganizationDate(
      service.organization.timezone
    );

    // Use a transaction so simultaneous requests cannot receive
    // the same sequence number within a queue session.
    let createdToken;

    for (let attempt = 1; attempt <= 3; attempt += 1) {
      try {
        createdToken = await prisma.$transaction(
          async (tx) => {
            const session = await tx.queueSession.upsert({
              where: {
                serviceId_sessionDate: {
                  serviceId,
                  sessionDate,
                },
              },
              update: {},
              create: {
                organizationId,
                serviceId,
                sessionDate,
                status: "OPEN",
                tokenSequence: 0,
                updatedAt: new Date(),
              },
            });

            if (session.status !== "OPEN") {
              const error = new Error(
                "The queue session is closed for today."
              );

              error.statusCode = 409;

              throw error;
            }

            const existingActiveToken = await tx.token.findFirst({
              where: {
                userId: req.user.id,
                sessionId: session.id,
                status: { in: ["WAITING", "CALLED", "SERVING"] },
              },
              select: { id: true },
            });

            if (existingActiveToken) {
              const error = new Error("You already have an active token for this service today.");
              error.statusCode = 409;
              throw error;
            }

            const updatedSession =
              await tx.queueSession.update({
                where: {
                  id: session.id,
                },
                data: {
                  tokenSequence: {
                    increment: 1,
                  },
                },
                select: {
                  tokenSequence: true,
                },
              });

            const issuedAt = new Date();
            const token = await tx.token.create({
              data: {
                sessionId: session.id,
                counterId: assignedCounterId,
                userId: req.user.id,
                tokenNumber: String(
                  updatedSession.tokenSequence
                ),
                status: "WAITING",
                issuedAt,
                queueOrderAt: issuedAt,
                updatedAt: new Date(),
              },
            });

            await tx.queueEvent.create({
              data: {
                tokenId: token.id,
                actorUserId: req.user.id,
                eventType: "TOKEN_ISSUED",
                eventTime: new Date(),
                note: "Token issued through the visitor portal.",
              },
            });

            return token;
          },
          {
            isolationLevel:
              Prisma.TransactionIsolationLevel.Serializable,
          }
        );

        break;
      } catch (error) {
        const canRetry =
          error.code === "P2034" ||
          error.code === "P2002";

        if (!canRetry || attempt === 3) {
          throw error;
        }
      }
    }

    const averages = await getHandlingAverages([service.id]);
    const sessionTokens = await prisma.token.findMany({
      where: { sessionId: createdToken.sessionId },
      select: { id: true, counterId: true, status: true, issuedAt: true, servingAt: true, arrivalDeadline: true },
    });
    const initialWait = estimateQueueWaitMinutes({
      token: createdToken,
      sessionTokens,
      averageHandlingMinutes: getAdaptiveHandlingMinutes(averages, service.id, createdToken.counterId, DEFAULT_COUNTER_HANDLING_MINUTES),
    });
    await createNotification({
      userId: req.user.id,
      tokenId: createdToken.id,
      type: "TOKEN_ISSUED",
      title: "Your queue token is confirmed",
      message: `Token DQ-${String(createdToken.tokenNumber).padStart(4, "0")} is waiting${createdToken.counterId ? " at your selected counter" : ""}. Live estimate: ${initialWait} min.`,
    });
    await publishQueueUpdate(createdToken.sessionId, { reason: "QUEUE_UPDATED", changedTokenId: createdToken.id });

    return res.status(201).json({
      message: "Token generated successfully.",
      token: {
        id: createdToken.id,
        tokenNumber: `DQ-${String(
          createdToken.tokenNumber
        ).padStart(4, "0")}`,
        organizationId: service.organization.id,
        organizationName: service.organization.name,
        serviceId: service.id,
        serviceName: service.name,
        counter: activeCounters.find((counter) => counter.id === createdToken.counterId) ?? null,
        counterWasRecommended: !counterId && Boolean(createdToken.counterId),
        estimatedWait: initialWait,
        status: "Waiting",
        createdAt: createdToken.issuedAt,
      },
    });
  } catch (error) {
    console.error("Create token error:", error);

    if (error.statusCode) {
      return res.status(error.statusCode).json({
        message: error.message,
      });
    }

    return res.status(500).json({
      message: "Unable to generate token.",
    });
  }
};

// GET /api/tokens/my
export const getMyTokens = async (req, res) => {
  try {
    const tokens = await prisma.token.findMany({
      where: {
        userId: req.user.id,
        status: { in: ["WAITING", "CALLED", "SERVING"] },
      },

      include: {
        counter: { select: { id: true, label: true, location: true } },
        session: {
          include: {
            organization: {
              include: {
                mainOrganization: true,
              },
            },

            // IMPORTANT:
            // Prisma relation is `service`, not `Service`.
            service: true,

            tokens: {
              orderBy: [{ queueOrderAt: "asc" }, { id: "asc" }],

              select: {
                id: true,
                counterId: true,
                status: true,
                issuedAt: true,
                requeuedAt: true,
                queueOrderAt: true,
                servingAt: true,
                arrivalDeadline: true,
                completedAt: true,
              },
            },
          },
        },
      },

      orderBy: {
        issuedAt: "desc",
      },
    });

    const serviceIds = [...new Set(tokens.map((token) => token.session.serviceId))];
    const averages = await getHandlingAverages(serviceIds);

    const formattedTokens = tokens.map((token) => {
      const sessionTokens =
        token.session.tokens;

      // Tokens currently ahead of this visitor's token.
      const peopleAhead =
        sessionTokens.filter(
          (queueToken) =>
            (!token.counterId || !queueToken.counterId || queueToken.counterId === token.counterId) &&
            compareQueueOrder(queueToken, token) < 0 &&
            [
              "WAITING",
              "CALLED",
              "SERVING",
            ].includes(queueToken.status)
        ).length;

      // Current position among active queue tokens.
      const activeQueueTokens =
        sessionTokens.filter((queueToken) =>
          (!token.counterId || !queueToken.counterId || queueToken.counterId === token.counterId) &&
          ["WAITING", "CALLED", "SERVING"].includes(queueToken.status)
        );

      const queuePosition =
        activeQueueTokens.findIndex(
          (queueToken) =>
            queueToken.id === token.id
        ) + 1;

      // Total currently waiting.
      const totalWaiting =
        sessionTokens.filter(
          (queueToken) =>
            (!token.counterId || !queueToken.counterId || queueToken.counterId === token.counterId) &&
            queueToken.status === "WAITING"
        ).length;

      // Total completed tokens in this queue session.
      const totalCompleted =
        sessionTokens.filter(
          (queueToken) =>
            queueToken.status === "COMPLETED"
        ).length;

      return {
        id: token.id,

        tokenNumber: `DQ-${String(
          token.tokenNumber
        ).padStart(4, "0")}`,

        organizationId:
          token.session.organizationId,

        organizationName:
          token.session.organization.name,

        mainOrganizationId:
          token.session.organization
            .mainOrganizationId,

        mainOrganizationName:
          token.session.organization
            .mainOrganization?.name ?? null,

        serviceId:
          token.session.serviceId,

        // FIXED: service instead of Service
        serviceName:
          token.session.service.name,

        counter: token.counter,

        // FIXED: service instead of Service
        estimatedWait: estimateQueueWaitMinutes({
          token,
          sessionTokens,
          averageHandlingMinutes: getAdaptiveHandlingMinutes(
            averages,
            token.session.serviceId,
            token.counterId,
            DEFAULT_COUNTER_HANDLING_MINUTES,
          ),
        }),

        arrivalDeadline: token.arrivalDeadline,
        skipReason: token.skipReason,

        status:
          token.status.charAt(0) +
          token.status
            .slice(1)
            .toLowerCase(),

        queuePosition:
          queuePosition > 0
            ? queuePosition
            : null,

        peopleAhead,

        totalWaiting,

        totalCompleted,

        createdAt: token.issuedAt,
      };
    });

    return res.status(200).json({
      success: true,
      count: formattedTokens.length,
      tokens: formattedTokens,
    });
  } catch (error) {
    console.error(
      "Get my tokens error:",
      error
    );

    return res.status(500).json({
      success: false,
      message:
        "Unable to retrieve your tokens.",
    });
  }
};

// GET /api/tokens/my/history?month=YYYY-MM&timezone=...
export const getMyTokenHistory = async (req, res) => {
  try {
    const timezone = typeof req.query.timezone === "string" && req.query.timezone.trim()
      ? req.query.timezone.trim()
      : DEFAULT_TIME_ZONE;
    let periodRange;
    try {
      periodRange = getOrganizationPeriodRange(timezone, req.query.month || null);
    } catch {
      return res.status(400).json({ success: false, message: "Choose a valid history month and time zone." });
    }

    const [tokens, allTokenDates] = await Promise.all([
      prisma.token.findMany({
        where: {
          userId: req.user.id,
          issuedAt: { gte: periodRange.start, lt: periodRange.end },
        },
        include: {
          counter: { select: { id: true, label: true, location: true } },
          session: {
            select: {
              organization: { select: { name: true } },
              service: { select: { name: true } },
            },
          },
        },
        orderBy: [{ issuedAt: "desc" }, { id: "desc" }],
      }),
      prisma.token.findMany({
        where: { userId: req.user.id },
        select: { issuedAt: true },
        orderBy: { issuedAt: "desc" },
      }),
    ]);

    const monthFormatter = new Intl.DateTimeFormat("en-CA", {
      timeZone: timezone,
      year: "numeric",
      month: "2-digit",
    });
    const monthForDate = (date) => {
      const parts = Object.fromEntries(monthFormatter.formatToParts(date).map(({ type, value }) => [type, value]));
      return `${parts.year}-${parts.month}`;
    };
    const availableMonths = [...new Set([
      monthForDate(new Date()),
      ...allTokenDates.map(({ issuedAt }) => monthForDate(issuedAt)),
    ])].sort((first, second) => second.localeCompare(first));

    const history = tokens.map((token) => ({
      id: token.id,
      tokenNumber: `DQ-${String(token.tokenNumber).padStart(4, "0")}`,
      organizationName: token.session.organization.name,
      serviceName: token.session.service.name,
      counter: token.counter,
      status: token.status.charAt(0) + token.status.slice(1).toLowerCase(),
      createdAt: token.issuedAt,
      calledAt: token.calledAt,
      arrivalDeadline: token.arrivalDeadline,
      servingAt: token.servingAt,
      completedAt: token.completedAt,
      skippedAt: token.skippedAt,
      cancelledAt: token.cancelledAt,
      skipReason: token.skipReason,
    }));

    return res.status(200).json({
      success: true,
      period: periodRange.period,
      timezone,
      availableMonths,
      metrics: {
        total: history.length,
        completed: history.filter((token) => token.status === "Completed").length,
        skipped: history.filter((token) => token.status === "Skipped").length,
        cancelled: history.filter((token) => token.status === "Cancelled").length,
        active: history.filter((token) => ["Waiting", "Called", "Serving"].includes(token.status)).length,
      },
      history,
    });
  } catch (error) {
    console.error("Get visitor token history error:", error);
    return res.status(500).json({ success: false, message: "Unable to retrieve your token history." });
  }
};

// DELETE /api/tokens/:tokenId
export const cancelToken = async (
  req,
  res
) => {
  try {
    const { tokenId } = req.params;
    const userId = req.user.id;

    if (!isValidUUID(tokenId)) {
      return res.status(400).json({
        success: false,
        message:
          "A valid token ID is required.",
      });
    }

    const result =
      await prisma.$transaction(
        async (tx) => {
          const token =
            await tx.token.findFirst({
              where: {
                id: tokenId,
                userId,
                status: "WAITING",
              },
            });

          if (!token) {
            return null;
          }

          const updateResult =
            await tx.token.updateMany({
              where: {
                id: tokenId,
                userId,
                status: "WAITING",
              },

              data: {
                status: "CANCELLED",
              },
            });

          // Protect against the token being
          // changed by another request.
          if (updateResult.count === 0) {
            return null;
          }

          await tx.queueEvent.create({
            data: {
              tokenId,
              actorUserId: userId,
              eventType: "TOKEN_CANCELLED",
              eventTime: new Date(),
              note:
                "Token cancelled by the visitor.",
            },
          });

          return { sessionId: token.sessionId };
        }
      );

    if (!result) {
      return res.status(404).json({
        success: false,
        message:
          "Token not found, does not belong to you, or is no longer waiting.",
      });
    }

    await publishQueueUpdate(result.sessionId, { reason: "QUEUE_UPDATED", changedTokenId: tokenId });

    return res.status(200).json({
      success: true,
      message:
        "Token cancelled successfully.",

      token: {
        id: tokenId,
        status: "Cancelled",
      },
    });
  } catch (error) {
    console.error(
      "Cancel token error:",
      error
    );

    return res.status(500).json({
      success: false,
      message:
        "Unable to cancel token.",
    });
  }
};
