import prisma from "../config/prisma.js";
import { getOrganizationDate } from "../services/date.service.js";
import { writeAuditLog } from "../services/audit.service.js";
import { createNotification } from "../services/notification.service.js";
import { publishQueueUpdate } from "../services/queue-update.service.js";

async function getStaffAssignment(staffId, organizationId) {
  return prisma.staffService.findFirst({
    where: { staffId, service: { organizationId, status: "ACTIVE" } },
    include: { service: { select: { id: true, name: true, organization: { select: { timezone: true } } } }, counter: { select: { id: true, label: true } } },
  });
}

export async function getHandoverOptions(req, res) {
  try {
    if (req.user.role !== "STAFF" || !req.user.organizationId) return res.status(403).json({ success: false, message: "Only staff can hand over a shift." });
    const assignment = await getStaffAssignment(req.user.id, req.user.organizationId);
    if (!assignment) return res.status(403).json({ success: false, message: "You do not have an active service assignment." });
    const staff = await prisma.user.findMany({
      where: { organizationId: req.user.organizationId, role: "STAFF", status: "ACTIVE", id: { not: req.user.id }, availability: { in: ["ONLINE", "OFFLINE"] }, staffAssignments: { some: { serviceId: assignment.serviceId } }, handoversReceived: { none: { serviceId: assignment.serviceId, status: "ACTIVE" } } },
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
    const organizationId = req.user.organizationId;
    if (req.user.role !== "STAFF" || !organizationId) return res.status(403).json({ success: false, message: "Only staff can hand over a shift." });
    const toStaffId = typeof req.body?.toStaffId === "string" ? req.body.toStaffId : "";
    const reason = typeof req.body?.reason === "string" ? req.body.reason.trim() : "";
    if (!toStaffId || reason.length < 3 || reason.length > 300) return res.status(400).json({ success: false, message: "Choose an assigned staff member and enter a reason (3–300 characters)." });
    const assignment = await getStaffAssignment(req.user.id, organizationId);
    if (!assignment) return res.status(403).json({ success: false, message: "You do not have an active service assignment." });
    const currentStaff = await prisma.user.findUnique({ where: { id: req.user.id }, select: { availability: true } });
    if (currentStaff?.availability !== "ONLINE") return res.status(409).json({ success: false, message: "Go online before handing over your shift." });
    const receiver = await prisma.user.findFirst({
      where: { id: toStaffId, organizationId, role: "STAFF", status: "ACTIVE", availability: { in: ["ONLINE", "OFFLINE"] }, staffAssignments: { some: { serviceId: assignment.serviceId } } },
      select: { id: true, name: true, staffAssignments: { where: { serviceId: assignment.serviceId }, select: { counterId: true, counter: { select: { label: true } } } } },
    });
    if (!receiver) return res.status(409).json({ success: false, message: "The selected staff member is not available for this service and counter." });

    const today = getOrganizationDate(assignment.service.organization?.timezone);
    const result = await prisma.$transaction(async (tx) => {
      const unfinished = await tx.token.findFirst({ where: { assignedStaffId: req.user.id, status: { in: ["CALLED", "SERVING"] }, session: { organizationId, serviceId: assignment.serviceId, sessionDate: today } }, select: { id: true } });
      if (unfinished) { const error = new Error("Complete or resolve your active token before handing over the shift."); error.statusCode = 409; throw error; }
      const senderUpdate = await tx.user.updateMany({ where: { id: req.user.id, organizationId, role: "STAFF", status: "ACTIVE", availability: "ONLINE" }, data: { availability: "OFFLINE" } });
      if (senderUpdate.count !== 1) { const error = new Error("Your availability changed. Refresh and try the handover again."); error.statusCode = 409; throw error; }
      const receiverUpdate = await tx.user.updateMany({ where: { id: toStaffId, organizationId, role: "STAFF", status: "ACTIVE", availability: { in: ["ONLINE", "OFFLINE"] }, staffAssignments: { some: { serviceId: assignment.serviceId } } }, data: { availability: "ONLINE" } });
      if (receiverUpdate.count !== 1) { const error = new Error("That colleague is no longer available for this service."); error.statusCode = 409; throw error; }
      const activeCoverage = await tx.staffHandover.findFirst({ where: { toStaffId, serviceId: assignment.serviceId, status: "ACTIVE" }, select: { id: true } });
      if (activeCoverage) { const error = new Error("That colleague already has an active handover for this service."); error.statusCode = 409; throw error; }
      // Keep the receiver's own assignment, shift, availability, and queue intact.
      const shifts = await tx.staffShift.findMany({ where: { staffId: req.user.id, organizationId, status: "ACTIVE" }, orderBy: { startedAt: "desc" } });
      const oldShift = shifts[0] || await tx.staffShift.create({ data: { staffId: req.user.id, organizationId, serviceId: assignment.serviceId, counterId: assignment.counterId } });
      await tx.staffShift.updateMany({ where: { staffId: req.user.id, organizationId, status: "ACTIVE" }, data: { status: "HANDED_OVER", endedAt: new Date() } });
      const handover = await tx.staffHandover.create({ data: { organizationId, shiftId: oldShift.id, fromStaffId: req.user.id, toStaffId: receiver.id, serviceId: assignment.serviceId, counterId: assignment.counterId, reason, status: "ACTIVE" } });
      await writeAuditLog({ client: tx, actor: req.user, organizationId, action: "STAFF_SHIFT_HANDED_OVER", entityType: "STAFF_HANDOVER", entityId: handover.id, details: { fromStaffId: req.user.id, toStaffId: receiver.id, serviceId: assignment.serviceId, counterId: assignment.counterId, counter: assignment.counter?.label || "Unassigned", reason }, throwOnError: true });
      return { handover };
    }, { isolationLevel: "Serializable" });
    try {
      const admins = await prisma.user.findMany({ where: { organizationId, role: "ORGANIZATION_ADMIN", status: "ACTIVE" }, select: { id: true } });
      await Promise.allSettled([
        createNotification({ userId: receiver.id, type: "STAFF_HANDOVER", title: "A queue was handed to you", message: `${req.user.name} handed you the ${assignment.counter?.label || "designated"} counter queue for ${assignment.service.name}. Your own queue remains available. Reason: ${reason}` }),
        ...admins.map(({ id }) => createNotification({ userId: id, type: "STAFF_HANDOVER", title: "Staff shift handed over", message: `${req.user.name} handed ${assignment.service.name} to ${receiver.name}. Reason: ${reason}` })),
      ]);
      const session = await prisma.queueSession.findFirst({ where: { organizationId, serviceId: assignment.serviceId, sessionDate: today, status: "OPEN" }, select: { id: true } });
      if (session) await publishQueueUpdate(session.id, { reason: "STAFF_HANDOVER", fromStaffId: req.user.id, toStaffId: receiver.id });
    } catch (notificationOrBroadcastError) {
      console.error("Shift handover notification/broadcast failed:", notificationOrBroadcastError.message);
    }
    return res.json({ success: true, message: `Shift handed to ${receiver.name}.`, handover: result.handover });
  } catch (error) {
    if (error.statusCode) return res.status(error.statusCode).json({ success: false, message: error.message });
    if (error.code === "P2034") return res.status(409).json({ success: false, message: "The availability or queue changed. Refresh and try the handover again." });
    console.error("Staff shift handover error:", error);
    return res.status(500).json({ success: false, message: "Unable to hand over your shift." });
  }
}
