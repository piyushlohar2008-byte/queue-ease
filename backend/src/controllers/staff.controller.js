import bcrypt from "bcryptjs";

import prisma from "../config/prisma.js";
import { writeAuditLog } from "../services/audit.service.js";
import { getOrganizationDate, getOrganizationPeriodRange } from "../services/date.service.js";

import { publishQueueUpdate } from "../services/queue-update.service.js";
import { compareQueueOrder, DEFAULT_COUNTER_HANDLING_MINUTES, getAdaptiveHandlingMinutes, getHandlingAverages, estimateQueueWaitMinutes } from "../services/queue-estimate.service.js";

import {
  createNotification,
  notifyOrganizationAdmins,
} from "../services/notification.service.js";
import { getStaffQueueScopes, getStaffTokenScope } from "../services/staff-queue-scope.service.js";

// ============================================================
// REALTIME QUEUE NOTIFICATION HELPER
// ============================================================

/**
 * Notify all visitors who currently have an active token
 * in the affected queue session.
 *
 * The SSE event only tells the visitor that the queue changed.
 * The visitor dashboard will then call /api/tokens/my again
 * to retrieve the latest database-backed queue telemetry.
 */
const notifyQueueVisitors = publishQueueUpdate;

// ============================================================
// GET /api/staff
// ============================================================

export const getStaff = async (req, res) => {
  try {
    if (req.user.role !== "ORGANIZATION_ADMIN") {
      return res.status(403).json({
        success: false,
        message:
          "Only organization administrators can view staff.",
      });
    }

    const organizationId = req.user.organizationId;

    if (!organizationId) {
      return res.status(403).json({
        success: false,
        message:
          "Your account is not linked to an organization.",
      });
    }

    const staffRecords = await prisma.user.findMany({
      where: {
        organizationId,
        role: "STAFF",
      },

      select: {
        id: true,
        name: true,
        email: true,
        mobile: true,
        status: true,
        availability: true,
        createdAt: true,

        staffAssignments: {
          where: {
            service: {
              organizationId,
            },
          },

          select: {
            id: true,
            createdAt: true,

            service: {
              select: {
                id: true,
                name: true,
                status: true,
              },
            },

            counter: {
              select: {
                id: true,
                label: true,
                location: true,
                status: true,
              },
            },
          },
        },
      },

      orderBy: {
        name: "asc",
      },
    });

    return res.status(200).json({
      success: true,
      staff: staffRecords,
    });
  } catch (error) {
    console.error("Get staff error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to retrieve staff.",
    });
  }
};

// ============================================================
// POST /api/staff
// ============================================================

export const createStaff = async (req, res) => {
  try {
    if (req.user.role !== "ORGANIZATION_ADMIN") {
      return res.status(403).json({
        success: false,
        message:
          "Only organization administrators can create staff.",
      });
    }

    const organizationId = req.user.organizationId;

    if (!organizationId) {
      return res.status(403).json({
        success: false,
        message:
          "Your account is not linked to an organization.",
      });
    }

    const {
      name,
      email,
      mobile,
      password,
      serviceId,
      counterId,
    } = req.body;

    if (
      typeof name !== "string" ||
      !name.trim() ||
      typeof email !== "string" ||
      !email.trim() ||
      typeof password !== "string" ||
      !password ||
      typeof serviceId !== "string" ||
      !serviceId ||
      (counterId != null && typeof counterId !== "string")
    ) {
      return res.status(400).json({
        success: false,
        message:
          "Name, email, password, and service are required.",
      });
    }

    const normalizedName = name.trim();

    const normalizedEmail =
      email.trim().toLowerCase();

    if (
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(
        normalizedEmail
      )
    ) {
      return res.status(400).json({
        success: false,
        message:
          "Please provide a valid email address.",
      });
    }

    if (password.length < 8) {
      return res.status(400).json({
        success: false,
        message:
          "Password must be at least 8 characters long.",
      });
    }

    if (
      mobile !== undefined &&
      mobile !== null &&
      typeof mobile !== "string"
    ) {
      return res.status(400).json({
        success: false,
        message:
          "Mobile number must be a string.",
      });
    }

    const organization =
      await prisma.organization.findUnique({
        where: {
          id: organizationId,
        },

        select: {
          id: true,
          status: true,
        },
      });

    if (
      !organization ||
      organization.status !== "ACTIVE"
    ) {
      return res.status(403).json({
        success: false,
        message:
          "Your organization is not active.",
      });
    }

    const service = await prisma.service.findFirst({
      where: { id: serviceId, organizationId, status: "ACTIVE" },
      select: { id: true },
    });

    if (!service) {
      return res.status(400).json({
        success: false,
        message: "Choose an active service in your organization.",
      });
    }

    let counter = null;
    if (counterId) {
      counter = await prisma.counter.findFirst({
        where: { id: counterId, serviceId: service.id, organizationId, status: "ACTIVE" },
        select: { id: true },
      });
      if (!counter) {
        return res.status(400).json({ success: false, message: "Choose an active counter for the selected service." });
      }
    }

    const existingUser =
      await prisma.user.findUnique({
        where: {
          email: normalizedEmail,
        },

        select: {
          id: true,
        },
      });

    if (existingUser) {
      return res.status(409).json({
        success: false,
        message:
          "An account with this email already exists.",
      });
    }

    const passwordHash =
      await bcrypt.hash(password, 12);

    const staff = await prisma.$transaction(async (tx) => {
      const createdStaff = await tx.user.create({
        data: {
          organizationId,
          name: normalizedName,
          email: normalizedEmail,
          mobile: typeof mobile === "string" ? mobile.trim() || null : null,
          passwordHash,
          role: "STAFF",
          status: "ACTIVE",
        },
        select: {
          id: true,
          organizationId: true,
          name: true,
          email: true,
          mobile: true,
          role: true,
          status: true,
          createdAt: true,
        },
      });

      await tx.staffService.create({
        data: { staffId: createdStaff.id, serviceId: service.id, ...(counter ? { counterId: counter.id } : {}) },
      });

      return createdStaff;
    });
    await writeAuditLog({ actor: req.user, organizationId, action: "STAFF_CREATED", entityType: "STAFF", entityId: staff.id, details: { name: staff.name, email: staff.email, serviceId } });

    return res.status(201).json({
      success: true,
      message:
        "Staff account created successfully.",
      staff,
    });
  } catch (error) {
    if (error.code === "P2002") {
      return res.status(409).json({
        success: false,
        message:
          "An account with this email already exists.",
      });
    }

    console.error("Create staff error:", error);

    return res.status(500).json({
      success: false,
      message:
        "Unable to create staff account.",
    });
  }
};

// PATCH /api/staff/:staffId/assignment
export const updateStaffAssignment = async (req, res) => {
  try {
    if (req.user.role !== "ORGANIZATION_ADMIN" || !req.user.organizationId) {
      return res.status(403).json({ success: false, message: "Only organization administrators can change staff assignments." });
    }

    const { serviceId, counterId } = req.body;
    if (typeof serviceId !== "string" || !serviceId || (counterId != null && typeof counterId !== "string")) {
      return res.status(400).json({ success: false, message: "Choose a service and provide a valid optional counter." });
    }

    const [staff, service] = await Promise.all([
      prisma.user.findFirst({ where: { id: req.params.staffId, organizationId: req.user.organizationId, role: "STAFF", status: "ACTIVE" }, select: { id: true } }),
      prisma.service.findFirst({ where: { id: serviceId, organizationId: req.user.organizationId, status: "ACTIVE" }, select: { id: true } }),
    ]);
    if (!staff) return res.status(404).json({ success: false, message: "Active staff member not found in your organization." });
    if (!service) return res.status(400).json({ success: false, message: "Choose an active service in your organization." });

    let counter = null;
    if (counterId) {
      counter = await prisma.counter.findFirst({ where: { id: counterId, serviceId, organizationId: req.user.organizationId, status: "ACTIVE" }, select: { id: true } });
      if (!counter) return res.status(400).json({ success: false, message: "Choose an active counter for that service." });
    }

    await prisma.$transaction(async (tx) => {
      const assignments = await tx.staffService.findMany({ where: { staffId: staff.id, service: { organizationId: req.user.organizationId } } });
      if (assignments.length > 1) {
        const error = new Error("This staff account has multiple service assignments. Resolve them before reassigning.");
        error.statusCode = 409;
        throw error;
      }

      const currentlyServing = await tx.token.findFirst({
        where: { status: "SERVING", events: { some: { actorUserId: staff.id, eventType: "SERVING" } }, session: { organizationId: req.user.organizationId } },
        select: { id: true },
      });
      if (currentlyServing) {
        const error = new Error("This staff member is serving a token. Complete it before changing their service assignment.");
        error.statusCode = 409;
        throw error;
      }

      const data = { serviceId: service.id, counterId: counter?.id ?? null };
      if (assignments[0]) await tx.staffService.update({ where: { id: assignments[0].id }, data });
      else await tx.staffService.create({ data: { staffId: staff.id, ...data } });
      await tx.$executeRaw`UPDATE "User" SET "availability" = 'OFFLINE' WHERE "id" = ${staff.id}`;
    }, { isolationLevel: "Serializable" });

    await writeAuditLog({ actor: req.user, organizationId: req.user.organizationId, action: "STAFF_SERVICE_REASSIGNED", entityType: "STAFF", entityId: staff.id, details: { serviceId: service.id } });

    return res.json({ success: true, message: "Staff service assignment updated." });
  } catch (error) {
    if (error.statusCode) return res.status(error.statusCode).json({ success: false, message: error.message });
    if (error.code === "P2034" || error.code === "P2002") return res.status(409).json({ success: false, message: "The staff assignment changed concurrently. Refresh and try again." });
    console.error("Update staff assignment error:", error);
    return res.status(500).json({ success: false, message: "Unable to update staff assignment." });
  }
};

// PATCH /api/staff/:staffId/status
export const updateStaffStatus = async (req, res) => {
  try {
    if (req.user.role !== "ORGANIZATION_ADMIN" || !req.user.organizationId) {
      return res.status(403).json({ success: false, message: "Only organization administrators can update staff accounts." });
    }
    const { status } = req.body;
    if (!(["ACTIVE", "INACTIVE"].includes(status))) {
      return res.status(400).json({ success: false, message: "Staff status must be ACTIVE or INACTIVE." });
    }
    const staff = await prisma.user.findFirst({
      where: { id: req.params.staffId, organizationId: req.user.organizationId, role: "STAFF" },
      select: { id: true, status: true },
    });
    if (!staff) return res.status(404).json({ success: false, message: "Staff member not found in your organization." });

    if (staff.status === status) return res.json({ success: true, status });
    if (status === "INACTIVE") {
      const servingToken = await prisma.token.findFirst({
        where: { status: "SERVING", events: { some: { actorUserId: staff.id, eventType: "SERVING" } }, session: { organizationId: req.user.organizationId } },
        select: { id: true },
      });
      if (servingToken) return res.status(409).json({ success: false, message: "Complete the staff member’s active token before deactivating the account." });
    }

    await prisma.$transaction(async (tx) => {
      await tx.user.update({ where: { id: staff.id }, data: { status } });
      if (status === "INACTIVE") {
        await tx.$executeRaw`UPDATE "User" SET "availability" = 'OFFLINE' WHERE "id" = ${staff.id}`;
        await tx.session.updateMany({ where: { userId: staff.id, revokedAt: null }, data: { revokedAt: new Date() } });
      }
    });
    await writeAuditLog({ actor: req.user, organizationId: req.user.organizationId, action: status === "INACTIVE" ? "STAFF_DEACTIVATED" : "STAFF_REACTIVATED", entityType: "STAFF", entityId: staff.id });
    return res.json({ success: true, status, message: `Staff account ${status.toLowerCase()}.` });
  } catch (error) {
    console.error("Update staff status error:", error);
    return res.status(500).json({ success: false, message: "Unable to update staff account status." });
  }
};

// DELETE /api/staff/:staffId
export const deleteStaffAccount = async (req, res) => {
  try {
    if (req.user.role !== "ORGANIZATION_ADMIN" || !req.user.organizationId) {
      return res.status(403).json({ success: false, message: "Only organization administrators can delete staff accounts." });
    }

    const staff = await prisma.user.findFirst({
      where: { id: req.params.staffId, organizationId: req.user.organizationId, role: "STAFF" },
      select: { id: true, name: true, email: true },
    });
    if (!staff) return res.status(404).json({ success: false, message: "Staff member not found in your organization." });

    await prisma.$transaction(async (tx) => {
      const servingToken = await tx.token.findFirst({
        where: { status: "SERVING", events: { some: { actorUserId: staff.id, eventType: "SERVING" } }, session: { organizationId: req.user.organizationId } },
        select: { id: true },
      });
      if (servingToken) {
        const error = new Error("Complete the staff member’s active token before deleting the account.");
        error.statusCode = 409;
        throw error;
      }
      await tx.user.delete({ where: { id: staff.id } });
    });

    await writeAuditLog({
      actor: req.user,
      organizationId: req.user.organizationId,
      action: "STAFF_ACCOUNT_DELETED",
      entityType: "STAFF",
      entityId: staff.id,
      details: { name: staff.name, email: staff.email },
    });
    return res.json({ success: true, message: `${staff.name}'s staff account was permanently deleted.` });
  } catch (error) {
    if (error.statusCode) return res.status(error.statusCode).json({ success: false, message: error.message });
    console.error("Delete staff account error:", error);
    return res.status(500).json({ success: false, message: "Unable to delete staff account." });
  }
};

// PATCH /api/staff/availability
export const updateStaffAvailability = async (req, res) => {
  try {
    if (req.user.role !== "STAFF" || !req.user.organizationId) return res.status(403).json({ success: false, message: "Only active staff can update their availability." });
    const { availability } = req.body;
    if (!(["ONLINE", "OFFLINE"].includes(availability))) return res.status(400).json({ success: false, message: "Choose Online or Offline availability." });

    const assignment = await prisma.staffService.findFirst({
      where: { staffId: req.user.id, service: { organizationId: req.user.organizationId, status: "ACTIVE" } },
      include: { service: { select: { id: true, name: true } }, counter: { select: { id: true, label: true } } },
    });
    const organization = await prisma.organization.findUnique({ where: { id: req.user.organizationId }, select: { timezone: true } });
    if (!assignment) return res.status(403).json({ success: false, message: "You are not assigned to an active service." });
    const today = getOrganizationDate(organization?.timezone);
    let returnedQueues = [];
    let cancelledHandoverRequests = [];
    await prisma.$transaction(async (tx) => {
      if (availability === "ONLINE") {
        const handedQueues = await tx.staffHandover.findMany({ where: { fromStaffId: req.user.id, organizationId: req.user.organizationId, status: "ACTIVE" }, select: { id: true, serviceId: true, counterId: true, toStaffId: true } });
        for (const handover of handedQueues) {
          const serving = await tx.token.findFirst({ where: { ...(handover.counterId ? { OR: [{ counterId: handover.counterId }, { counterId: null }] } : {}), status: "SERVING", session: { organizationId: req.user.organizationId, serviceId: handover.serviceId, sessionDate: today, status: "OPEN" } }, select: { id: true } });
          if (serving) {
            const conflict = new Error("Your colleague is serving a visitor at your counter. Wait for that service to finish, then go online to take your queue back.");
            conflict.statusCode = 409;
            throw conflict;
          }
          returnedQueues.push(handover);
          await tx.staffHandover.update({ where: { id: handover.id }, data: { status: "COMPLETED" } });
          await writeAuditLog({ client: tx, actor: req.user, organizationId: req.user.organizationId, action: "STAFF_HANDOVER_RETURNED", entityType: "STAFF_HANDOVER", entityId: handover.id, details: { fromStaffId: req.user.id, toStaffId: handover.toStaffId, serviceId: handover.serviceId, counterId: handover.counterId, reason: "Original staff member returned online" }, throwOnError: true });
        }
      }
      if (availability === "OFFLINE") {
        const unfinished = await tx.token.findFirst({
          where: { assignedStaffId: req.user.id, status: { in: ["CALLED", "SERVING"] }, session: { organizationId: req.user.organizationId, sessionDate: today } },
          select: { id: true },
        });
        if (unfinished) {
          const conflict = new Error("Complete or resolve your accepted token before going offline.");
          conflict.statusCode = 409;
          throw conflict;
        }
        cancelledHandoverRequests = await tx.staffHandover.findMany({
          where: { fromStaffId: req.user.id, organizationId: req.user.organizationId, status: "PENDING" },
          select: { id: true, toStaffId: true, serviceId: true },
        });
        for (const request of cancelledHandoverRequests) {
          await tx.staffHandover.update({ where: { id: request.id }, data: { status: "CANCELLED" } });
          await writeAuditLog({ client: tx, actor: req.user, organizationId: req.user.organizationId, action: "STAFF_SHIFT_HANDOVER_CANCELLED", entityType: "STAFF_HANDOVER", entityId: request.id, details: { fromStaffId: req.user.id, toStaffId: request.toStaffId, serviceId: request.serviceId, reason: "Requesting staff member went offline" }, throwOnError: true });
        }
        const coveredQueues = await tx.staffHandover.findMany({ where: { toStaffId: req.user.id, organizationId: req.user.organizationId, status: "ACTIVE" }, select: { serviceId: true, counterId: true } });
        for (const handover of coveredQueues) {
          const waiting = await tx.token.findFirst({ where: { ...(handover.counterId ? { OR: [{ counterId: handover.counterId }, { counterId: null }] } : {}), status: { in: ["WAITING", "CALLED", "SERVING"] }, session: { organizationId: req.user.organizationId, serviceId: handover.serviceId, sessionDate: today, status: "OPEN" } }, select: { id: true } });
          if (waiting) {
            const conflict = new Error("Finish the handed-over queue before going offline.");
            conflict.statusCode = 409;
            throw conflict;
          }
          await tx.staffHandover.updateMany({ where: { toStaffId: req.user.id, serviceId: handover.serviceId, counterId: handover.counterId, status: "ACTIVE" }, data: { status: "COMPLETED" } });
        }
      }
      const expectedAvailability = availability === "OFFLINE" ? "ONLINE" : "OFFLINE";
      const availabilityUpdate = await tx.user.updateMany({ where: { id: req.user.id, organizationId: req.user.organizationId, availability: expectedAvailability }, data: { availability } });
      if (availabilityUpdate.count !== 1) {
        const conflict = new Error("Your availability changed. Refresh and try again.");
        conflict.statusCode = 409;
        throw conflict;
      }
      if (availability === "ONLINE") {
        const activeShift = await tx.staffShift.findFirst({ where: { staffId: req.user.id, status: "ACTIVE" }, select: { id: true } });
        if (!activeShift) await tx.staffShift.create({ data: { staffId: req.user.id, organizationId: req.user.organizationId, serviceId: assignment.serviceId, counterId: assignment.counterId } });
      } else {
        await tx.staffShift.updateMany({ where: { staffId: req.user.id, status: "ACTIVE" }, data: { status: "ENDED", endedAt: new Date() } });
      }
    }, { isolationLevel: "Serializable" });
    await Promise.allSettled(returnedQueues.map(() => notifyOrganizationAdmins({
      organizationId: req.user.organizationId,
      type: "STAFF_HANDOVER",
      title: "Handed-over queue returned",
      message: `${req.user.name} is back online. The ${assignment.counter?.label || "handed-over"} queue for ${assignment.service.name} has returned to them.`,
    })));
    await Promise.allSettled(cancelledHandoverRequests.map((request) => createNotification({
      userId: request.toStaffId,
      type: "STAFF_HANDOVER",
      title: "Handover request cancelled",
      message: `${req.user.name} went offline before your response. The queue remains with them until a new handover request is sent.`,
    })));
    await writeAuditLog({ actor: req.user, organizationId: req.user.organizationId, action: `STAFF_WENT_${availability}`, entityType: "STAFF", entityId: req.user.id });

    // Broadcast availability change to connected visitors/staff.
    try {
      const activeSession = await prisma.queueSession.findFirst({
        where: { organizationId: req.user.organizationId, serviceId: assignment.serviceId, sessionDate: today, status: "OPEN" },
        select: { id: true },
      });
      if (activeSession) await notifyQueueVisitors(activeSession.id, { reason: "STAFF_AVAILABILITY_CHANGED", staffId: req.user.id, availability });
    } catch (broadcastError) {
      console.error("Staff availability broadcast error (non-fatal):", broadcastError.message);
    }

    return res.json({ success: true, availability });
  } catch (error) {
    console.error("Update staff availability error:", error);
    if (error.statusCode) return res.status(error.statusCode).json({ success: false, message: error.message });
    if (error.code === "P2034") return res.status(409).json({ success: false, message: "Your availability changed. Refresh and try again." });
    return res.status(500).json({
      success: false,
      message: process.env.NODE_ENV === "development" && error instanceof Error
        ? error.message
        : "Unable to update your availability.",
    });
  }
};

// ============================================================
// GET /api/staff/queue
// ============================================================

export const getStaffQueue = async (req, res) => {
  try {
    if (req.user.role !== "STAFF") {
      return res.status(403).json({
        success: false,
        message:
          "Only staff members can access the staff queue.",
      });
    }

    const organizationId = req.user.organizationId;

    if (!organizationId) {
      return res.status(403).json({
        success: false,
        message:
          "Your account is not linked to an organization.",
      });
    }

    const scopes = await getStaffQueueScopes(req.user.id, organizationId);
    if (scopes.length === 0) {
      return res.status(403).json({
        success: false,
        message:
          "You are not assigned to an active service.",
      });
    }

    const staffAccount = await prisma.user.findUnique({
      where: { id: req.user.id },
      select: { availability: true },
    });
    let savedAvailability = staffAccount?.availability || "OFFLINE";

    const organization = await prisma.organization.findUnique({ where: { id: organizationId }, select: { timezone: true } });
    const today = getOrganizationDate(organization?.timezone);

    const [sessions, pendingHandovers] = await Promise.all([
      prisma.queueSession.findMany({
        where: { organizationId, serviceId: { in: [...new Set(scopes.map((scope) => scope.serviceId))] }, sessionDate: today, status: "OPEN" },
        include: { tokens: { orderBy: [{ queueOrderAt: "asc" }, { id: "asc" }], include: { user: { select: { id: true, name: true, email: true, mobile: true } } } } },
      }),
      prisma.staffHandover.findMany({
        where: { toStaffId: req.user.id, organizationId, status: "PENDING" },
        include: { fromStaff: { select: { id: true, name: true } }, service: { select: { id: true, name: true } }, counter: { select: { id: true, label: true, location: true } } },
        orderBy: { createdAt: "asc" },
      }),
    ]);
    const formatToken = (token) => ({ id: token.id, tokenNumber: `DQ-${String(token.tokenNumber).padStart(4, "0")}`, status: token.status.charAt(0) + token.status.slice(1).toLowerCase(), issuedAt: token.issuedAt, calledAt: token.calledAt, arrivalDeadline: token.arrivalDeadline, skipReason: token.skipReason, servingAt: token.servingAt, completedAt: token.completedAt, visitor: token.user ? { id: token.user.id, name: token.user.name, email: token.user.email, mobile: token.user.mobile } : null });
    const queues = scopes.map((scope) => {
      const session = sessions.find(({ serviceId }) => serviceId === scope.serviceId);
      const tokens = (session?.tokens || []).filter((token) => !scope.counterId || !token.counterId || token.counterId === scope.counterId);
      const current = tokens.find((token) => token.status === "SERVING") || null;
      return { queueId: scope.queueId, queueType: scope.queueType, sourceStaff: scope.sourceStaff, service: { id: scope.service.id, name: scope.service.name }, counter: scope.counter ? { id: scope.counter.id, label: scope.counter.label, location: scope.counter.location } : null, availability: current ? "BUSY" : savedAvailability, currentToken: current ? formatToken(current) : null, waitingTokens: tokens.filter((token) => token.status === "WAITING").map(formatToken), acceptedTokens: tokens.filter((token) => token.status === "CALLED").map(formatToken), completedCount: tokens.filter((token) => token.status === "COMPLETED").length };
    });
    const visibleQueues = queues;
    const currentTokenExists = visibleQueues.some(({ currentToken }) => currentToken);
    if (!currentTokenExists && savedAvailability === "BUSY") {
      await prisma.user.updateMany({
        where: { id: req.user.id, availability: "BUSY" },
        data: { availability: "ONLINE" },
      });
      savedAvailability = "ONLINE";
    }

    const ownQueue = visibleQueues.find(({ queueType }) => queueType === "OWN") || visibleQueues[0];
    return res.status(200).json({ success: true, ...ownQueue, availability: currentTokenExists ? "BUSY" : savedAvailability, queues: visibleQueues, pendingHandovers });
  } catch (error) {
    console.error(
      "Get staff queue error:",
      error
    );

    return res.status(500).json({
      success: false,
      message: process.env.NODE_ENV === "development" && error instanceof Error
        ? error.message
        : "Unable to retrieve the staff queue.",
    });
  }
};

// ============================================================
// POST /api/staff/tokens/:tokenId/serve
// ============================================================

export const serveToken = async (req, res) => {
  try {
    if (req.user.role !== "STAFF") {
      return res.status(403).json({
        success: false,
        message:
          "Only staff members can serve tokens.",
      });
    }

    const { tokenId } = req.params;

    const organizationId =
      req.user.organizationId;

    if (!organizationId) {
      return res.status(403).json({
        success: false,
        message:
          "Your account is not linked to an organization.",
      });
    }

    // --------------------------------------------------------
    // Service lock
    // The staff member can only operate on their assigned service.
    // --------------------------------------------------------

    const scope = await getStaffTokenScope(req.user.id, organizationId, tokenId);
    if (!scope) {
      return res.status(403).json({
        success: false,
        message:
          "This token is not in a queue assigned or handed over to you.",
      });
    }
    const { serviceId, counterId } = scope;
    const organization = await prisma.organization.findUnique({
      where: { id: organizationId },
      select: { timezone: true },
    });
    const today = getOrganizationDate(organization?.timezone);
    // Match the queue shown on the Staff page. Without this date/open-session
    // scope, an unfinished token from an older session could block today's
    // serve action even though it is not visible in the current queue.
    const sessionScope = {
      organizationId,
      serviceId,
      sessionDate: today,
      status: "OPEN",
    };

    const availabilityRows = await prisma.$queryRaw`
      SELECT "availability"::text AS "availability" FROM "User" WHERE "id" = ${req.user.id}
    `;
    if (availabilityRows[0]?.availability !== "ONLINE") {
      return res.status(409).json({ success: false, message: "Set your availability to Online before serving a token." });
    }


    // --------------------------------------------------------
    // Serve token transaction
    // --------------------------------------------------------

    const result =
      await prisma.$transaction(
        async (tx) => {
          // Make sure there isn't already another serving token.
          const existingServingToken =
            await tx.token.findFirst({
              where: {
                assignedStaffId: req.user.id,
                session: { organizationId, sessionDate: today, status: "OPEN" },
                status: "SERVING",
              },
            });

          if (existingServingToken) {
            const error = new Error(
              "Another token is already being served."
            );

            error.statusCode = 409;

            throw error;
          }

          const token =
            await tx.token.findFirst({
              where: {
                id: tokenId,
                status: { in: ["WAITING", "CALLED"] },
                ...(counterId ? { OR: [{ counterId }, { counterId: null }] } : {}),
                session: sessionScope,
              },
            });

          if (!token) {
            const error = new Error(
              "Token not found, is not waiting, or does not belong to your assigned service."
            );

            error.statusCode = 404;

            throw error;
          }

          if (token.status === "WAITING") {
            const error = new Error("Accept this token first so the visitor’s arrival timer can start.");
            error.statusCode = 409;
            throw error;
          }

          const now = new Date();
          if (token.arrivalDeadline && token.arrivalDeadline <= now) {
            const error = new Error("The visitor’s arrival time expired. This token is being timed out.");
            error.statusCode = 409;
            throw error;
          }

          const updatedToken =
            await tx.token.update({
              where: {
                id: token.id,
              },

              data: {
                status: "SERVING",
                arrivalDeadline: null,
                servingAt: now,
                assignedStaffId: req.user.id,
                ...(counterId ? { counterId } : {}),
                updatedAt: now,
              },
            });

          await tx.$executeRaw`UPDATE "User" SET "availability" = 'BUSY' WHERE "id" = ${req.user.id}`;

          await tx.queueEvent.create({
            data: {
              tokenId: token.id,
              actorUserId: req.user.id,
              eventType: "SERVING",
              eventTime: now,
              note:
                "Token started serving by staff.",
            },
          });

          return updatedToken;
        },
        { isolationLevel: "Serializable" }
      );

    // --------------------------------------------------------
    // REALTIME UPDATE
    //
    // The database transaction has succeeded at this point.
    // Notify all active visitors in the same queue session.
    // --------------------------------------------------------

    await notifyQueueVisitors(
      result.sessionId,
      {
        reason: "QUEUE_UPDATED",
        changedTokenId: result.id,
      }
    );

    // Tell every visitor behind this one that their place and ETA changed.
    // The nearest visitor receives a clear "You're next" message.
    try {
      const [queue, averages] = await Promise.all([
        prisma.token.findMany({
          where: {
            sessionId: result.sessionId,
            status: { in: ["WAITING", "CALLED", "SERVING"] },
            ...(counterId ? { OR: [{ counterId }, { counterId: null }] } : {}),
          },
          orderBy: [{ queueOrderAt: "asc" }, { id: "asc" }],
          select: { id: true, userId: true, tokenNumber: true, counterId: true, status: true, issuedAt: true, requeuedAt: true, queueOrderAt: true, arrivalDeadline: true, servingAt: true },
        }),
        getHandlingAverages([serviceId]),
      ]);
      const averageHandlingMinutes = getAdaptiveHandlingMinutes(averages, serviceId, counterId, DEFAULT_COUNTER_HANDLING_MINUTES);
      const nextVisitors = queue.filter((token) => token.userId && token.status === "WAITING" && compareQueueOrder(token, result) > 0);
      await Promise.allSettled(nextVisitors.map((visitor, index) => {
        const ahead = queue.filter((token) => token.id !== visitor.id && compareQueueOrder(token, visitor) < 0);
        const estimatedWait = estimateQueueWaitMinutes({ token: visitor, sessionTokens: queue, averageHandlingMinutes });
        const currentTokenNumber = `DQ-${String(result.tokenNumber).padStart(4, "0")}`;
        const rank = index + 1;
        return createNotification({
          userId: visitor.userId,
          tokenId: visitor.id,
          type: rank === 1 ? "QUEUE_NEXT" : "QUEUE_PROGRESS",
          title: rank === 1 ? "You’re next in line" : "Your queue is moving",
          message: `${currentTokenNumber} is now being served. ${ahead.length} ${ahead.length === 1 ? "person is" : "people are"} ahead of you. Estimated wait: ${estimatedWait} min.`,
        });
      }));
    } catch (notificationError) {
      console.error("Queue position notification error:", notificationError);
    }

    // --------------------------------------------------------
    // VISITOR NOTIFICATION
    //
    // The token is now officially SERVING.
    // Store the notification in PostgreSQL and push it
    // immediately to the visitor through SSE.
    // --------------------------------------------------------

    if (result.userId) {
      await createNotification({
        userId: result.userId,
        tokenId: result.id,
        type: "TOKEN_SERVING",
        title:
          "Your token is now being served",
        message:
          `Token DQ-${String(result.tokenNumber).padStart(4, "0")} is now being served.`,
      });
    }

    return res.status(200).json({
      success: true,
      message:
        "Token is now being served.",

      token: {
        id: result.id,
        status: "Serving",
      },
    });
  } catch (error) {
    console.error(
      "Serve token error:",
      error
    );

    if (error.statusCode) {
      return res.status(error.statusCode).json({
        success: false,
        message: error.message,
      });
    }

    if (error.code === "P2034") {
      return res.status(409).json({
        success: false,
        message: "The queue changed while dispatching. Refresh and try again.",
      });
    }

    return res.status(500).json({
      success: false,
      message:
        "Unable to start serving the token.",
    });
  }
};

// ============================================================
// POST /api/staff/tokens/:tokenId/complete
// ============================================================

export const completeToken = async (req, res) => {
  try {
    if (req.user.role !== "STAFF") {
      return res.status(403).json({
        success: false,
        message:
          "Only staff members can complete tokens.",
      });
    }

    const { tokenId } = req.params;

    const organizationId =
      req.user.organizationId;

    if (!organizationId) {
      return res.status(403).json({
        success: false,
        message:
          "Your account is not linked to an organization.",
      });
    }

    // --------------------------------------------------------
    // Service lock
    // --------------------------------------------------------

    const scope = await getStaffTokenScope(req.user.id, organizationId, tokenId);
    if (!scope) {
      return res.status(403).json({
        success: false,
        message:
          "This token is not in a queue assigned or handed over to you.",
      });
    }
    const { serviceId, counterId } = scope;


    // --------------------------------------------------------
    // Complete token transaction
    // --------------------------------------------------------

    const result =
      await prisma.$transaction(
        async (tx) => {
          const token =
            await tx.token.findFirst({
              where: {
                id: tokenId,
                status: "SERVING",
                ...(counterId ? { counterId } : {}),

                session: {
                  organizationId,
                  serviceId,
                },
              },
            });

          if (!token) {
            const error = new Error(
              "Token not found, is not being served, or does not belong to your assigned service."
            );

            error.statusCode = 404;

            throw error;
          }

          const updatedToken =
            await tx.token.update({
              where: {
                id: token.id,
              },

              data: {
                status: "COMPLETED",
                completedAt: new Date(),
                updatedAt: new Date(),
              },
            });

          await tx.$executeRaw`UPDATE "User" SET "availability" = 'ONLINE' WHERE "id" = ${req.user.id}`;

          await tx.queueEvent.create({
            data: {
              tokenId: token.id,
              actorUserId: req.user.id,
              eventType: "COMPLETED",
              eventTime: new Date(),
              note:
                "Token completed by staff.",
            },
          });

          return updatedToken;
        }
      );

    // --------------------------------------------------------
    // REALTIME UPDATE
    //
    // Notify every active visitor in this queue session so
    // their queue position / waiting count / completed count
    // can be refreshed immediately.
    // --------------------------------------------------------

    await notifyQueueVisitors(
      result.sessionId,
      {
        reason: "QUEUE_UPDATED",
        changedTokenId: result.id,
      }
    );

    return res.status(200).json({
      success: true,
      message:
        "Token completed successfully.",

      token: {
        id: result.id,
        status: "Completed",
      },
    });
  } catch (error) {
    console.error(
      "Complete token error:",
      error
    );

    if (error.statusCode) {
      return res.status(error.statusCode).json({
        success: false,
        message: error.message,
      });
    }

    return res.status(500).json({
      success: false,
      message:
        "Unable to complete the token.",
    });
  }
};

const updateTokenDecision = async (req, res, action) => {
  try {
    if (req.user.role !== "STAFF") return res.status(403).json({ success: false, message: "Only staff members can update queue tokens." });
    const organizationId = req.user.organizationId;
    if (!organizationId) return res.status(403).json({ success: false, message: "Your account is not linked to an organization." });
    const scope = await getStaffTokenScope(req.user.id, organizationId, req.params.tokenId);
    if (!scope) return res.status(403).json({ success: false, message: "This token is not in a queue assigned or handed over to you." });
    const { serviceId, counterId } = scope;
    const organization = await prisma.organization.findUnique({
      where: { id: organizationId },
      select: { timezone: true },
    });
    const today = getOrganizationDate(organization?.timezone);
    const availabilityRows = await prisma.$queryRaw`
      SELECT "availability"::text AS "availability" FROM "User" WHERE "id" = ${req.user.id}
    `;
    if (availabilityRows[0]?.availability !== "ONLINE") return res.status(409).json({ success: false, message: "Set your availability to Online before handling queue tokens." });
    const targetStatus = action === "accept" ? "CALLED" : "SKIPPED";
    const arrivalMinutes = Number(req.body?.arrivalMinutes);
    const skipReason = typeof req.body?.reason === "string" ? req.body.reason.trim() : "";
    if (action === "accept" && (!Number.isInteger(arrivalMinutes) || arrivalMinutes < 1 || arrivalMinutes > 15)) {
      return res.status(400).json({ success: false, message: "Choose an arrival window between 1 and 15 minutes." });
    }
    if (action === "reject" && (!skipReason || skipReason.length > 300)) {
      return res.status(400).json({ success: false, message: "Choose a skip reason or enter one up to 300 characters." });
    }
    const result = await prisma.$transaction(async (tx) => {
      const queueScope = {
        ...(counterId ? { OR: [{ counterId }, { counterId: null }] } : {}),
        session: { organizationId, serviceId, sessionDate: today, status: "OPEN" },
      };
      const token = await tx.token.findFirst({
        where: {
          id: req.params.tokenId,
          status: action === "accept" ? "WAITING" : { in: ["WAITING", "CALLED"] },
          ...queueScope,
        },
      });
      if (!token) {
        const error = new Error("Token is no longer available in your assigned counter queue.");
        error.statusCode = 404;
        throw error;
      }
      if (action === "accept") {
        const activeToken = await tx.token.findFirst({
          where: { assignedStaffId: req.user.id, status: { in: ["CALLED", "SERVING"] }, session: { organizationId, sessionDate: today, status: "OPEN" } },
          select: { id: true },
        });
        if (activeToken) {
          const error = new Error("Finish the current token before accepting the next one.");
          error.statusCode = 409;
          throw error;
        }
        const nextWaitingToken = await tx.token.findFirst({
          where: { ...queueScope, status: "WAITING" },
          orderBy: [{ queueOrderAt: "asc" }, { id: "asc" }],
          select: { id: true },
        });
        if (nextWaitingToken?.id !== token.id) {
          const error = new Error("Accept tokens in queue order. The next token is at the top of the waiting list.");
          error.statusCode = 409;
          throw error;
        }
      }
      const now = new Date();
      const arrivalDeadline = action === "accept" ? new Date(now.getTime() + arrivalMinutes * 60_000) : null;
      const updated = await tx.token.update({
        where: { id: token.id },
        data: {
          status: targetStatus,
          ...(counterId ? { counterId } : {}),
          calledAt: action === "accept" ? now : token.calledAt,
          arrivalDeadline,
          skippedAt: action === "reject" ? now : null,
          skipReason: action === "reject" ? skipReason : null,
          assignedStaffId: action === "accept" ? req.user.id : null,
        },
      });
      await tx.queueEvent.create({
        data: { tokenId: token.id, actorUserId: req.user.id, eventType: action === "accept" ? "CALLED" : "SKIPPED", eventTime: now, note: action === "accept" ? `Token accepted by staff. Visitor has ${arrivalMinutes} minutes to reach the counter.` : `Token skipped by staff. Reason: ${skipReason}` },
      });
      return updated;
    }, { isolationLevel: "Serializable" });

    try {
      await notifyQueueVisitors(result.sessionId, { reason: "QUEUE_UPDATED", changedTokenId: result.id });
    } catch (notificationError) {
      console.error("Staff queue update broadcast failed:", notificationError.message);
    }
    if (action === "accept" && result.userId) {
      const assignedCounter = counterId ? await prisma.counter.findUnique({ where: { id: counterId }, select: { label: true } }) : null;
      try {
        await createNotification({
          userId: result.userId,
          tokenId: result.id,
          type: "TOKEN_CALLED",
          title: "Your token is ready",
          message: `Please reach ${assignedCounter?.label || "the designated counter"} within ${arrivalMinutes} minutes.`,
        });
      } catch (notificationError) {
        console.error("Unable to notify visitor that their token is ready:", notificationError.message);
      }
    }
    if (action === "reject" && result.userId) {
      try {
        await createNotification({
          userId: result.userId,
          tokenId: result.id,
          type: "TOKEN_REJECTED",
          title: "Your token was skipped",
          message: `Token DQ-${String(result.tokenNumber).padStart(4, "0")} was skipped. Reason: ${skipReason}`,
        });
      } catch (notificationError) {
        console.error("Unable to notify visitor that their token was skipped:", notificationError.message);
      }
    }
    return res.json({ success: true, token: { id: result.id, status: targetStatus } });
  } catch (error) {
    if (error.statusCode) return res.status(error.statusCode).json({ success: false, message: error.message });
    if (error.code === "P2034") return res.status(409).json({ success: false, message: "The queue changed. Refresh and try again." });
    console.error(`Staff token ${action} error:`, error);
    return res.status(500).json({ success: false, message: `Unable to ${action} the token.` });
  }
};

export const acceptToken = (req, res) => updateTokenDecision(req, res, "accept");
export const rejectToken = (req, res) => updateTokenDecision(req, res, "reject");

export const getStaffHistory = async (req, res) => {
  try {
    if (req.user.role !== "STAFF" || !req.user.organizationId) {
      return res.status(403).json({ success: false, message: "Only assigned staff can view task history." });
    }
    const assignment = await prisma.staffService.findFirst({
      where: { staffId: req.user.id, service: { organizationId: req.user.organizationId } },
      include: {
        service: { select: { id: true, name: true, organization: { select: { timezone: true } } } },
        counter: { select: { id: true, label: true, location: true } },
      },
    });
    if (!assignment) return res.status(403).json({ success: false, message: "Your account is not assigned to an active service." });

    let periodRange;
    try {
      periodRange = getOrganizationPeriodRange(assignment.service.organization?.timezone, req.query.month || null);
    } catch (error) {
      return res.status(400).json({ success: false, message: error.message });
    }

    const terminalEventFilter = {
      actorUserId: req.user.id,
      eventTime: { gte: periodRange.start, lt: periodRange.end },
      eventType: { in: ["COMPLETED", "SKIPPED"] },
    };
    const historyMonthEvents = await prisma.queueEvent.findMany({
      where: {
        actorUserId: req.user.id,
        eventType: { in: ["COMPLETED", "SKIPPED"] },
        token: { session: { organizationId: req.user.organizationId, serviceId: assignment.serviceId } },
      },
      select: { eventTime: true },
    });
    const monthFormatter = new Intl.DateTimeFormat("en-CA", {
      timeZone: assignment.service.organization?.timezone || "Asia/Kolkata",
      year: "numeric",
      month: "2-digit",
    });
    const currentMonthParts = Object.fromEntries(monthFormatter.formatToParts(new Date()).map(({ type, value }) => [type, value]));
    const availableMonths = new Set([`${currentMonthParts.year}-${currentMonthParts.month}`]);
    for (const event of historyMonthEvents) {
      const parts = Object.fromEntries(monthFormatter.formatToParts(event.eventTime).map(({ type, value }) => [type, value]));
      availableMonths.add(`${parts.year}-${parts.month}`);
    }
    const tokens = await prisma.token.findMany({
      where: {
        session: { organizationId: req.user.organizationId, serviceId: assignment.serviceId },
        events: { some: terminalEventFilter },
      },
      include: {
        user: { select: { name: true } },
        events: { where: terminalEventFilter, orderBy: [{ eventTime: "asc" }], select: { eventType: true, eventTime: true, note: true } },
      },
      orderBy: { issuedAt: "desc" },
    });
    const history = tokens.map((token) => ({
      id: token.id,
      tokenNumber: `DQ-${String(token.tokenNumber).padStart(4, "0")}`,
      status: token.events.at(-1)?.eventType || token.status,
      visitorName: token.user?.name || "Visitor",
      issuedAt: token.issuedAt,
      servingAt: token.servingAt,
      completedAt: token.completedAt,
      skippedAt: token.skippedAt,
      handlingMinutes: token.status === "COMPLETED" && token.servingAt && token.completedAt
        ? Math.max(0, Math.round((token.completedAt - token.servingAt) / 60000))
        : null,
      events: token.events,
    }));
    const completed = history.filter((item) => item.events.some((event) => event.eventType === "COMPLETED"));
    const durations = completed.map((item) => item.handlingMinutes).filter((value) => value !== null);
    return res.json({
      success: true,
      service: { id: assignment.service.id, name: assignment.service.name },
      counter: assignment.counter,
      period: periodRange.period,
      timezone: assignment.service.organization?.timezone || "Asia/Kolkata",
      availableMonths: [...availableMonths].sort((first, second) => second.localeCompare(first)),
      metrics: {
        completed: completed.length,
        skipped: history.filter((item) => item.events.some((event) => event.eventType === "SKIPPED")).length,
        averageHandlingMinutes: durations.length ? Math.round(durations.reduce((sum, value) => sum + value, 0) / durations.length) : null,
      },
      history,
    });
  } catch (error) {
    console.error("Staff history error:", error);
    return res.status(500).json({ success: false, message: "Unable to load your task history." });
  }
};
