import { createHash, randomBytes } from "crypto";
import bcrypt from "bcryptjs";
import prisma from "../config/prisma.js";
import { sessionCookieOptions } from "../config/session-cookie.js";

const COOKIE_NAME = "dqms_session";
const SESSION_DURATION_MS = 24 * 60 * 60 * 1000;
const REMEMBERED_SESSION_DURATION_MS = 30 * 24 * 60 * 60 * 1000;
const hash = (value) => createHash("sha256").update(value).digest("hex");

const createSession = async (user, res, rememberMe = false) => {
  const sessionDuration = rememberMe ? REMEMBERED_SESSION_DURATION_MS : SESSION_DURATION_MS;
  const token = randomBytes(32).toString("hex");
  await prisma.session.create({
    data: { userId: user.id, tokenHash: hash(token), expiresAt: new Date(Date.now() + sessionDuration) },
  });
  res.cookie(COOKIE_NAME, token, sessionCookieOptions(sessionDuration));
};

const issueTicket = async (credential) => {
  const ticket = randomBytes(32).toString("hex");
  await prisma.platformAccessTicket.create({
    data: {
      tokenHash: hash(ticket),
      credentialId: credential.id,
      expiresAt: new Date(Date.now() + 5 * 60 * 1000),
    },
  });
  return ticket;
};

const resolveTicket = async (value) => {
  if (typeof value !== "string") return null;
  const ticketHash = hash(value);
  const ticket = await prisma.platformAccessTicket.findUnique({
    where: { tokenHash: ticketHash },
    include: { credential: { include: { user: true } } },
  });
  if (!ticket || ticket.expiresAt <= new Date()) {
    if (ticket) await prisma.platformAccessTicket.deleteMany({ where: { tokenHash: ticketHash } });
    return null;
  }
  return ticket.credential;
};

export const verifySystemCredentials = async (req, res) => {
  try {
    const { email, masterPassword } = req.body;
    if (typeof email !== "string" || typeof masterPassword !== "string" || !email.trim() || !masterPassword) {
      return res.status(400).json({ success: false, message: "System email and master password are required." });
    }
    const credential = await prisma.platformAdminCredential.findUnique({ where: { email: email.trim().toLowerCase() } });
    if (!credential || !(await bcrypt.compare(masterPassword, credential.masterPasswordHash))) {
      return res.status(401).json({ success: false, message: "System credentials could not be verified." });
    }

    let linkedUser = credential.userId
      ? await prisma.user.findUnique({ where: { id: credential.userId } })
      : null;

    // Recover credentials created before the credential-to-user link was saved.
    // Only link an existing Platform Admin account; never promote another role.
    if (!linkedUser) {
      const existingUser = await prisma.user.findUnique({ where: { email: credential.email } });
      if (existingUser && existingUser.role !== "PLATFORM_ADMIN") {
        return res.status(409).json({
          success: false,
          message: "This email is already registered as a Visitor, Staff, or Organization Admin. Platform Admin access needs a separate, unused email. Update that account in backend/.env and run the database seed again.",
        });
      }
      if (existingUser) {
        await prisma.platformAdminCredential.updateMany({
          where: { id: credential.id, userId: null },
          data: { userId: existingUser.id },
        });
        const refreshedCredential = await prisma.platformAdminCredential.findUnique({
          where: { id: credential.id },
          include: { user: true },
        });
        linkedUser = refreshedCredential?.user ?? existingUser;
      }
    }

    if (linkedUser && linkedUser.status !== "ACTIVE") {
      return res.status(403).json({ success: false, message: "This Platform Admin account is inactive. Contact your system administrator." });
    }

    return res.json({
      success: true,
      ticket: await issueTicket(credential),
      mode: linkedUser ? "personal_login" : "profile_setup",
      name: linkedUser?.name ?? credential.name,
      email: credential.email,
    });
  } catch (error) {
    console.error("System gateway verification error:", error);
    return res.status(500).json({ success: false, message: "Unable to verify system credentials." });
  }
};

export const setupPlatformAdminProfile = async (req, res) => {
  try {
    const { ticket, name, password, rememberMe } = req.body;
    if (typeof name !== "string" || !name.trim() || typeof password !== "string" || password.length < 12) {
      return res.status(400).json({ success: false, message: "Enter your name and a personal password of at least 12 characters." });
    }
    const credential = await resolveTicket(ticket);
    if (!credential) return res.status(401).json({ success: false, message: "System verification expired. Start again." });
    if (credential.userId) return res.status(409).json({ success: false, message: "A personal profile already exists. Sign in with its personal password." });

    const user = await prisma.$transaction(async (tx) => {
      const created = await tx.user.create({
        data: { name: name.trim(), email: credential.email, passwordHash: await bcrypt.hash(password, 12), role: "PLATFORM_ADMIN", status: "ACTIVE" },
        select: { id: true, name: true, email: true, role: true, status: true, organizationId: true },
      });
      await tx.platformAdminCredential.update({ where: { id: credential.id }, data: { userId: created.id } });
      return created;
    }, { isolationLevel: "Serializable" });

    await createSession(user, res, rememberMe === true);
    await prisma.platformAccessTicket.deleteMany({ where: { tokenHash: hash(ticket) } });
    return res.status(201).json({ success: true, message: "Platform admin profile created.", user });
  } catch (error) {
    if (error.code === "P2002" || error.code === "P2034") return res.status(409).json({ success: false, message: "This platform admin profile was already set up. Sign in with its personal password." });
    console.error("Platform admin profile setup error:", error);
    return res.status(500).json({ success: false, message: "Unable to set up platform admin profile." });
  }
};

export const loginPlatformAdmin = async (req, res) => {
  try {
    const { ticket, password, rememberMe } = req.body;
    if (typeof password !== "string" || !password) return res.status(400).json({ success: false, message: "Personal platform admin password is required." });
    const credential = await resolveTicket(ticket);
    if (!credential) return res.status(401).json({ success: false, message: "System verification expired. Start again." });
    if (!credential.user || !(await bcrypt.compare(password, credential.user.passwordHash))) {
      return res.status(401).json({ success: false, message: "Personal platform admin password is incorrect." });
    }
    const user = {
      id: credential.user.id,
      name: credential.user.name,
      email: credential.user.email,
      role: credential.user.role,
      status: credential.user.status,
      organizationId: null,
    };
    await createSession(user, res, rememberMe === true);
    await prisma.platformAccessTicket.deleteMany({ where: { tokenHash: hash(ticket) } });
    return res.json({ success: true, message: "Platform admin login successful.", user });
  } catch (error) {
    console.error("Platform admin personal login error:", error);
    return res.status(500).json({ success: false, message: "Unable to complete platform admin login." });
  }
};
