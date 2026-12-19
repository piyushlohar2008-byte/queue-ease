
import { randomBytes, createHash } from "crypto";
import bcrypt from "bcryptjs";
import prisma from "../config/prisma.js";
import { sendPasswordResetEmail } from "../config/email.js";
import { getOrganizationDate } from "../services/date.service.js";
import { writeAuditLog } from "../services/audit.service.js";
import { createNotification } from "../services/notification.service.js";
import { publishQueueUpdate } from "../services/queue-update.service.js";
import { consumeCaptchaChallenge } from "../services/captcha.service.js";
import { sessionCookieOptions } from "../config/session-cookie.js";

const SESSION_DURATION_MS = 24 * 60 * 60 * 1000;
const REMEMBERED_SESSION_DURATION_MS = 30 * 24 * 60 * 60 * 1000;
const COOKIE_NAME = "dqms_session";
const isValidEmail = (value) =>
  typeof value === "string" &&
  value.length <= 254 &&
  /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
const exceedsBcryptInputLimit = (value) => Buffer.byteLength(value, "utf8") > 72;

const hashSessionToken = (token) =>
  createHash("sha256").update(token).digest("hex");

const createUserSession = async (user, res, rememberMe = false) => {
  const sessionDuration = rememberMe ? REMEMBERED_SESSION_DURATION_MS : SESSION_DURATION_MS;
  const sessionToken = randomBytes(32).toString("hex");
  const tokenHash = hashSessionToken(sessionToken);
  const expiresAt = new Date(Date.now() + sessionDuration);

  await prisma.session.create({
    data: {
      userId: user.id,
      tokenHash,
      expiresAt,
    },
  });

  res.cookie(COOKIE_NAME, sessionToken, sessionCookieOptions(sessionDuration));
};

const publicUser = (user) => ({
  id: user.id,
  name: user.name,
  email: user.email,
  mobile: user.mobile,
  role: user.role,
  status: user.status,
  organizationId: user.organizationId ?? null,
  organization: user.organization ?? null,
  assignedService: user.assignedService ?? null,
  assignedCounter: user.assignedCounter ?? null,
});

// POST /api/auth/register
export const register = async (req, res) => {
  try {
    const { name, email, mobile, password, challengeId, captchaAnswer } = req.body;
    if (
      typeof name !== "string" ||
      !name.trim() ||
      typeof email !== "string" ||
      !email.trim() ||
      !password
    ) {
      return res.status(400).json({
        success: false,
        message: "Name, email, and password are required.",
      });
    }

    if (name.trim().length > 100) {
      return res.status(400).json({ success: false, message: "Name must be 100 characters or fewer." });
    }
    if (!isValidEmail(email.trim())) {
      return res.status(400).json({ success: false, message: "Enter a valid email address." });
    }
    if (mobile != null && (typeof mobile !== "string" || mobile.trim().length > 32)) {
      return res.status(400).json({ success: false, message: "Mobile number must be 32 characters or fewer." });
    }

    if (typeof password !== "string" || password.length < 8 || exceedsBcryptInputLimit(password)) {
      return res.status(400).json({
        success: false,
        message: "Password must be at least 8 characters and no more than 72 bytes.",
      });
    }

    if (!(await consumeCaptchaChallenge(challengeId, captchaAnswer))) {
      return res.status(400).json({ success: false, code: "CAPTCHA_INVALID", message: "Complete the security check and try again." });
    }

    const normalizedEmail = email.trim().toLowerCase();

    const existingUser = await prisma.user.findUnique({
      where: { email: normalizedEmail },
    });

    if (existingUser) {
      return res.status(409).json({
        success: false,
        message: "An account with this email already exists.",
      });
    }

    const passwordHash = await bcrypt.hash(password, 12);

    const user = await prisma.user.create({
      data: {
        name: name.trim(),
        email: normalizedEmail,
        mobile:
          typeof mobile === "string" ? mobile.trim() || null : null,
        passwordHash,
        role: "VISITOR",
        status: "ACTIVE",
      },
      select: {
        id: true,
        name: true,
        email: true,
        mobile: true,
        role: true,
        status: true,
      },
    });

    await createUserSession(user, res);

    return res.status(201).json({
      success: true,
      message: "Registration successful.",
      user,
    });
  } catch (error) {
    if (error.code === "P2002") {
      return res.status(409).json({
        success: false,
        message: "An account with this email already exists.",
      });
    }

    console.error("Registration error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to register user.",
    });
  }
};

// POST /api/auth/login
export const login = async (req, res) => {
  try {
    const { email, password, role, rememberMe } = req.body;

    const allowedRoles = {
      visitor: ["VISITOR"],
      admin: ["ORGANIZATION_ADMIN"],
      staff: ["STAFF"],
    };

    const requestedRoles = allowedRoles[String(role || "").toLowerCase()];

    if (!requestedRoles) {
      return res.status(400).json({
        success: false,
        code: "INVALID_ROLE",
        message: "Choose Visitor, Admin, or Staff to continue.",
      });
    }

    if (
      typeof email !== "string" ||
      !email.trim() ||
      typeof password !== "string" ||
      !password
    ) {
      return res.status(400).json({
        success: false,
        code: "MISSING_CREDENTIALS",
        message: "Email and password are required.",
      });
    }

    if (!isValidEmail(email.trim())) {
      return res.status(400).json({ success: false, code: "INVALID_EMAIL", message: "Enter a valid email address." });
    }

    const normalizedEmail = email.trim().toLowerCase();

    const user = await prisma.user.findUnique({
      where: { email: normalizedEmail },
    });

    // No account exists for this email.
    if (!user) {
      return res.status(404).json({
        success: false,
        code: "ACCOUNT_NOT_FOUND",
        message: "Please create an account first.",
      });
    }

    // The email exists, but the password is incorrect.
    const isPasswordValid = await bcrypt.compare(
      password,
      user.passwordHash
    );

    if (!isPasswordValid) {
      return res.status(401).json({
        success: false,
        code: "INVALID_CREDENTIALS",
        message: "Invalid email or password.",
      });
    }

    if (!requestedRoles.includes(user.role)) {
      return res.status(403).json({
        success: false,
        code: "ROLE_MISMATCH",
        message: "This account does not have the selected role.",
      });
    }

    if (user.status !== "ACTIVE") {
      return res.status(403).json({
        success: false,
        code: "ACCOUNT_INACTIVE",
        message: "This account is not active.",
      });
    }

    if (["ORGANIZATION_ADMIN", "STAFF"].includes(user.role)) {
      if (!user.organizationId) {
        return res.status(403).json({ success: false, code: "ORGANIZATION_UNLINKED", message: "This account is no longer linked to an active organization." });
      }
      const organization = await prisma.organization.findUnique({ where: { id: user.organizationId }, select: { id: true, name: true, status: true, mainOrganization: { select: { status: true } } } });
      if (!organization || organization.status !== "ACTIVE" || organization.mainOrganization?.status === "INACTIVE") {
        return res.status(403).json({ success: false, code: "ORGANIZATION_INACTIVE", message: "Your organization is not active." });
      }
      user.organization = organization;
    }

    const staffAssignments = user.role === "STAFF"
      ? await prisma.staffService.findMany({
          where: { staffId: user.id },
          select: { serviceId: true, counterId: true },
          take: 2,
        })
      : [];

    const organization = user.organizationId
      ? await prisma.organization.findUnique({ where: { id: user.organizationId }, select: { id: true, name: true } })
      : null;
    const safeUser = {
      ...publicUser({ ...user, organization }),
      assignedService: staffAssignments.length === 1 ? staffAssignments[0].serviceId : null,
      assignedCounter: staffAssignments.length === 1 ? staffAssignments[0].counterId : null,
    };

    await createUserSession(safeUser, res, rememberMe === true);

    return res.status(200).json({
      success: true,
      message: "Login successful.",
      user: safeUser,
    });
  } catch (error) {
    console.error("Login error:", error);

    return res.status(500).json({
      success: false,
      code: "SERVER_ERROR",
      message: "Unable to log in.",
    });
  }
};

// GET /api/auth/me
export const getCurrentUser = (req, res) => {
  return res.status(200).json({
    success: true,
    user: req.user,
  });
};

// POST /api/auth/logout
export const logout = async (req, res) => {
  try {
    if (req.user?.role === "STAFF") {
      const pendingRequests = await prisma.staffHandover.findMany({
        where: { fromStaffId: req.user.id, organizationId: req.user.organizationId, status: "PENDING" },
        select: { id: true, toStaffId: true },
      });
      const cancelledRequestIds = [];
      for (const request of pendingRequests) {
        const cancelled = await prisma.staffHandover.updateMany({ where: { id: request.id, status: "PENDING" }, data: { status: "CANCELLED" } });
        if (cancelled.count) cancelledRequestIds.push(request.toStaffId);
      }
      await Promise.allSettled(cancelledRequestIds.map((userId) => createNotification({
        userId,
        type: "STAFF_HANDOVER",
        title: "Handover request cancelled",
        message: `${req.user.name} signed out before your response. The queue remains with them until a new handover request is sent.`,
      })));
      const markedOffline = await prisma.user.updateMany({
        where: { id: req.user.id, availability: "ONLINE" },
        data: { availability: "OFFLINE" },
      });
      if (markedOffline.count) {
        try {
          const assignment = await prisma.staffService.findFirst({
            where: { staffId: req.user.id, service: { status: "ACTIVE" } },
            select: { serviceId: true, service: { select: { organizationId: true, organization: { select: { timezone: true } } } } },
          });
          if (assignment) {
            const session = await prisma.queueSession.findFirst({
              where: {
                organizationId: assignment.service.organizationId,
                serviceId: assignment.serviceId,
                sessionDate: getOrganizationDate(assignment.service.organization.timezone),
                status: "OPEN",
              },
              select: { id: true },
            });
            if (session) await publishQueueUpdate(session.id, { reason: "STAFF_AVAILABILITY_CHANGED", staffId: req.user.id, availability: "OFFLINE" });
          }
          await writeAuditLog({ actor: req.user, organizationId: assignment?.service.organizationId || req.user.organizationId, action: "STAFF_WENT_OFFLINE_ON_LOGOUT", entityType: "STAFF", entityId: req.user.id });
        } catch (presenceError) {
          console.error("Staff offline-on-logout notification error:", presenceError.message);
        }
      }
    }
    const sessionToken = req.cookies?.[COOKIE_NAME];

    if (sessionToken) {
      const tokenHash = hashSessionToken(sessionToken);

      await prisma.session.updateMany({
        where: {
          tokenHash,
          revokedAt: null,
        },
        data: {
          revokedAt: new Date(),
        },
      });
    }

    res.clearCookie(COOKIE_NAME, sessionCookieOptions());

    return res.status(200).json({
      success: true,
      message: "Logout successful.",
    });
  } catch (error) {
    console.error("Logout error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to log out.",
    });
  }
};

// DELETE /api/auth/me
export const deleteAccount = async (req, res) => {
  try {
    const userId = req.user.id;

    await prisma.user.delete({
      where: {
        id: userId,
      },
    });

    res.clearCookie(COOKIE_NAME, sessionCookieOptions());

    return res.status(200).json({
      success: true,
      message: "Account permanently deleted.",
    });
  } catch (error) {
    console.error("Delete account error:", error);

    if (error.code === "P2003") {
      return res.status(409).json({
        success: false,
        message:
          "This account is linked to records that prevent deletion. Resolve those links before deleting the account.",
      });
    }

    if (error.code === "P2025") {
      return res.status(404).json({
        success: false,
        message: "Account not found.",
      });
    }

    return res.status(500).json({
      success: false,
      message: "Unable to delete the account.",
    });
  }
};

export const changePassword = async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;
    if (typeof currentPassword !== "string" || !currentPassword || typeof newPassword !== "string" || newPassword.length < 8 || exceedsBcryptInputLimit(newPassword)) {
      return res.status(400).json({ success: false, message: "Enter your current password and a new password of at least 8 characters and no more than 72 bytes." });
    }

    const user = await prisma.user.findUnique({ where: { id: req.user.id }, select: { passwordHash: true } });
    if (!user || !(await bcrypt.compare(currentPassword, user.passwordHash))) {
      return res.status(401).json({ success: false, message: "Your current password is incorrect." });
    }

    const passwordHash = await bcrypt.hash(newPassword, 12);
    await prisma.$transaction([
      prisma.user.update({ where: { id: req.user.id }, data: { passwordHash } }),
      prisma.session.updateMany({
        where: { userId: req.user.id, revokedAt: null, id: { not: req.session.id } },
        data: { revokedAt: new Date() },
      }),
      prisma.passwordResetToken.deleteMany({ where: { userId: req.user.id } }),
    ]);

    return res.json({ success: true, message: "Password updated. Other active sessions were signed out." });
  } catch (error) {
    console.error("Change password error:", error);
    return res.status(500).json({ success: false, message: "Unable to update password." });
  }
};


// POST /api/auth/forgot-password
export const forgotPassword = async (req, res) => {
  const genericResponse = {
    success: true,
    message:
      "If an account exists with that email, a password-reset link has been sent.",
  };

  try {
    const { email } = req.body;

    if (typeof email !== "string" || !isValidEmail(email.trim())) {
      return res.status(400).json({
        success: false,
        message: "Please enter a valid email address.",
      });
    }

    const normalizedEmail = email.trim().toLowerCase();

    const user = await prisma.user.findUnique({
      where: { email: normalizedEmail },
      select: { id: true, email: true },
    });

    // Use the same response whether the account exists or not.
    if (!user) {
      return res.status(200).json(genericResponse);
    }

    const rawToken = randomBytes(32).toString("hex");
    const tokenHash = createHash("sha256")
      .update(rawToken)
      .digest("hex");

    const expiresAt = new Date(Date.now() + 15 * 60 * 1000);

    await prisma.$transaction([
      // Invalidate any older reset links for this user.
      prisma.passwordResetToken.deleteMany({
        where: { userId: user.id },
      }),
      prisma.passwordResetToken.create({
        data: {
          id: randomBytes(16).toString("hex"),
          userId: user.id,
          tokenHash,
          expiresAt,
        },
      }),
    ]);

    const frontendUrl = process.env.FRONTEND_URL;

    if (!frontendUrl) {
      throw new Error("FRONTEND_URL is not configured.");
    }

    const resetUrl = `${frontendUrl}/reset-password?token=${rawToken}`;

    try {
      await sendPasswordResetEmail(user.email, resetUrl);
    } catch (emailError) {
      // Remove the unused token if the email could not be sent.
      await prisma.passwordResetToken.deleteMany({
        where: { tokenHash },
      });
      // Preserve the same response for existing and unknown accounts.
      console.error("Password recovery email delivery failed:", emailError.message);
    }

    return res.status(200).json(genericResponse);
  } catch (error) {
    console.error("Forgot password error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to process the password-reset request.",
    });
  }
};

// POST /api/auth/reset-password
export const resetPassword = async (req, res) => {
  try {
    const { token, password } = req.body;

    if (
      typeof token !== "string" ||
      !token.trim() ||
      typeof password !== "string" ||
      !password
    ) {
      return res.status(400).json({
        success: false,
        message: "Reset token and new password are required.",
      });
    }

    if (password.length < 8 || exceedsBcryptInputLimit(password)) {
      return res.status(400).json({
        success: false,
        message: "Password must be at least 8 characters and no more than 72 bytes.",
      });
    }

    const tokenHash = createHash("sha256")
      .update(token)
      .digest("hex");

    const now = new Date();

    const resetRecord = await prisma.passwordResetToken.findFirst({
      where: {
        tokenHash,
        usedAt: null,
        expiresAt: { gt: now },
      },
      select: { id: true, userId: true },
    });

    if (!resetRecord) {
      return res.status(400).json({
        success: false,
        code: "INVALID_OR_EXPIRED_TOKEN",
        message: "This password-reset link is invalid or has expired.",
      });
    }

    const passwordHash = await bcrypt.hash(password, 12);

    await prisma.$transaction(async (tx) => {
      // Claim the token only if it is still unused and unexpired.
      const claimed = await tx.passwordResetToken.updateMany({
        where: {
          id: resetRecord.id,
          usedAt: null,
          expiresAt: { gt: new Date() },
        },
        data: { usedAt: new Date() },
      });

      if (claimed.count !== 1) {
        throw new Error("RESET_TOKEN_ALREADY_USED");
      }

      await tx.user.update({
        where: { id: resetRecord.userId },
        data: { passwordHash },
      });

      // Invalidate any other reset links and existing login sessions.
      await tx.passwordResetToken.deleteMany({
        where: {
          userId: resetRecord.userId,
          id: { not: resetRecord.id },
        },
      });

      await tx.session.updateMany({
        where: {
          userId: resetRecord.userId,
          revokedAt: null,
        },
        data: { revokedAt: new Date() },
      });
    });

    return res.status(200).json({
      success: true,
      message: "Password reset successful. Please log in with your new password.",
    });
  } catch (error) {
    if (error.message === "RESET_TOKEN_ALREADY_USED") {
      return res.status(400).json({
        success: false,
        code: "INVALID_OR_EXPIRED_TOKEN",
        message: "This password-reset link is invalid or has expired.",
      });
    }

    console.error("Reset password error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to reset the password.",
    });
  }
};

export const createCaptchaChallenge = async (_req, res) => {
  try {
    const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    const bytes = randomBytes(6);
    const answer = Array.from(bytes, (byte) => alphabet[byte % alphabet.length]).join("");
    const characters = [...answer].map((character, index) => {
      const x = 34 + index * 36;
      const rotation = (bytes[index] % 19) - 9;
      return `<text x="${x}" y="49" transform="rotate(${rotation} ${x} 42)" fill="#${["1d4ed8", "4338ca", "0f766e", "7c3aed"][index % 4]}" font-family="monospace" font-size="30" font-weight="700">${character}</text>`;
    }).join("");
    const noise = Array.from(randomBytes(12), (byte, index) => {
      const x = 8 + (byte * (index + 3)) % 224;
      const y = 6 + (byte * (index + 5)) % 54;
      return `<circle cx="${x}" cy="${y}" r="1.4" fill="#94a3b8" opacity=".55"/>`;
    }).join("");
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="250" height="72" viewBox="0 0 250 72"><rect width="250" height="72" rx="12" fill="#f8fafc"/><path d="M8 54 Q70 10 130 48 T242 18 M4 20 Q90 65 246 38" fill="none" stroke="#cbd5e1" stroke-width="1.5" opacity=".7"/>${noise}${characters}</svg>`;
    const challenge = `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
    const id = randomBytes(24).toString("hex");
    await prisma.captchaChallenge.create({
      data: { id, answerHash: hashSessionToken(answer), expiresAt: new Date(Date.now() + 5 * 60 * 1000) },
    });
    return res.json({ success: true, challengeId: id, challenge, expiresInSeconds: 300 });
  } catch (error) {
    console.error("Create CAPTCHA challenge error:", error);
    return res.status(500).json({ success: false, message: "Unable to create a security check." });
  }
};
