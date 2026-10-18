import bcrypt from "bcryptjs";
import prisma from "../config/prisma.js";

export const getPlatformAdminOverview = async (_req, res) => {
  try {
    const [organizations, services, staff, visitors] = await Promise.all([
      prisma.organization.count(),
      prisma.service.count(),
      prisma.user.count({ where: { role: "STAFF", status: "ACTIVE" } }),
      prisma.user.count({ where: { role: "VISITOR", status: "ACTIVE" } }),
    ]);

    return res.json({
      success: true,
      metrics: { organizations, services, staff, visitors },
    });
  } catch (error) {
    console.error("Platform admin overview error:", error);
    return res.status(500).json({ success: false, message: "Unable to load platform metrics." });
  }
};

// Deletion is intentionally limited to empty records. Queue and assignment history
// must remain intact, so populated organizations should be deactivated instead.
export const deleteMainOrganization = async (req, res) => {
  try {
    const destinationId = typeof req.body?.reassignToMainOrganizationId === "string" ? req.body.reassignToMainOrganizationId : "";
    const deleted = await prisma.$transaction(async (tx) => {
      const category = await tx.mainOrganization.findUnique({ where: { id: req.params.id }, select: { id: true, name: true } });
      if (!category) return null;
      const subOrganizations = await tx.organization.findMany({ where: { mainOrganizationId: category.id }, select: { id: true } });
      if (subOrganizations.length) {
        if (!destinationId || destinationId === category.id) return { blocked: true, subOrganizationCount: subOrganizations.length };
        const destination = await tx.mainOrganization.findFirst({ where: { id: destinationId, status: "ACTIVE" }, select: { id: true } });
        if (!destination) return { invalidDestination: true };
        await tx.organization.updateMany({ where: { mainOrganizationId: category.id }, data: { mainOrganizationId: destination.id } });
      }
      await tx.mainOrganization.delete({ where: { id: category.id } });
      return { name: category.name, movedCount: subOrganizations.length };
    }, { isolationLevel: "Serializable" });

    if (!deleted) return res.status(404).json({ success: false, message: "Organization category not found." });
    if (deleted.blocked) return res.status(409).json({ success: false, code: "CATEGORY_HAS_SUBORGANIZATIONS", subOrganizationCount: deleted.subOrganizationCount, message: "Choose an active category to move these sub-organizations into before deleting this category." });
    if (deleted.invalidDestination) return res.status(400).json({ success: false, message: "Choose a different active destination category." });
    return res.json({ success: true, message: deleted.movedCount ? `${deleted.name} was deleted. ${deleted.movedCount} sub-organization${deleted.movedCount === 1 ? " was" : "s were"} moved to the selected category; all linked records were preserved.` : `${deleted.name} was deleted.` });
  } catch (error) {
    if (error.code === "P2034") return res.status(409).json({ success: false, message: "The category changed while you were deleting it. Refresh and try again." });
    console.error("Delete organization category error:", error);
    return res.status(500).json({ success: false, message: "Unable to delete the organization category." });
  }
};

export const deleteSubOrganization = async (req, res) => {
  try {
    if (req.body?.confirmPermanentDeletion !== true) {
      return res.status(400).json({ success: false, message: "Confirm permanent deletion to remove this sub-organization and its linked data." });
    }
    const deleted = await prisma.$transaction(async (tx) => {
      const organization = await tx.organization.findUnique({ where: { id: req.params.id }, select: { id: true, name: true } });
      if (!organization) return null;
      const [services, counters, sessions, users] = await Promise.all([
        tx.service.findMany({ where: { organizationId: organization.id }, select: { id: true } }),
        tx.counter.findMany({ where: { organizationId: organization.id }, select: { id: true } }),
        tx.queueSession.findMany({ where: { organizationId: organization.id }, select: { id: true } }),
        tx.user.findMany({ where: { organizationId: organization.id }, select: { id: true } }),
      ]);
      const serviceIds = services.map(({ id }) => id);
      const counterIds = counters.map(({ id }) => id);
      const sessionIds = sessions.map(({ id }) => id);
      const userIds = users.map(({ id }) => id);
      const [assignmentHistory, auditRecords] = await Promise.all([
        tx.organizationAdminAssignment.count({ where: { organizationId: organization.id } }),
        tx.auditLog.count({ where: { organizationId: organization.id } }),
      ]);
      const tokens = sessionIds.length
        ? await tx.token.findMany({ where: { sessionId: { in: sessionIds } }, select: { id: true } })
        : [];
      const tokenIds = tokens.map(({ id }) => id);

      // Remove dependent records explicitly in FK order. Visitor accounts are
      // retained; only users whose organizationId points to this sub-organization
      // (staff and organization admins) are deleted.
      await tx.notification.deleteMany({
        where: { OR: [
          ...(tokenIds.length ? [{ tokenId: { in: tokenIds } }] : []),
          ...(userIds.length ? [{ userId: { in: userIds } }] : []),
        ] },
      });
      if (tokenIds.length) await tx.queueEvent.deleteMany({ where: { tokenId: { in: tokenIds } } });
      if (tokenIds.length) await tx.token.deleteMany({ where: { id: { in: tokenIds } } });
      await tx.organizationAdminAssignment.deleteMany({ where: { organizationId: organization.id } });
      await tx.staffService.deleteMany({ where: {
        OR: [
          ...(serviceIds.length ? [{ serviceId: { in: serviceIds } }] : []),
          ...(userIds.length ? [{ staffId: { in: userIds } }] : []),
        ],
      } });
      if (sessionIds.length) await tx.queueSession.deleteMany({ where: { id: { in: sessionIds } } });
      if (counterIds.length) await tx.counter.deleteMany({ where: { id: { in: counterIds } } });
      if (serviceIds.length) await tx.service.deleteMany({ where: { id: { in: serviceIds } } });
      await tx.auditLog.deleteMany({ where: { organizationId: organization.id } });
      if (userIds.length) {
        await tx.session.updateMany({
          where: { userId: { in: userIds }, revokedAt: null },
          data: { revokedAt: new Date() },
        });
      }
      if (userIds.length) await tx.user.deleteMany({ where: { id: { in: userIds } } });
      await tx.organization.delete({ where: { id: organization.id } });
      return { name: organization.name, counts: { accounts: userIds.length, services: serviceIds.length, counters: counterIds.length, queueSessions: sessionIds.length, tokens: tokenIds.length, assignmentHistory, auditRecords } };
    }, { isolationLevel: "Serializable" });

    if (!deleted) return res.status(404).json({ success: false, message: "Sub-organization not found." });
    return res.json({ success: true, message: `${deleted.name} and its linked data were permanently deleted.`, deleted: deleted.counts });
  } catch (error) {
    if (error.code === "P2034") return res.status(409).json({ success: false, message: "The sub-organization changed while you were deleting it. Refresh and try again." });
    console.error("Delete sub-organization error:", error);
    return res.status(500).json({ success: false, message: "Unable to delete the sub-organization." });
  }
};

export const listAssignedAdmins = async (_req, res) => {
  try {
    const assignments = await prisma.organizationAdminAssignment.findMany({
      where: { action: "ASSIGNED", adminUser: { role: "ORGANIZATION_ADMIN", status: "ACTIVE" } },
      include: {
        adminUser: { select: { id: true, name: true, email: true } },
        assignedBy: { select: { id: true, name: true, email: true } },
        organization: { select: { id: true, name: true, mainOrganization: { select: { id: true, name: true } } } },
      },
      orderBy: [{ createdAt: "desc" }, { action: "asc" }],
    });
    const admins = assignments.map((assignment) => ({
      ...assignment.adminUser,
      organization: assignment.organization,
      createdAt: assignment.createdAt,
      assignedBy: assignment.assignedBy || { name: assignment.assignedByName, email: assignment.assignedByEmail },
    }));
    return res.json({ success: true, admins });
  } catch (error) {
    console.error("List assigned admins error:", error);
    return res.status(500).json({ success: false, message: "Unable to load assigned administrators." });
  }
};

export const listAdminAssignmentHistory = async (_req, res) => {
  try {
    const assignments = await prisma.organizationAdminAssignment.findMany({
      include: {
        assignedBy: { select: { name: true, email: true } },
        organization: { select: { id: true, name: true, mainOrganization: { select: { name: true } } } },
      },
      orderBy: [{ createdAt: "desc" }, { action: "asc" }],
      take: 500,
    });
    return res.json({ success: true, history: assignments.map((item) => ({
      id: item.id,
      action: item.action,
      adminName: item.adminName,
      adminEmail: item.adminEmail,
      assignedBy: item.assignedBy || { name: item.assignedByName, email: item.assignedByEmail },
      organization: item.organization,
      createdAt: item.createdAt,
    })) });
  } catch (error) {
    console.error("Platform admin assignment history error:", error);
    return res.status(500).json({ success: false, message: "Unable to load administrator assignment history." });
  }
};

export const assignOrganizationAdmin = async (req, res) => {
  try {
    const { organizationId, name, email, temporaryPassword, systemPassword, systemEmail } = req.body;

    if ([organizationId, name, email, temporaryPassword, systemPassword].some((value) => typeof value !== "string" || !value.trim())) {
      return res.status(400).json({ success: false, message: "Organization, administrator details, and password verification are required." });
    }

    if (name.trim().length > 100 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) || temporaryPassword.length < 8) {
      return res.status(400).json({ success: false, message: "Enter a valid name and email, and a temporary password of at least 8 characters." });
    }

    const normalizedSystemEmail = typeof systemEmail === "string" ? systemEmail.trim().toLowerCase() : "";
    if (!normalizedSystemEmail || normalizedSystemEmail !== req.user.email.toLowerCase()) {
      return res.status(401).json({ success: false, code: "SYSTEM_EMAIL_MISMATCH", message: "Enter the verified Platform Admin system email." });
    }
    const platformAdmin = await prisma.platformAdminCredential.findUnique({ where: { email: normalizedSystemEmail }, select: { masterPasswordHash: true } });

    if (!platformAdmin || !(await bcrypt.compare(systemPassword, platformAdmin.masterPasswordHash))) {
      return res.status(401).json({ success: false, code: "PASSWORD_VERIFICATION_FAILED", message: "The platform administrator password is incorrect." });
    }

    const organization = await prisma.organization.findFirst({
      where: {
        id: organizationId,
        status: { in: ["ACTIVE", "PENDING"] },
        OR: [{ mainOrganizationId: null }, { mainOrganization: { is: { status: "ACTIVE" } } }],
      },
      select: { id: true, name: true },
    });

    if (!organization) {
      return res.status(404).json({ success: false, message: "Select an active sub-organization." });
    }

    const normalizedEmail = email.trim().toLowerCase();
    if (await prisma.user.findUnique({ where: { email: normalizedEmail }, select: { id: true } })) {
      return res.status(409).json({ success: false, message: "An account with this email already exists." });
    }

    const passwordHash = await bcrypt.hash(temporaryPassword, 12);
    const admin = await prisma.$transaction(async (tx) => {
      await tx.organization.update({ where: { id: organizationId }, data: { status: "ACTIVE" } });
      const currentAdmin = await tx.user.findFirst({
        where: { organizationId, role: "ORGANIZATION_ADMIN", status: "ACTIVE" },
        select: { id: true, name: true, email: true },
      });

      if (currentAdmin) {
        await tx.user.update({ where: { id: currentAdmin.id }, data: { status: "INACTIVE" } });
        await tx.session.updateMany({
          where: { userId: currentAdmin.id, revokedAt: null },
          data: { revokedAt: new Date() },
        });
        await tx.organizationAdminAssignment.create({
          data: {
            organizationId,
            adminUserId: currentAdmin.id,
            assignedById: req.user.id,
            adminName: currentAdmin.name,
            adminEmail: currentAdmin.email,
            assignedByName: req.user.name,
            assignedByEmail: req.user.email,
            action: "REPLACED",
          },
        });
      }

      const createdAdmin = await tx.user.create({
        data: {
          organizationId,
          name: name.trim(),
          email: normalizedEmail,
          passwordHash,
          role: "ORGANIZATION_ADMIN",
          status: "ACTIVE",
        },
        select: { id: true, name: true, email: true, status: true, createdAt: true },
      });

      await tx.organizationAdminAssignment.create({
        data: {
          organizationId,
          adminUserId: createdAdmin.id,
          assignedById: req.user.id,
          adminName: createdAdmin.name,
          adminEmail: createdAdmin.email,
          assignedByName: req.user.name,
          assignedByEmail: req.user.email,
          action: "ASSIGNED",
        },
      });

      return createdAdmin;
    }, { isolationLevel: "Serializable" });

    return res.status(201).json({
      success: true,
      message: "Organization administrator assigned successfully.",
      admin: { ...admin, organization },
    });
  } catch (error) {
    if (error.code === "P2002" || error.code === "P2034") {
      return res.status(409).json({ success: false, message: "This organization changed during assignment. Refresh and try again." });
    }
    console.error("Assign organization admin error:", error);
    return res.status(500).json({ success: false, message: "Unable to assign the administrator." });
  }
};

export const getPlatformAdminProfile = async (req, res) => {
  try {
    const [user, assignmentCount] = await Promise.all([
      prisma.user.findUnique({
        where: { id: req.user.id },
        select: { id: true, name: true, email: true, createdAt: true },
      }),
      prisma.organizationAdminAssignment.count({ where: { assignedById: req.user.id } }),
    ]);

    return res.json({ success: true, profile: { ...user, assignmentCount } });
  } catch (error) {
    console.error("Platform admin profile error:", error);
    return res.status(500).json({ success: false, message: "Unable to load platform admin profile." });
  }
};
