import prisma from "../config/prisma.js";
import { getOrganizationDate } from "./date.service.js";
import { createNotification } from "./notification.service.js";
import { DEFAULT_COUNTER_HANDLING_MINUTES, getHandlingAverages } from "./queue-estimate.service.js";

let evaluating = false;
const ALERT_COOLDOWN_DEFAULT_MINUTES = 30;

async function raiseOrRefreshAlert({ organization, service, key, type, message, cooldownMinutes }) {
  const now = new Date();
  const alert = await prisma.operationalAlert.upsert({
    where: { organizationId_alertKey: { organizationId: organization.id, alertKey: key } },
    create: { organizationId: organization.id, serviceId: service.id, alertKey: key, type, message, firstSeenAt: now, lastSeenAt: now },
    update: { serviceId: service.id, type, message, status: "OPEN", lastSeenAt: now, resolvedAt: null, occurrenceCount: { increment: 1 } },
  });
  const cutoff = new Date(now.getTime() - cooldownMinutes * 60_000);
  const shouldNotify = !alert.lastNotifiedAt || alert.lastNotifiedAt < cutoff;
  if (!shouldNotify) return;

  const claimed = await prisma.operationalAlert.updateMany({
    where: { id: alert.id, status: "OPEN", OR: [{ lastNotifiedAt: null }, { lastNotifiedAt: { lt: cutoff } }] },
    data: { lastNotifiedAt: now },
  });
  if (!claimed.count) return;

  const recipients = await prisma.user.findMany({
    where: {
      organizationId: organization.id,
      status: "ACTIVE",
      OR: [
        { role: "ORGANIZATION_ADMIN" },
        { role: "STAFF", staffAssignments: { some: { serviceId: service.id } } },
      ],
    },
    select: { id: true },
  });
  await Promise.allSettled(recipients.map(({ id }) => createNotification({
    userId: id,
    type: "SERVICE_ALERT",
    title: type === "STAFF_COVERAGE" ? "Service needs staff coverage" : "Queue wait is above target",
    message: `${service.name}: ${message}`,
  })));
}

export async function evaluateOperationalAlerts() {
  if (evaluating) return;
  evaluating = true;
  try {
    const organizations = await prisma.organization.findMany({
      where: { status: "ACTIVE" },
      select: { id: true, timezone: true, settings: true, services: { where: { status: "ACTIVE" }, select: { id: true, name: true, staffAssignments: { where: { staff: { status: "ACTIVE", availability: "ONLINE" } }, select: { id: true } } } } },
    });
    const now = new Date();
    for (const organization of organizations) {
      const thresholds = { enabled: true, maxWaitingTokens: 15, maxWaitMinutes: 30, cooldownMinutes: ALERT_COOLDOWN_DEFAULT_MINUTES, ...(organization.settings?.alertThresholds || {}) };
      if (!thresholds.enabled) {
        await prisma.operationalAlert.updateMany({ where: { organizationId: organization.id, status: "OPEN" }, data: { status: "RESOLVED", resolvedAt: now } });
        continue;
      }
      const activeKeys = new Set();
      const sessionDate = getOrganizationDate(organization.timezone);
      for (const service of organization.services) {
        const session = await prisma.queueSession.findFirst({ where: { organizationId: organization.id, serviceId: service.id, sessionDate, status: "OPEN" }, select: { id: true } });
        const waitingTokens = session ? await prisma.token.findMany({ where: { sessionId: session.id, status: { in: ["WAITING", "CALLED", "SERVING"] } }, select: { id: true, status: true, counterId: true, servingAt: true, arrivalDeadline: true } }) : [];
        const waitingCount = waitingTokens.filter((token) => token.status === "WAITING").length;
        const handlingAverages = await getHandlingAverages([service.id]);
        const estimatedMinutes = waitingTokens.reduce((total, token) => {
          const handlingMinutes = (token.counterId && handlingAverages.get(`${service.id}:${token.counterId}`)) || DEFAULT_COUNTER_HANDLING_MINUTES;
          const arrivalMinutes = token.status === "CALLED" && token.arrivalDeadline ? Math.max(0, (token.arrivalDeadline.getTime() - now.getTime()) / 60_000) : 0;
          return total + handlingMinutes + arrivalMinutes;
        }, 0);
        const candidates = [];
        if (waitingCount >= thresholds.maxWaitingTokens) candidates.push({ key: `QUEUE_BACKLOG:${service.id}`, type: "QUEUE_BACKLOG", message: `${waitingCount} visitors are waiting (alert threshold ${thresholds.maxWaitingTokens}).` });
        if (waitingCount > 0 && estimatedMinutes >= thresholds.maxWaitMinutes) candidates.push({ key: `WAIT_TIME:${service.id}`, type: "WAIT_TIME", message: `Estimated wait is about ${estimatedMinutes} minutes (alert threshold ${thresholds.maxWaitMinutes} minutes).` });
        if (waitingTokens.length > 0 && service.staffAssignments.length === 0) candidates.push({ key: `STAFF_COVERAGE:${service.id}`, type: "STAFF_COVERAGE", message: "No assigned staff member is currently online." });
        for (const candidate of candidates) {
          activeKeys.add(candidate.key);
          await raiseOrRefreshAlert({ organization, service, ...candidate, cooldownMinutes: thresholds.cooldownMinutes });
        }
      }
      const openAlerts = await prisma.operationalAlert.findMany({ where: { organizationId: organization.id, status: "OPEN" }, select: { id: true, alertKey: true } });
      const resolvedIds = openAlerts.filter((alert) => !activeKeys.has(alert.alertKey)).map((alert) => alert.id);
      if (resolvedIds.length) await prisma.operationalAlert.updateMany({ where: { id: { in: resolvedIds }, status: "OPEN" }, data: { status: "RESOLVED", resolvedAt: now } });
    }
  } catch (error) {
    console.error("Operational alert evaluation failed:", error.message);
  } finally {
    evaluating = false;
  }
}

export function startOperationalAlertWorker() {
  void evaluateOperationalAlerts();
  const timer = setInterval(() => void evaluateOperationalAlerts(), 60_000);
  timer.unref?.();
  return timer;
}
