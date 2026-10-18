import { createHash } from "crypto";
import prisma from "../config/prisma.js";

const COOKIE_NAME = "dqms_session";

const hashSessionToken = (token) =>
  createHash("sha256").update(token).digest("hex");

export const authenticateToken = async (req, res, next) => {
  try {
    const sessionToken = req.cookies?.[COOKIE_NAME];

    if (!sessionToken) {
      return res.status(401).json({
        success: false,
        message: "Authentication session is required.",
      });
    }

    const tokenHash = hashSessionToken(sessionToken);

    const session = await prisma.session.findUnique({
      where: { tokenHash },
      include: {
        user: {
          select: {
            id: true,
            organizationId: true,
            name: true,
            email: true,
            mobile: true,
            role: true,
            status: true,
            organization: { select: { id: true, name: true, status: true, mainOrganization: { select: { status: true } } } },
            staffAssignments: {
              select: { serviceId: true, counterId: true },
              take: 2,
            },
          },
        },
      },
    });

    if (
      !session ||
      session.revokedAt ||
      session.expiresAt <= new Date()
    ) {
      return res.status(401).json({
        success: false,
        message: "Invalid or expired session.",
      });
    }

    if (!session.user || session.user.status !== "ACTIVE") {
      return res.status(401).json({
        success: false,
        message: "User account is not active or does not exist.",
      });
    }

    if (["ORGANIZATION_ADMIN", "STAFF"].includes(session.user.role)) {
      if (!session.user.organizationId || !session.user.organization) {
        return res.status(403).json({ success: false, message: "This account is no longer linked to an active organization." });
      }
      if (session.user.organization.status !== "ACTIVE" || session.user.organization.mainOrganization?.status === "INACTIVE") {
        return res.status(403).json({ success: false, message: "This organization is not active." });
      }
    }

    await prisma.session.update({
      where: { id: session.id },
      data: { lastUsedAt: new Date() },
    });

    const staffAssignments = session.user.staffAssignments || [];
    req.user = {
      ...session.user,
      assignedService: staffAssignments.length === 1 ? staffAssignments[0].serviceId : null,
      assignedCounter: staffAssignments.length === 1 ? staffAssignments[0].counterId : null,
    };

    req.session = {
      id: session.id,
      userId: session.userId,
    };

    next();
  } catch (error) {
    console.error("Authentication error:", error);

    return res.status(500).json({
      success: false,
      message: "Authentication failed.",
    });
  }
};

export const authorizeRoles = (...allowedRoles) => {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: "Authentication is required.",
      });
    }

    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: "You are not authorized to perform this action.",
      });
    }

    next();
  };
};
