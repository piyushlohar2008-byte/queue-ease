import prisma from "../config/prisma.js";
import { getOrganizationAuditLogs, writeAuditLog } from "../services/audit.service.js";
import { getOrganizationDate, getOrganizationPeriodRange } from "../services/date.service.js";
import { normalizeSchedule, updateServiceSettings } from "../services/schedule.service.js";

const orgIdFor = (req) => req.user.organizationId;

export const getAdminDashboard = async (req, res) => {
  try {
    const organizationId = orgIdFor(req);
    if (!organizationId) return res.status(403).json({ success: false, message: "Your account is not linked to an organization." });

    const organization = await prisma.organization.findUnique({
      where: { id: organizationId },
      select: { id: true, name: true, timezone: true },
    });
    const today = getOrganizationDate(organization?.timezone);
    const [services, availabilityRows, totalStaff, totalCounters, openQueues, tokensToday, waiting, serving, completed] = await Promise.all([
      prisma.service.count({ where: { organizationId, status: "ACTIVE" } }),
      prisma.$queryRaw`
        SELECT "availability"::text AS "availability", COUNT(*)::int AS "count"
        FROM "User" WHERE "organizationId" = ${organizationId} AND "role" = 'STAFF' AND "status" = 'ACTIVE'
        GROUP BY "availability"
      `,
      prisma.user.count({ where: { organizationId, role: "STAFF" } }),
      prisma.counter.count({ where: { organizationId, status: "ACTIVE" } }),
      prisma.queueSession.count({ where: { organizationId, status: "OPEN", sessionDate: today } }),
      prisma.token.count({ where: { session: { organizationId, sessionDate: { gte: today } } } }),
      prisma.token.count({ where: { status: "WAITING", session: { organizationId, sessionDate: { gte: today } } } }),
      prisma.token.count({ where: { status: "SERVING", session: { organizationId, sessionDate: { gte: today } } } }),
      prisma.token.count({ where: { status: "COMPLETED", session: { organizationId, sessionDate: { gte: today } } } }),
    ]);

    const availability = { ONLINE: 0, OFFLINE: 0, BUSY: 0 };
    for (const row of availabilityRows) availability[row.availability] = row.count;
    return res.json({ success: true, organization, metrics: { services, totalStaff, totalCounters, activeStaff: availability.ONLINE, availability, openQueues, tokensToday, waiting, serving, completed } });
  } catch (error) {
    console.error("Admin dashboard error:", error);
    return res.status(500).json({ success: false, message: "Unable to load the organization dashboard." });
  }
};

export const getAdminServices = async (req, res) => {
  try {
    const services = await prisma.service.findMany({
      where: { organizationId: orgIdFor(req) },
      include: { counters: true, _count: { select: { staffAssignments: true, queueSessions: true } } },
      orderBy: { name: "asc" },
    });
    return res.json({ success: true, services });
  } catch (error) {
    console.error("Admin services error:", error);
    return res.status(500).json({ success: false, message: "Unable to load services." });
  }
};

export const createAdminService = async (req, res) => {
  try {
    const { name, description, counterLabel, counterLocation, schedule } = req.body;
    if (typeof name !== "string" || !name.trim()) return res.status(400).json({ success: false, message: "Service name is required." });
    if (name.trim().length > 100 || (description != null && (typeof description !== "string" || description.length > 1000))) {
      return res.status(400).json({ success: false, message: "Service details are too long." });
    }

    if (counterLabel !== undefined && (typeof counterLabel !== "string" || !counterLabel.trim() || counterLabel.trim().length > 80)) {
      return res.status(400).json({ success: false, message: "Enter a valid counter label." });
    }
    if (counterLocation !== undefined && (typeof counterLocation !== "string" || counterLocation.length > 200)) {
      return res.status(400).json({ success: false, message: "Counter location must be 200 characters or fewer." });
    }
    let operatingSchedule;
    try { operatingSchedule = normalizeSchedule(schedule); }
    catch (scheduleError) { return res.status(400).json({ success: false, message: scheduleError.message }); }
    if (!operatingSchedule) {
      const organization = await prisma.organization.findUnique({ where: { id: orgIdFor(req) }, select: { settings: true } });
      if (!organization?.settings?.operatingSchedule) return res.status(409).json({ success: false, message: "Set organization operating hours first, or enable custom service hours." });
    }
    const service = await prisma.$transaction(async (tx) => {
      const created = await tx.service.create({
        data: { organizationId: orgIdFor(req), name: name.trim(), description: description?.trim() || null, settings: { operatingSchedule, counterSchedules: {} } },
      });
      if (counterLabel?.trim()) {
        await tx.counter.create({ data: { organizationId: orgIdFor(req), serviceId: created.id, label: counterLabel.trim(), location: counterLocation?.trim() || null } });
      }
      return created;
    });
    await writeAuditLog({ actor: req.user, organizationId: orgIdFor(req), action: "SERVICE_CREATED", entityType: "SERVICE", entityId: service.id, details: { name: service.name } });
    return res.status(201).json({ success: true, service });
  } catch (error) {
    if (error.code === "P2002") return res.status(409).json({ success: false, message: "A service with that name already exists." });
    console.error("Create service error:", error);
    return res.status(500).json({ success: false, message: "Unable to create service." });
  }
};

export const updateAdminService = async (req, res) => {
  try {
    const existing = await prisma.service.findFirst({ where: { id: req.params.serviceId, organizationId: orgIdFor(req) }, select: { id: true } });
    if (!existing) return res.status(404).json({ success: false, message: "Service not found in your organization." });

    const { name, description, schedule } = req.body;
    const data = {};
    if (name !== undefined) {
      if (typeof name !== "string" || !name.trim() || name.trim().length > 100) return res.status(400).json({ success: false, message: "Enter a valid service name." });
      data.name = name.trim();
    }
    if (description !== undefined) {
      if (description !== null && (typeof description !== "string" || description.length > 1000)) return res.status(400).json({ success: false, message: "Service description is too long." });
      data.description = typeof description === "string" ? description.trim() || null : null;
    }
    if (schedule !== undefined) {
      try {
        const current = await prisma.service.findUnique({ where: { id: existing.id }, select: { settings: true } });
        const previousSettings = current?.settings && typeof current.settings === "object" ? current.settings : {};
        const previousSchedule = previousSettings.operatingSchedule;
        const nextSchedule = normalizeSchedule(schedule);
        if (!nextSchedule) {
          const organization = await prisma.organization.findUnique({ where: { id: orgIdFor(req) }, select: { settings: true } });
          if (!organization?.settings?.operatingSchedule) return res.status(409).json({ success: false, message: "Set organization operating hours before switching this service to inherited hours." });
        }
        // Counters created with the same schedule as the service inherit its hours in practice.
        // Keep those copied values in sync when service hours change, while preserving any
        // counter-specific schedule that the admin intentionally configured differently.
        const counterSchedules = { ...(previousSettings.counterSchedules || {}) };
        for (const [counterId, counterSchedule] of Object.entries(counterSchedules)) {
          if (previousSchedule && sameSchedule(counterSchedule, previousSchedule)) {
            if (nextSchedule) counterSchedules[counterId] = nextSchedule;
            else delete counterSchedules[counterId];
          }
        }
        data.settings = updateServiceSettings(previousSettings, { operatingSchedule: nextSchedule, counterSchedules });
        data.status = "ACTIVE";
      } catch (scheduleError) {
        return res.status(400).json({ success: false, message: scheduleError.message });
      }
    }

    const service = await prisma.service.update({ where: { id: existing.id }, data });
    await writeAuditLog({ actor: req.user, organizationId: orgIdFor(req), action: "SERVICE_UPDATED", entityType: "SERVICE", entityId: service.id, details: data });
    return res.json({ success: true, service });
  } catch (error) {
    if (error.code === "P2002") return res.status(409).json({ success: false, message: "A service with that name already exists." });
    console.error("Update service error:", error);
    return res.status(500).json({ success: false, message: "Unable to update service." });
  }
};

function sameSchedule(left, right) {
  if (!left || !right) return false;
  const normalize = (value) => ({
    days: [...(value.days || [])].map(Number).sort((a, b) => a - b),
    openTime: value.openTime,
    closeTime: value.closeTime,
    queueCutoffTime: value.queueCutoffTime || null,
  });
  return JSON.stringify(normalize(left)) === JSON.stringify(normalize(right));
}

export const getAdminTokenAudit = async (req, res) => {
  try {
    const organization = await prisma.organization.findUnique({ where: { id: orgIdFor(req) }, select: { timezone: true } });
    const period = getOrganizationPeriodRange(organization?.timezone, req.query.month || null);
    const tokens = await prisma.token.findMany({
      where: { session: { organizationId: orgIdFor(req) }, issuedAt: { gte: period.start, lt: period.end } },
      include: {
        counter: { select: { id: true, label: true } },
        session: { select: { service: { select: { id: true, name: true } } } },
        user: { select: { name: true, email: true } },
      },
      orderBy: [{ issuedAt: "desc" }, { id: "desc" }],
    });
    return res.json({ success: true, period: period.period, tokens: tokens.map((token) => ({
      id: token.id,
      tokenNumber: token.tokenNumber,
      status: token.status,
      issuedAt: token.issuedAt,
      visitor: token.user,
      service: token.session.service,
      counter: token.counter,
    })) });
  } catch (error) {
    console.error("Admin token audit error:", error);
    return res.status(500).json({ success: false, message: "Unable to load the token audit." });
  }
};

export const deleteAdminService = async (req, res) => {
  try {
    const service = await prisma.service.findFirst({
      where: { id: req.params.serviceId, organizationId: orgIdFor(req) },
      select: { id: true, name: true },
    });
    if (!service) return res.status(404).json({ success: false, message: "Service not found in your organization." });

    const activeQueue = await prisma.token.findFirst({
      where: { status: { in: ["WAITING", "CALLED", "SERVING"] }, session: { serviceId: service.id } },
      select: { id: true },
    });
    if (activeQueue) return res.status(409).json({ success: false, message: "This service still has active tokens. Finish or skip them before deleting the service." });

    await prisma.$transaction(async (tx) => {
      const assignments = await tx.staffService.findMany({ where: { serviceId: service.id }, select: { staffId: true } });
      const staffIds = assignments.map((assignment) => assignment.staffId);
      if (staffIds.length) await tx.user.updateMany({ where: { id: { in: staffIds } }, data: { availability: "OFFLINE" } });
      const sessions = await tx.queueSession.findMany({ where: { serviceId: service.id }, select: { id: true } });
      const sessionIds = sessions.map((session) => session.id);
      const tokens = sessionIds.length ? await tx.token.findMany({ where: { sessionId: { in: sessionIds } }, select: { id: true } }) : [];
      const tokenIds = tokens.map((token) => token.id);
      if (tokenIds.length) {
        await tx.notification.deleteMany({ where: { tokenId: { in: tokenIds } } });
        await tx.queueEvent.deleteMany({ where: { tokenId: { in: tokenIds } } });
        await tx.token.deleteMany({ where: { id: { in: tokenIds } } });
      }
      await tx.staffService.deleteMany({ where: { serviceId: service.id } });
      await tx.queueSession.deleteMany({ where: { serviceId: service.id } });
      await tx.counter.deleteMany({ where: { serviceId: service.id } });
      await tx.service.delete({ where: { id: service.id } });
    });
    await writeAuditLog({ actor: req.user, organizationId: orgIdFor(req), action: "SERVICE_DELETED", entityType: "SERVICE", entityId: service.id, details: { name: service.name } });
    return res.json({ success: true, message: "Service and its historical queue data were deleted." });
  } catch (error) {
    console.error("Delete service error:", error);
    return res.status(500).json({ success: false, message: "Unable to delete service." });
  }
};

export const deleteAdminCounter = async (req, res) => {
  try {
    const counter = await prisma.counter.findFirst({
      where: { id: req.params.counterId, organizationId: orgIdFor(req) },
      select: { id: true, label: true, serviceId: true, service: { select: { settings: true } } },
    });
    if (!counter) return res.status(404).json({ success: false, message: "Counter not found in your organization." });
    const activeToken = await prisma.token.findFirst({ where: { counterId: counter.id, status: { in: ["WAITING", "CALLED", "SERVING"] } }, select: { id: true } });
    if (activeToken) return res.status(409).json({ success: false, message: "This counter still has active tokens. Finish or skip them before deleting the counter." });

    await prisma.$transaction(async (tx) => {
      const [assignedStaff, replacementCounter] = await Promise.all([
        tx.staffService.findMany({ where: { counterId: counter.id }, select: { staffId: true } }),
        tx.counter.findFirst({ where: { serviceId: counter.serviceId, id: { not: counter.id }, status: "ACTIVE" }, select: { id: true } }),
      ]);
      const staffIds = assignedStaff.map((assignment) => assignment.staffId);
      await tx.staffService.updateMany({ where: { counterId: counter.id }, data: { counterId: replacementCounter?.id || null } });
      if (!replacementCounter && staffIds.length) {
        await tx.user.updateMany({ where: { id: { in: staffIds } }, data: { availability: "OFFLINE" } });
      }
      const counterSchedules = { ...(counter.service.settings?.counterSchedules || {}) };
      delete counterSchedules[counter.id];
      await tx.service.update({ where: { id: counter.serviceId }, data: { settings: updateServiceSettings(counter.service.settings, { counterSchedules }) } });
      await tx.counter.delete({ where: { id: counter.id } });
    });
    await writeAuditLog({ actor: req.user, organizationId: orgIdFor(req), action: "COUNTER_DELETED", entityType: "COUNTER", entityId: counter.id, details: { label: counter.label, serviceId: counter.serviceId } });
    return res.json({ success: true, message: "Counter deleted. Historical tokens were retained without a counter link." });
  } catch (error) {
    console.error("Delete counter error:", error);
    return res.status(500).json({ success: false, message: "Unable to delete counter." });
  }
};

export const getAdminAuditLogs = async (req, res) => {
  try {
    const organizationId = orgIdFor(req);
    const organization = await prisma.organization.findUnique({
      where: { id: organizationId },
      select: { timezone: true },
    });
    const { start, end } = getOrganizationPeriodRange(organization?.timezone);
    const logs = await getOrganizationAuditLogs(organizationId, req.user.id, start, end);
    return res.json({ success: true, logs });
  } catch (error) {
    console.error("Admin audit log error:", error);
    return res.status(500).json({ success: false, message: "Unable to load the organization audit log." });
  }
};

export const createAdminCounter = async (req, res) => {
  try {
    const { serviceId, label, location, schedule } = req.body;
    if (typeof serviceId !== "string" || typeof label !== "string" || !label.trim()) {
      return res.status(400).json({ success: false, message: "Choose a service and enter a counter label." });
    }
    if (label.trim().length > 80) return res.status(400).json({ success: false, message: "Counter label is too long." });
    if (location !== undefined && (typeof location !== "string" || location.length > 200)) return res.status(400).json({ success: false, message: "Counter location must be 200 characters or fewer." });
    let counterSchedule;
    try { counterSchedule = normalizeSchedule(schedule); }
    catch (scheduleError) { return res.status(400).json({ success: false, message: scheduleError.message }); }
    const service = await prisma.service.findFirst({ where: { id: serviceId, organizationId: orgIdFor(req), status: "ACTIVE" }, select: { id: true, settings: true } });
    if (!service) return res.status(404).json({ success: false, message: "Active service not found in your organization." });
    if (!counterSchedule && !service.settings?.operatingSchedule) {
      const organization = await prisma.organization.findUnique({ where: { id: orgIdFor(req) }, select: { settings: true } });
      if (!organization?.settings?.operatingSchedule) return res.status(409).json({ success: false, message: "Set organization or service hours first, or enable custom counter hours." });
    }
    const counter = await prisma.$transaction(async (tx) => {
      const created = await tx.counter.create({ data: { organizationId: orgIdFor(req), serviceId, label: label.trim(), location: location?.trim() || null } });
      if (counterSchedule) {
        const counterSchedules = { ...(service.settings?.counterSchedules || {}), [created.id]: counterSchedule };
        await tx.service.update({ where: { id: service.id }, data: { settings: updateServiceSettings(service.settings, { counterSchedules }) } });
      }
      return created;
    });
    await writeAuditLog({ actor: req.user, organizationId: orgIdFor(req), action: "COUNTER_CREATED", entityType: "COUNTER", entityId: counter.id, details: { label: counter.label, location: counter.location, serviceId } });
    return res.status(201).json({ success: true, counter });
  } catch (error) {
    if (error.code === "P2002") return res.status(409).json({ success: false, message: "That counter label already exists for this service." });
    console.error("Create counter error:", error);
    return res.status(500).json({ success: false, message: "Unable to create counter." });
  }
};

export const updateAdminCounter = async (req, res) => {
  try {
    const counter = await prisma.counter.findFirst({ where: { id: req.params.counterId, organizationId: orgIdFor(req) }, select: { id: true, serviceId: true, service: { select: { settings: true } } } });
    if (!counter) return res.status(404).json({ success: false, message: "Counter not found in your organization." });
    const { label, location, schedule } = req.body;
    const data = {};
    if (label !== undefined) {
      if (typeof label !== "string" || !label.trim() || label.trim().length > 80) return res.status(400).json({ success: false, message: "Enter a valid counter label." });
      data.label = label.trim();
    }
    if (location !== undefined) {
      if (location !== null && (typeof location !== "string" || location.length > 200)) return res.status(400).json({ success: false, message: "Counter location must be 200 characters or fewer." });
      data.location = typeof location === "string" ? location.trim() || null : null;
    }
    let counterSchedule;
    let hasScheduleChange = false;
    if (schedule !== undefined) {
      try { counterSchedule = normalizeSchedule(schedule); hasScheduleChange = true; }
      catch (scheduleError) { return res.status(400).json({ success: false, message: scheduleError.message }); }
    }
    if (hasScheduleChange && !counterSchedule && !counter.service.settings?.operatingSchedule) {
      const organization = await prisma.organization.findUnique({ where: { id: orgIdFor(req) }, select: { settings: true } });
      if (!organization?.settings?.operatingSchedule) return res.status(409).json({ success: false, message: "Set organization or service hours before switching this counter to inherited hours." });
    }
    const updated = await prisma.$transaction(async (tx) => {
      if (counterSchedule) data.status = "ACTIVE";
      const next = await tx.counter.update({ where: { id: counter.id }, data });
      if (hasScheduleChange) {
        const counterSchedules = { ...(counter.service.settings?.counterSchedules || {}) };
        if (counterSchedule) counterSchedules[counter.id] = counterSchedule;
        else delete counterSchedules[counter.id];
        await tx.service.update({ where: { id: counter.serviceId }, data: { settings: updateServiceSettings(counter.service.settings, { counterSchedules }) } });
      }
      return next;
    });
    await writeAuditLog({ actor: req.user, organizationId: orgIdFor(req), action: "COUNTER_UPDATED", entityType: "COUNTER", entityId: updated.id, details: data });
    return res.json({ success: true, counter: updated });
  } catch (error) {
    if (error.code === "P2002") return res.status(409).json({ success: false, message: "That counter label already exists for this service." });
    console.error("Update counter error:", error);
    return res.status(500).json({ success: false, message: "Unable to update counter." });
  }
};
