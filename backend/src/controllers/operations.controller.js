import prisma from "../config/prisma.js";
import { getOrganizationDate, getOrganizationPeriodRange } from "../services/date.service.js";
import { writeAuditLog } from "../services/audit.service.js";
import { createNotification } from "../services/notification.service.js";
import { publishQueueUpdate } from "../services/queue-update.service.js";
import { normalizeSchedule } from "../services/schedule.service.js";

const organizationIdFor = (req) => req.user.organizationId;

export async function getAdminSettings(req, res) {
  try {
    const organization = await prisma.organization.findUnique({
      where: { id: organizationIdFor(req) },
      select: { id: true, name: true, timezone: true, settings: true },
    });
    if (!organization) return res.status(404).json({ success: false, message: "Organization not found." });
    const settings = organization.settings && typeof organization.settings === "object" ? organization.settings : {};
    return res.json({ success: true, organization: { id: organization.id, name: organization.name, timezone: organization.timezone }, settings: {
      operatingSchedule: settings.operatingSchedule || null,
      alertThresholds: { enabled: true, maxWaitingTokens: 15, maxWaitMinutes: 30, cooldownMinutes: 30, ...(settings.alertThresholds || {}) },
    } });
  } catch (error) {
    console.error("Get organization settings error:", error);
    return res.status(500).json({ success: false, message: "Unable to load organization settings." });
  }
}

export async function updateAdminSettings(req, res) {
  try {
    const { timezone, operatingSchedule, alertThresholds } = req.body || {};
    const organizationId = organizationIdFor(req);
    const existing = await prisma.organization.findUnique({ where: { id: organizationId }, select: { timezone: true, settings: true } });
    if (!existing) return res.status(404).json({ success: false, message: "Organization not found." });
    let nextTimezone = existing.timezone;
    if (timezone !== undefined) {
      if (typeof timezone !== "string" || timezone.length > 80) return res.status(400).json({ success: false, message: "Choose a valid organization time zone." });
      try { new Intl.DateTimeFormat("en", { timeZone: timezone }).format(new Date()); }
      catch { return res.status(400).json({ success: false, message: "Choose a valid organization time zone." }); }
      nextTimezone = timezone;
    }
    const previous = existing.settings && typeof existing.settings === "object" ? existing.settings : {};
    const nextSettings = { ...previous };
    if (operatingSchedule !== undefined) {
      try { nextSettings.operatingSchedule = normalizeSchedule(operatingSchedule, { required: true }); }
      catch (error) { return res.status(400).json({ success: false, message: error.message }); }
    }
    if (alertThresholds !== undefined) {
      if (!alertThresholds || typeof alertThresholds !== "object" || Array.isArray(alertThresholds)) return res.status(400).json({ success: false, message: "Alert settings must be a valid object." });
      const current = { enabled: true, maxWaitingTokens: 15, maxWaitMinutes: 30, cooldownMinutes: 30, ...(previous.alertThresholds || {}) };
      const next = { ...current };
      if (typeof alertThresholds.enabled === "boolean") next.enabled = alertThresholds.enabled;
      for (const field of ["maxWaitingTokens", "maxWaitMinutes"]) {
        if (alertThresholds[field] !== undefined) {
          const value = Number(alertThresholds[field]);
          if (!Number.isInteger(value) || value < 1 || value > 500) return res.status(400).json({ success: false, message: `${field} must be a whole number from 1 to 500.` });
          next[field] = value;
        }
      }
      if (alertThresholds.cooldownMinutes !== undefined) {
        const value = Number(alertThresholds.cooldownMinutes);
        if (!Number.isInteger(value) || value < 5 || value > 1440) return res.status(400).json({ success: false, message: "Alert cooldown must be from 5 minutes to 24 hours." });
        next.cooldownMinutes = value;
      }
      nextSettings.alertThresholds = next;
    }
    const updated = await prisma.organization.update({ where: { id: organizationId }, data: { timezone: nextTimezone, settings: nextSettings }, select: { timezone: true, settings: true } });
    await writeAuditLog({ actor: req.user, organizationId, action: "ORGANIZATION_SETTINGS_UPDATED", entityType: "ORGANIZATION", entityId: organizationId, details: { timezone: updated.timezone, operatingScheduleChanged: operatingSchedule !== undefined, alertThresholds: updated.settings?.alertThresholds } });
    return res.json({ success: true, organization: { timezone: updated.timezone }, settings: updated.settings });
  } catch (error) {
    console.error("Update organization settings error:", error);
    return res.status(500).json({ success: false, message: "Unable to save organization settings." });
  }
}

export async function getAdminReports(req, res) {
  try {
    const organizationId = organizationIdFor(req);
    const organization = await prisma.organization.findUnique({ where: { id: organizationId }, select: { timezone: true } });
    const period = getOrganizationPeriodRange(organization?.timezone, req.query.month || null);
    const serviceId = typeof req.query.serviceId === "string" ? req.query.serviceId : "";
    const where = { session: { organizationId, ...(serviceId ? { serviceId } : {}) }, issuedAt: { gte: period.start, lt: period.end } };
    const [staffShifts, handovers] = await Promise.all([
      prisma.staffShift.count({ where: { organizationId, ...(serviceId ? { serviceId } : {}), startedAt: { gte: period.start, lt: period.end } } }),
      prisma.staffHandover.count({ where: { organizationId, ...(serviceId ? { serviceId } : {}), createdAt: { gte: period.start, lt: period.end } } }),
    ]);
    const serviceRows = new Map();
    const counterRows = new Map();
    const totals = { total: 0, waiting: 0, called: 0, serving: 0, completed: 0, skipped: 0, cancelled: 0, waitTotal: 0, waitCount: 0, serviceTotal: 0, serviceCount: 0, noShowCount: 0 };
    const addToken = (rows, key, name, token) => {
      const row = rows.get(key) || { id: key, name, total: 0, completed: 0, skipped: 0, waiting: 0, _waitTotal: 0, _waitCount: 0, _serviceTotal: 0, _serviceCount: 0 };
      row.total += 1;
      if (token.status === "COMPLETED") row.completed += 1;
      if (token.status === "SKIPPED") row.skipped += 1;
      if (["WAITING", "CALLED", "SERVING"].includes(token.status)) row.waiting += 1;
      if (token.servingAt) { row._waitTotal += Math.max(0, (token.servingAt - token.issuedAt) / 60000); row._waitCount += 1; }
      if (token.servingAt && token.completedAt) { row._serviceTotal += Math.max(0, (token.completedAt - token.servingAt) / 60000); row._serviceCount += 1; }
      rows.set(key, row);
    };
    const pageSize = 1000;
    let cursor;
    while (true) {
      const page = await prisma.token.findMany({
        where,
        select: { id: true, status: true, issuedAt: true, servingAt: true, completedAt: true, skipReason: true, counter: { select: { id: true, label: true } }, session: { select: { service: { select: { id: true, name: true } } } } },
        orderBy: { id: "asc" },
        take: pageSize,
        ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      });
      for (const token of page) {
        totals.total += 1;
        totals[token.status.toLowerCase()] = (totals[token.status.toLowerCase()] || 0) + 1;
        if (token.status === "SKIPPED" && token.skipReason === "Timeout") totals.noShowCount += 1;
        if (token.servingAt) { totals.waitTotal += Math.max(0, (token.servingAt - token.issuedAt) / 60000); totals.waitCount += 1; }
        if (token.servingAt && token.completedAt) { totals.serviceTotal += Math.max(0, (token.completedAt - token.servingAt) / 60000); totals.serviceCount += 1; }
        addToken(serviceRows, token.session.service.id, token.session.service.name, token);
        addToken(counterRows, token.counter?.id || "unassigned", token.counter?.label || "Unassigned", token);
      }
      if (page.length < pageSize) break;
      cursor = page[page.length - 1].id;
    }
    const finishRows = (rows) => [...rows.values()].map(({ _waitTotal, _waitCount, _serviceTotal, _serviceCount, ...row }) => ({ ...row, averageWaitMinutes: _waitCount ? Math.round(_waitTotal / _waitCount) : null, averageServiceMinutes: _serviceCount ? Math.round(_serviceTotal / _serviceCount) : null })).sort((a, b) => b.total - a.total);
    return res.json({ success: true, period: period.period, timezone: organization?.timezone, metrics: {
      total: totals.total, waiting: totals.waiting, called: totals.called, serving: totals.serving, completed: totals.completed, skipped: totals.skipped, cancelled: totals.cancelled,
      staffShifts,
      handovers,
      averageWaitMinutes: totals.waitCount ? Math.round(totals.waitTotal / totals.waitCount) : null,
      averageServiceMinutes: totals.serviceCount ? Math.round(totals.serviceTotal / totals.serviceCount) : null,
      noShowCount: totals.noShowCount,
    }, services: finishRows(serviceRows), counters: finishRows(counterRows) });
  } catch (error) {
    console.error("Organization reports error:", error);
    return res.status(400).json({ success: false, message: "Unable to load reports for that month." });
  }
}

export async function recoverAdminToken(req, res) {
  try {
    const organizationId = organizationIdFor(req);
    const reason = typeof req.body?.reason === "string" ? req.body.reason.trim() : "";
    if (reason.length < 3 || reason.length > 300) return res.status(400).json({ success: false, message: "Enter a recovery reason between 3 and 300 characters." });
    const result = await prisma.$transaction(async (tx) => {
      const token = await tx.token.findFirst({ where: { id: req.params.tokenId, session: { organizationId }, status: { in: ["COMPLETED", "SKIPPED"] } }, include: { session: { select: { id: true } } } });
      if (!token) {
        const error = new Error("Only completed or skipped tokens in your organization can be recovered."); error.statusCode = 409; throw error;
      }
      const now = new Date();
      const updated = await tx.token.update({ where: { id: token.id }, data: { status: "WAITING", requeuedAt: now, queueOrderAt: now, assignedStaffId: null, calledAt: null, arrivalDeadline: null, servingAt: null, completedAt: null, skippedAt: null, cancelledAt: null, skipReason: null } });
      await tx.queueEvent.createMany({ data: [
        { tokenId: token.id, actorUserId: req.user.id, eventType: "TOKEN_REOPENED", eventTime: now, note: `Recovered by administrator. Reason: ${reason}` },
        { tokenId: token.id, actorUserId: req.user.id, eventType: "TOKEN_REQUEUED", eventTime: now, note: "Token returned to the end of the waiting queue." },
      ] });
      await writeAuditLog({ client: tx, actor: req.user, organizationId, action: "TOKEN_RECOVERED", entityType: "TOKEN", entityId: token.id, details: { reason, tokenNumber: token.tokenNumber }, throwOnError: true });
      return { ...updated, sessionId: token.session.id, userId: token.userId };
    });
    if (result.userId) {
      try {
        await createNotification({ userId: result.userId, tokenId: result.id, type: "TOKEN_RECOVERED", title: "Your token was returned to the queue", message: `Token DQ-${String(result.tokenNumber).padStart(4, "0")} has been placed at the end of the waiting queue. Reason: ${reason}` });
      } catch (notificationError) {
        console.error("Unable to notify visitor about recovered token:", notificationError.message);
      }
    }
    await publishQueueUpdate(result.sessionId, { reason: "TOKEN_RECOVERED", changedTokenId: result.id });
    return res.json({ success: true, message: "Token recovered and added to the end of the queue.", token: { id: result.id, status: result.status, requeuedAt: result.requeuedAt } });
  } catch (error) {
    if (error.statusCode) return res.status(error.statusCode).json({ success: false, message: error.message });
    console.error("Token recovery error:", error);
    return res.status(500).json({ success: false, message: "Unable to recover that token." });
  }
}

export async function getAdminOperationalAlerts(req, res) {
  try {
    const alerts = await prisma.operationalAlert.findMany({ where: { organizationId: organizationIdFor(req) }, include: { service: { select: { id: true, name: true } } }, orderBy: [{ status: "asc" }, { lastSeenAt: "desc" }], take: 100 });
    return res.json({ success: true, alerts });
  } catch (error) {
    console.error("Operational alerts query error:", error);
    return res.status(500).json({ success: false, message: "Unable to load service alerts." });
  }
}
