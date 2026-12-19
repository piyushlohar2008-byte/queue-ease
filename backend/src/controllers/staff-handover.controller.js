import prisma from "../config/prisma.js";
import { getOrganizationDate } from "../services/date.service.js";
import { writeAuditLog } from "../services/audit.service.js";
import { createNotification, notifyOrganizationAdmins } from "../services/notification.service.js";
import { publishQueueUpdate } from "../services/queue-update.service.js";

async function getStaffAssignment(staffId, organizationId) {
  return prisma.staffService.findFirst({
    where: { staffId, service: { organizationId, status: "ACTIVE" } },
    include: { service: { select: { id: true, name: true, organization: { select: { timezone: true } } } }, counter: { select: { id: true, label: true } } },
  });
}

function requireStaff(req, res) {
  if (req.user.role === "STAFF" && req.user.organizationId) return true;
  res.status(403).json({ success: false, message: "Only organization staff can manage shift handovers." });
  return false;
}

export async function getHandoverOptions(req, res) {
  try {
    if (!requireStaff(req, res)) return;
    const assignment = await getStaffAssignment(req.user.id, req.user.organizationId);
    if (!assignment) return res.status(403).json({ success: false, message: "You do not have an active service assignment." });
    const staff = await prisma.user.findMany({
      where: {
        organizationId: req.user.organizationId,
        role: "STAFF",
        status: "ACTIVE",
        id: { not: req.user.id },
        availability: { in: ["ONLINE", "OFFLINE"] },
        staffAssignments: { some: { serviceId: assignment.serviceId } },
        handoversReceived: { none: { serviceId: assignment.serviceId, status: { in: ["PENDING", "ACTIVE"] } } },
      },
      select: { id: true, name: true, email: true, availability: true, staffAssignments: { where: { serviceId: assignment.serviceId }, select: { counter: { select: { label: true } } } } },
      orderBy: { name: "asc" },
    });
    return res.json({ success: true, service: assignment.service, counter: assignment.counter, staff: staff.map((person) => ({ id: person.id, name: person.name, email: person.email, availability: person.availability, currentCounter: person.staffAssignments[0]?.counter?.label || "Unassigned" })) });
  } catch (error) {
    console.error("Load shift handover options error:", error);
    return res.status(500).json({ success: false, message: "Unable to load eligible staff." });
  }
}

export async function handoverStaffShift(req, res) {
  try {
    if (!requireStaff(req, res)) return;
    const organizationId = req.user.organizationId;
    const toStaffId = typeof req.body?.toStaffId === "string" ? req.body.toStaffId : "";
    const reason = typeof req.body?.reason === "string" ? req.body.reason.trim() : "";
    if (!toStaffId || reason.length < 3 || reason.length > 300) return res.status(400).json({ success: false, message: "Choose an assigned staff member and enter a reason (3–300 characters)." });
    const assignment = await getStaffAssignment(req.user.id, organizationId);
    if (!assignment) return res.status(403).json({ success: false, message: "You do not have an active service assignment." });
    const currentStaff = await prisma.user.findUnique({ where: { id: req.user.id }, select: { availability: true } });
    if (currentStaff?.availability !== "ONLINE") return res.status(409).json({ success: false, message: "Go online before requesting a shift handover." });
    const receiver = await prisma.user.findFirst({
      where: { id: toStaffId, organizationId, role: "STAFF", status: "ACTIVE", availability: { in: ["ONLINE", "OFFLINE"] }, staffAssignments: { some: { serviceId: assignment.serviceId } }, handoversReceived: { none: { serviceId: assignment.serviceId, status: { in: ["PENDING", "ACTIVE"] } } } },
      select: { id: true, name: true },
    });
    if (!receiver) return res.status(409).json({ success: false, message: "The selected colleague is no longer eligible for this service." });

    const today = getOrganizationDate(assignment.service.organization?.timezone);
    const handover = await prisma.$transaction(async (tx) => {
      const unfinished = await tx.token.findFirst({ where: { assignedStaffId: req.user.id, status: { in: ["CALLED", "SERVING"] }, session: { organizationId, serviceId: assignment.serviceId, sessionDate: today } }, select: { id: true } });
      if (unfinished) { const error = new Error("Complete or resolve your active token before requesting a handover."); error.statusCode = 409; throw error; }
      const pendingRequest = await tx.staffHandover.findFirst({ where: { fromStaffId: req.user.id, organizationId, status: "PENDING" }, select: { id: true } });
      if (pendingRequest) { const error = new Error("You already have a handover request awaiting a response."); error.statusCode = 409; throw error; }
      const currentReceiver = await tx.user.findFirst({ where: { id: toStaffId, organizationId, role: "STAFF", status: "ACTIVE", availability: { in: ["ONLINE", "OFFLINE"] }, staffAssignments: { some: { serviceId: assignment.serviceId } }, handoversReceived: { none: { serviceId: assignment.serviceId, status: { in: ["PENDING", "ACTIVE"] } } } }, select: { id: true } });
      if (!currentReceiver) { const error = new Error("The selected colleague is no longer eligible for this service."); error.statusCode = 409; throw error; }
      const created = await tx.staffHandover.create({ data: { organizationId, fromStaffId: req.user.id, toStaffId, serviceId: assignment.serviceId, counterId: assignment.counterId, reason, status: "PENDING" } });
      await writeAuditLog({ client: tx, actor: req.user, organizationId, action: "STAFF_SHIFT_HANDOVER_REQUESTED", entityType: "STAFF_HANDOVER", entityId: created.id, details: { fromStaffId: req.user.id, toStaffId, serviceId: assignment.serviceId, counterId: assignment.counterId, reason }, throwOnError: true });
      return created;
    }, { isolationLevel: "Serializable" });

    await Promise.allSettled([
      createNotification({ userId: receiver.id, type: "STAFF_HANDOVER_REQUEST", title: "Shift handover needs your response", message: `${req.user.name} requests to hand over ${assignment.service.name}${assignment.counter?.label ? ` at ${assignment.counter.label}` : ""}. Reason: ${reason}` }),
      notifyOrganizationAdmins({ organizationId, type: "STAFF_HANDOVER", title: "Staff shift handover requested", message: `${req.user.name} requested to hand over ${assignment.service.name} to ${receiver.name}. Awaiting their response.` }),
    ]);
    const session = await prisma.queueSession.findFirst({ where: { organizationId, serviceId: assignment.serviceId, sessionDate: today, status: "OPEN" }, select: { id: true } });
    if (session) await publishQueueUpdate(session.id, { reason: "STAFF_HANDOVER_REQUESTED", fromStaffId: req.user.id, toStaffId: receiver.id });
    return res.status(201).json({ success: true, message: `Handover request sent to ${receiver.name}. Your queue remains yours until they accept.`, handover });
  } catch (error) {
    if (error.statusCode) return res.status(error.statusCode).json({ success: false, message: error.message });
    if (error.code === "P2034") return res.status(409).json({ success: false, message: "The queue changed while you were requesting the handover. Refresh and try again." });
    console.error("Staff shift handover request error:", error);
    return res.status(500).json({ success: false, message: "Unable to request a shift handover." });
  }
}

export async function respondToStaffHandover(req, res) {
  try {
    if (!requireStaff(req, res)) return;
    const decision = typeof req.body?.decision === "string" ? req.body.decision.toUpperCase() : "";
    if (!["ACCEPT", "REJECT"].includes(decision)) return res.status(400).json({ success: false, message: "Choose accept or reject for this handover." });
    const organizationId = req.user.organizationId;
    const outcome = await prisma.$transaction(async (tx) => {
      const handover = await tx.staffHandover.findFirst({
        where: { id: req.params.handoverId, toStaffId: req.user.id, organizationId, status: "PENDING" },
        include: { fromStaff: { select: { id: true, name: true, status: true, availability: true } }, service: { select: { id: true, name: true, organization: { select: { timezone: true } } } }, counter: { select: { label: true } } },
      });
      if (!handover) { const error = new Error("This handover request is no longer waiting for your response."); error.statusCode = 404; throw error; }

      if (decision === "REJECT") {
        await tx.staffHandover.update({ where: { id: handover.id }, data: { status: "CANCELLED" } });
        await writeAuditLog({ client: tx, actor: req.user, organizationId, action: "STAFF_SHIFT_HANDOVER_REJECTED", entityType: "STAFF_HANDOVER", entityId: handover.id, details: { fromStaffId: handover.fromStaffId, toStaffId: req.user.id, serviceId: handover.serviceId, reason: handover.reason }, throwOnError: true });
        return { handover, accepted: false };
      }

      if (!handover.fromStaff || handover.fromStaff.status !== "ACTIVE" || handover.fromStaff.availability !== "ONLINE") {
        const error = new Error("The requesting staff member is no longer online. Ask them to send a new handover request."); error.statusCode = 409; throw error;
      }
      const today = getOrganizationDate(handover.service.organization?.timezone);
      const unfinished = await tx.token.findFirst({ where: { assignedStaffId: handover.fromStaffId, status: { in: ["CALLED", "SERVING"] }, session: { organizationId, serviceId: handover.serviceId, sessionDate: today, status: "OPEN" } }, select: { id: true } });
      if (unfinished) { const error = new Error("The requesting staff member has an active token. They must finish it before you accept."); error.statusCode = 409; throw error; }
      const receiverUpdate = await tx.user.updateMany({ where: { id: req.user.id, organizationId, role: "STAFF", status: "ACTIVE", availability: { in: ["ONLINE", "OFFLINE"] }, staffAssignments: { some: { serviceId: handover.serviceId } }, handoversReceived: { none: { serviceId: handover.serviceId, status: "ACTIVE" } } }, data: { availability: "ONLINE" } });
      if (receiverUpdate.count !== 1) { const error = new Error("Your status or assignment changed. You cannot accept this handover right now."); error.statusCode = 409; throw error; }
      const senderUpdate = await tx.user.updateMany({ where: { id: handover.fromStaffId, organizationId, role: "STAFF", status: "ACTIVE", availability: "ONLINE" }, data: { availability: "OFFLINE" } });
      if (senderUpdate.count !== 1) { const error = new Error("The requesting staff member is no longer available. Ask them to send a new request."); error.statusCode = 409; throw error; }
      const shifts = await tx.staffShift.findMany({ where: { staffId: handover.fromStaffId, organizationId, status: "ACTIVE" }, orderBy: { startedAt: "desc" } });
      const shift = shifts[0] || await tx.staffShift.create({ data: { staffId: handover.fromStaffId, organizationId, serviceId: handover.serviceId, counterId: handover.counterId } });
      await tx.staffShift.updateMany({ where: { staffId: handover.fromStaffId, organizationId, status: "ACTIVE" }, data: { status: "HANDED_OVER", endedAt: new Date() } });
      const accepted = await tx.staffHandover.update({ where: { id: handover.id }, data: { status: "ACTIVE", shiftId: shift.id } });
      await writeAuditLog({ client: tx, actor: req.user, organizationId, action: "STAFF_SHIFT_HANDOVER_ACCEPTED", entityType: "STAFF_HANDOVER", entityId: handover.id, details: { fromStaffId: handover.fromStaffId, toStaffId: req.user.id, serviceId: handover.serviceId, counterId: handover.counterId, reason: handover.reason }, throwOnError: true });
      return { handover: { ...handover, ...accepted }, accepted: true };
    }, { isolationLevel: "Serializable" });

    if (outcome.accepted) {
      await Promise.allSettled([
        createNotification({ userId: outcome.handover.fromStaffId, type: "STAFF_HANDOVER", title: "Shift handover accepted", message: `${req.user.name} accepted your ${outcome.handover.service.name} handover. Your queue is now managed by them.` }),
        notifyOrganizationAdmins({ organizationId, type: "STAFF_HANDOVER", title: "Staff shift handover accepted", message: `${req.user.name} accepted ${outcome.handover.fromStaff?.name || "a colleague"}'s ${outcome.handover.service.name} handover.` }),
      ]);
    } else {
      await Promise.allSettled([
        createNotification({ userId: outcome.handover.fromStaffId, type: "STAFF_HANDOVER", title: "Shift handover declined", message: `${req.user.name} declined your ${outcome.handover.service.name} handover request. Your queue and shift remain with you.` }),
        notifyOrganizationAdmins({ organizationId, type: "STAFF_HANDOVER", title: "Staff shift handover declined", message: `${req.user.name} declined ${outcome.handover.fromStaff?.name || "a colleague"}'s ${outcome.handover.service.name} handover request.` }),
      ]);
    }
    const session = await prisma.queueSession.findFirst({ where: { organizationId, serviceId: outcome.handover.serviceId, sessionDate: getOrganizationDate(outcome.handover.service.organization?.timezone), status: "OPEN" }, select: { id: true } });
    if (session) await publishQueueUpdate(session.id, { reason: outcome.accepted ? "STAFF_HANDOVER_ACCEPTED" : "STAFF_HANDOVER_REJECTED", fromStaffId: outcome.handover.fromStaffId, toStaffId: req.user.id });
    return res.json({ success: true, accepted: outcome.accepted, message: outcome.accepted ? "Handover accepted. The queue is now available in your staff workspace." : "Handover declined. The sender keeps their queue and shift." });
  } catch (error) {
    if (error.statusCode) return res.status(error.statusCode).json({ success: false, message: error.message });
    if (error.code === "P2034") return res.status(409).json({ success: false, message: "The handover changed while you were responding. Refresh your queue and try again." });
    console.error("Respond to staff handover error:", error);
    return res.status(500).json({ success: false, message: "Unable to respond to this handover." });
  }
}
