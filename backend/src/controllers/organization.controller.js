import prisma from "../config/prisma.js";
import { DEFAULT_TIME_ZONE } from "../config/timezone.js";
import { writeAuditLog } from "../services/audit.service.js";
import { getCounterLoadSnapshot } from "../services/counter-load.service.js";
import { formatSchedule, getEffectiveSchedule, getScheduleStatus } from "../services/schedule.service.js";

const isValidId = (id) =>
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
    id
  );

/*
|--------------------------------------------------------------------------
| GET MAIN ORGANIZATIONS
|--------------------------------------------------------------------------
| Visitor:
| Main Organization → Sub-Organization → Service
|
| Example:
| Colleges
| Hospitals
| Banks
|--------------------------------------------------------------------------
*/
export const getMainOrganizations = async (req, res) => {
  try {
    const mainOrganizations = await prisma.mainOrganization.findMany({
      where: {
        status: "ACTIVE",
      },
      select: {
        id: true,
        name: true,
        description: true,
        status: true,
        _count: {
          select: {
            organizations: true,
          },
        },
      },
      orderBy: {
        name: "asc",
      },
    });

    return res.status(200).json(
      mainOrganizations.map((mainOrganization) => ({
        id: mainOrganization.id,
        name: mainOrganization.name,
        description: mainOrganization.description,
        status: mainOrganization.status,
        subOrganizationCount: mainOrganization._count.organizations,
      }))
    );
  } catch (error) {
    console.error("Get main organizations error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Unable to retrieve main organizations",
    });
  }
};

/*
|--------------------------------------------------------------------------
| GET SUB-ORGANIZATIONS BY MAIN ORGANIZATION
|--------------------------------------------------------------------------
| Example:
|
| Main Organization: Colleges
|        ↓
| ABC College
|        ↓
| Services
|--------------------------------------------------------------------------
*/
export const getSubOrganizations = async (req, res) => {
  try {
    const { mainOrganizationId } = req.params;

    if (!isValidId(mainOrganizationId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid main organization ID",
      });
    }

    const mainOrganization = await prisma.mainOrganization.findFirst({
      where: {
        id: mainOrganizationId,
        status: "ACTIVE",
      },
      select: {
        id: true,
        name: true,
      },
    });

    if (!mainOrganization) {
      return res.status(404).json({
        success: false,
        message: "Main organization not found",
      });
    }

    const organizations = await prisma.organization.findMany({
      where: {
        mainOrganizationId,
        status: "ACTIVE",
      },
      select: {
        id: true,
        name: true,
        sector: true,
        description: true,
        location: true,
        timezone: true,
        status: true,
        _count: {
          select: {
            services: true,
          },
        },
      },
      orderBy: {
        name: "asc",
      },
    });

    return res.status(200).json({
      mainOrganization: {
        id: mainOrganization.id,
        name: mainOrganization.name,
      },
      subOrganizations: organizations.map((organization) => ({
        id: organization.id,
        name: organization.name,
        sector: organization.sector,
        description: organization.description,
        location: organization.location,
        timezone: organization.timezone,
        status: organization.status,
        serviceCount: organization._count.services,
      })),
    });
  } catch (error) {
    console.error("Get sub-organizations error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Unable to retrieve sub-organizations",
    });
  }
};

/*
|--------------------------------------------------------------------------
| GET SUB-ORGANIZATIONS
|--------------------------------------------------------------------------
| Kept for compatibility with the existing Visitor page.
|--------------------------------------------------------------------------
*/
export const getOrganizations = async (req, res) => {
  try {
    const search = req.query.search?.trim() || "";
    const sector = req.query.sector?.trim() || "";

    const organizations = await prisma.organization.findMany({
      where: {
        status: "ACTIVE",
        AND: [
          { OR: [{ mainOrganizationId: null }, { mainOrganization: { is: { status: "ACTIVE" } } }] },
          ...(sector ? [{ sector: { equals: sector, mode: "insensitive" } }] : []),
          ...(search ? [{ OR: [
            {
              name: {
                contains: search,
                mode: "insensitive",
              },
            },
            {
              sector: {
                contains: search,
                mode: "insensitive",
              },
            },
            {
              location: {
                contains: search,
                mode: "insensitive",
              },
            },
          ] }] : []),
        ],
      },

      select: {
        id: true,
        name: true,
        sector: true,
        description: true,
        location: true,

        _count: {
          select: {
            services: true,
          },
        },
      },

      orderBy: {
        name: "asc",
      },
    });

    return res.status(200).json(
      organizations.map((organization) => ({
        ...organization,
        serviceCount: organization._count.services,
        _count: undefined,
      }))
    );
  } catch (error) {
    console.error("Get organizations error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Unable to retrieve organizations",
    });
  }
};

/*
|--------------------------------------------------------------------------
| GET SINGLE SUB-ORGANIZATION
|--------------------------------------------------------------------------
*/
export const getOrganizationById = async (req, res) => {
  try {
    const { id } = req.params;

    if (!isValidId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid organization ID",
      });
    }

    const organization = await prisma.organization.findFirst({
      where: {
        id,
        status: "ACTIVE",
        OR: [
          { mainOrganizationId: null },
          { mainOrganization: { is: { status: "ACTIVE" } } },
        ],
      },

      select: {
        id: true,
        name: true,
        sector: true,
        description: true,
        location: true,
        timezone: true,
        status: true,

        mainOrganization: {
          select: {
            id: true,
            name: true,
            status: true,
          },
        },
      },
    });

    if (!organization) {
      return res.status(404).json({
        success: false,
        message: "Organization not found",
      });
    }

    return res.status(200).json(organization);
  } catch (error) {
    console.error("Get organization error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Unable to retrieve organization",
    });
  }
};

/*
|--------------------------------------------------------------------------
| GET SERVICES OF A SUB-ORGANIZATION
|--------------------------------------------------------------------------
*/
export const getOrganizationServices = async (req, res) => {
  try {
    const { id } = req.params;

    if (!isValidId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid organization ID",
      });
    }

    const organization = await prisma.organization.findFirst({
      where: {
        id,
        status: "ACTIVE",
        OR: [
          { mainOrganizationId: null },
          { mainOrganization: { is: { status: "ACTIVE" } } },
        ],
      },

      select: {
        id: true,
        name: true,
        timezone: true,
        settings: true,

        mainOrganization: {
          select: {
            id: true,
            name: true,
            status: true,
          },
        },
      },
    });

    if (!organization) {
      return res.status(404).json({
        success: false,
        message: "Organization not found",
      });
    }

    const services = await prisma.service.findMany({
      where: {
        organizationId: id,
        status: "ACTIVE",
      },

      select: {
        id: true,
        name: true,
        description: true,
        settings: true,
      },

      orderBy: {
        name: "asc",
      },
    });

    const counterLoads = await Promise.all(services.map((service) => getCounterLoadSnapshot({
      organizationId: organization.id,
      serviceId: service.id,
      timezone: organization.timezone,
    })));

    return res.status(200).json({
      organization: {
        id: organization.id,
        name: organization.name,
      },

      mainOrganization: organization.mainOrganization,

      services: services.map((service, index) => {
        const counters = counterLoads[index].counters.map((counter) => {
          const schedule = getEffectiveSchedule(service.settings, counter.id) || organization.settings?.operatingSchedule || null;
          const scheduleStatus = getScheduleStatus(schedule, organization.timezone);
          return {
            ...counter,
            schedule,
            operatingHours: formatSchedule(schedule),
            isOpen: scheduleStatus.open,
          };
        });
        // When an organization configures hours on its counters rather than
        // the service itself, still expose those hours in the visitor's
        // service summary. Counter-level hours remain visible per counter.
        const serviceSchedule = getEffectiveSchedule(service.settings) || organization.settings?.operatingSchedule || null;
        const counterSchedules = [...new Map(counters
          .filter((counter) => counter.schedule)
          .map((counter) => [JSON.stringify(counter.schedule), counter.schedule])).values()];
        const schedule = serviceSchedule || counterSchedules[0] || null;
        return {
          id: service.id,
          name: service.name,
          description: service.description,
          schedule,
          operatingHours: serviceSchedule || counterSchedules.length <= 1
            ? formatSchedule(schedule)
            : "Hours vary by counter",
          counters,
          recommendedCounterId: counterLoads[index].recommendedCounterId,
        };
      }),
    });
  } catch (error) {
    console.error("Get organization services error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Unable to retrieve organization services",
    });
  }
};

/*
|--------------------------------------------------------------------------
| CREATE ORGANIZATION
|--------------------------------------------------------------------------
| Existing functionality preserved.
|--------------------------------------------------------------------------
*/
export const createOrganization = async (req, res) => {
  try {
    const {
      name,
      sector,
      description,
      location,
      address,
      contactEmail,
      phone,
      timezone,
      mainOrganizationId,
    } = req.body;

    if (
      typeof name !== "string" ||
      !name.trim() ||
      typeof sector !== "string" ||
      !sector.trim()
    ) {
      return res.status(400).json({
        success: false,
        message: "Organization name and sector are required.",
      });
    }

    if (description != null && (typeof description !== "string" || description.length > 1000)) {
      return res.status(400).json({ success: false, message: "Organization description must be 1,000 characters or fewer." });
    }

    if (mainOrganizationId && !isValidId(mainOrganizationId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid main organization ID.",
      });
    }

    if (mainOrganizationId) {
      const mainOrganization = await prisma.mainOrganization.findFirst({
        where: {
          id: mainOrganizationId,
          status: "ACTIVE",
        },
      });

      if (!mainOrganization) {
        return res.status(404).json({
          success: false,
          message: "Main organization not found.",
        });
      }
    }

    const organization = await prisma.organization.create({
      data: {
        name: name.trim(),
        sector: sector.trim(),
        description: typeof description === "string" ? description.trim() || null : null,
        location,
        address,
        contactEmail,
        phone,
        timezone: timezone || DEFAULT_TIME_ZONE,
        mainOrganizationId: mainOrganizationId || null,
      },
    });

    await writeAuditLog({
      actor: req.user,
      organizationId: organization.id,
      action: "ORGANIZATION_CREATED",
      entityType: "ORGANIZATION",
      entityId: organization.id,
      details: { name: organization.name, status: organization.status },
    });

    return res.status(201).json({
      success: true,
      message: "Organization created successfully.",
      organization,
    });
  } catch (error) {
    if (error.code === "P2002") return res.status(409).json({ success: false, message: "An organization with that name already exists." });
    console.error("Create organization error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Unable to create organization.",
    });
  }
};

export const createMainOrganization = async (req, res) => {
  try {
    if (req.user?.role !== "PLATFORM_ADMIN") return res.status(403).json({ success: false, message: "Only Platform Admins can manage organization categories." });
    const { name, description } = req.body;
    if (typeof name !== "string" || !name.trim()) return res.status(400).json({ success: false, message: "A category name is required." });
    const mainOrganization = await prisma.mainOrganization.create({ data: { name: name.trim(), description: typeof description === "string" ? description.trim() || null : null, status: "ACTIVE" } });
    await writeAuditLog({ actor: req.user, action: "MAIN_ORGANIZATION_CREATED", entityType: "MAIN_ORGANIZATION", entityId: mainOrganization.id, details: { name: mainOrganization.name } });
    return res.status(201).json({ success: true, mainOrganization });
  } catch (error) {
    if (error.code === "P2002") return res.status(409).json({ success: false, message: "That organization category already exists." });
    console.error("Create main organization error:", error);
    return res.status(500).json({ success: false, message: "Unable to create organization category." });
  }
};

export const updateOrganizationDetails = async (req, res) => {
  try {
    if (!isValidId(req.params.id)) {
      return res.status(400).json({ success: false, message: "Invalid organization ID." });
    }

    const current = await prisma.organization.findUnique({ where: { id: req.params.id }, select: { id: true } });
    if (!current) return res.status(404).json({ success: false, message: "Organization not found." });

    const { name, sector, description, location } = req.body;
    const data = {};
    if (name !== undefined) {
      if (typeof name !== "string" || !name.trim() || name.trim().length > 120) return res.status(400).json({ success: false, message: "Organization name must be between 1 and 120 characters." });
      data.name = name.trim();
    }
    if (sector !== undefined) {
      if (typeof sector !== "string" || !sector.trim() || sector.trim().length > 100) return res.status(400).json({ success: false, message: "Enter a valid organization sector." });
      data.sector = sector.trim();
    }
    if (description !== undefined) {
      if (description !== null && (typeof description !== "string" || description.length > 1000)) return res.status(400).json({ success: false, message: "Organization description must be 1,000 characters or fewer." });
      data.description = typeof description === "string" ? description.trim() || null : null;
    }
    if (location !== undefined) {
      if (location !== null && (typeof location !== "string" || location.length > 200)) return res.status(400).json({ success: false, message: "Organization location must be 200 characters or fewer." });
      data.location = typeof location === "string" ? location.trim() || null : null;
    }
    if (!Object.keys(data).length) return res.status(400).json({ success: false, message: "Provide at least one organization detail to update." });

    const organization = await prisma.organization.update({ where: { id: current.id }, data });
    await writeAuditLog({ actor: req.user, organizationId: organization.id, action: "ORGANIZATION_DETAILS_UPDATED", entityType: "ORGANIZATION", entityId: organization.id, details: data });
    return res.json({ success: true, organization });
  } catch (error) {
    if (error.code === "P2002") return res.status(409).json({ success: false, message: "An organization with that name already exists." });
    console.error("Update organization details error:", error);
    return res.status(500).json({ success: false, message: "Unable to update organization details." });
  }
};

export const getPlatformMainOrganizations = async (req, res) => {
  try {
    if (req.user?.role !== "PLATFORM_ADMIN") return res.status(403).json({ success: false, message: "Only Platform Admins can view all organization categories." });
    const mainOrganizations = await prisma.mainOrganization.findMany({
      include: { _count: { select: { organizations: true } } },
      orderBy: { name: "asc" },
    });

    return res.json({ success: true, mainOrganizations: mainOrganizations.map(({ _count, ...item }) => ({ ...item, subOrganizationCount: _count.organizations })) });
  } catch (error) {
    console.error("Get platform organization categories error:", error);
    return res.status(500).json({ success: false, message: "Unable to load organization categories." });
  }
};

export const getPlatformOrganizations = async (req, res) => {
  try {
    if (req.user?.role !== "PLATFORM_ADMIN") return res.status(403).json({ success: false, message: "Only Platform Admins can view all organizations." });
    const organizations = await prisma.organization.findMany({
      include: { mainOrganization: { select: { id: true, name: true } }, _count: { select: { services: true, users: true } } },
      orderBy: [{ mainOrganization: { name: "asc" } }, { name: "asc" }],
    });
    return res.json({ success: true, organizations: organizations.map(({ _count, ...organization }) => ({ ...organization, serviceCount: _count.services, accountCount: _count.users })) });
  } catch (error) {
    console.error("Get platform organizations error:", error);
    return res.status(500).json({ success: false, message: "Unable to load organizations." });
  }
};

export const updateOrganizationStatus = async (req, res) => {
  try {
    if (req.user?.role !== "PLATFORM_ADMIN") return res.status(403).json({ success: false, message: "Only Platform Admins can update organization status." });
    const { status } = req.body;
    if (!isValidId(req.params.id) || !["ACTIVE", "INACTIVE"].includes(status)) return res.status(400).json({ success: false, message: "Provide a valid organization and status." });
    const organization = await prisma.organization.findUnique({ where: { id: req.params.id }, select: { id: true } });
    if (!organization) return res.status(404).json({ success: false, message: "Organization not found." });
    await prisma.$transaction(async (tx) => {
      await tx.organization.update({ where: { id: organization.id }, data: { status } });
      if (status === "INACTIVE") {
        await tx.session.updateMany({ where: { user: { organizationId: organization.id }, revokedAt: null }, data: { revokedAt: new Date() } });
      }
    });
    await writeAuditLog({ actor: req.user, organizationId: organization.id, action: status === "INACTIVE" ? "ORGANIZATION_DEACTIVATED" : "ORGANIZATION_REACTIVATED", entityType: "ORGANIZATION", entityId: organization.id });
    return res.json({ success: true, message: `Organization ${status.toLowerCase()}.`, status });
  } catch (error) {
    console.error("Update organization status error:", error);
    return res.status(500).json({ success: false, message: "Unable to update organization status." });
  }
};

export const updateMainOrganizationStatus = async (req, res) => {
  try {
    if (req.user?.role !== "PLATFORM_ADMIN") return res.status(403).json({ success: false, message: "Only Platform Admins can update organization categories." });
    const { status } = req.body;
    if (!isValidId(req.params.id) || !["ACTIVE", "INACTIVE"].includes(status)) return res.status(400).json({ success: false, message: "Provide a valid category and status." });
    const mainOrganization = await prisma.$transaction(async (tx) => {
      const updated = await tx.mainOrganization.update({ where: { id: req.params.id }, data: { status } });
      if (status === "INACTIVE") {
        await tx.session.updateMany({
          where: { user: { organization: { mainOrganizationId: req.params.id } }, revokedAt: null },
          data: { revokedAt: new Date() },
        });
      }
      return updated;
    });
    await writeAuditLog({ actor: req.user, action: status === "INACTIVE" ? "MAIN_ORGANIZATION_DEACTIVATED" : "MAIN_ORGANIZATION_REACTIVATED", entityType: "MAIN_ORGANIZATION", entityId: mainOrganization.id });
    return res.json({ success: true, mainOrganization });
  } catch (error) {
    if (error.code === "P2025") return res.status(404).json({ success: false, message: "Organization category not found." });
    console.error("Update main organization status error:", error);
    return res.status(500).json({ success: false, message: "Unable to update organization category." });
  }
};
