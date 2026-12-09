import "dotenv/config";
import bcrypt from "bcryptjs";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();
const seedDemoData = process.argv.includes("--demo");

if (seedDemoData && process.env.NODE_ENV === "production") {
  throw new Error("Demo data seeding is disabled in production.");
}

if (seedDemoData && process.env.ALLOW_DEMO_SEED !== "true") {
  throw new Error("Demo data seeding requires ALLOW_DEMO_SEED=true.");
}

const mainOrganizations = [
  {
    id: "20000000-0000-4000-8000-000000000001",
    name: "Colleges",
    description: "Main organization category for colleges and educational institutions.",
  },
  {
    id: "20000000-0000-4000-8000-000000000002",
    name: "Hospitals",
    description: "Main organization category for hospitals and healthcare institutions.",
  },
  {
    id: "20000000-0000-4000-8000-000000000003",
    name: "Banks",
    description: "Main organization category for banks and financial institutions.",
  },
  {
    id: "20000000-0000-4000-8000-000000000004",
    name: "Government Offices",
    description: "Main organization category for government and public service offices.",
  },
  {
    id: "20000000-0000-4000-8000-000000000005",
    name: "Other Services",
    description: "Main organization category for general and community services.",
  },
];

const organizations = [
  {
    id: "10000000-0000-4000-8000-000000000001",
    name: "ABC College",
    sector: "Colleges",
    description:
      "Manage admissions, accounts and examination-related services.",
    location: "Kolhapur, Maharashtra",
    services: [
      {
        name: "Admissions",
        description:
          "Admission enquiries, applications and document verification.",
        estimatedWaitMinutes: 15,
      },
      {
        name: "Accounts Section",
        description:
          "Fee payments, receipts and account-related enquiries.",
        estimatedWaitMinutes: 10,
      },
      {
        name: "Examination Section",
        description:
          "Examination forms, results and other exam-related support.",
        estimatedWaitMinutes: 20,
      },
    ],
  },

  {
    id: "10000000-0000-4000-8000-000000000002",
    name: "City Care Hospital",
    sector: "Hospitals",
    description:
      "Access patient registration and doctor consultation services.",
    location: "Kolhapur, Maharashtra",
    services: [
      {
        name: "Patient Registration",
        description:
          "New patient registration and appointment enquiries.",
        estimatedWaitMinutes: 12,
      },
      {
        name: "Doctor Consultation",
        description:
          "Queue for a scheduled doctor consultation.",
        estimatedWaitMinutes: 25,
      },
    ],
  },

  {
    id: "10000000-0000-4000-8000-000000000003",
    name: "National Bank",
    sector: "Banks",
    description:
      "Get assistance with banking and customer support services.",
    location: "Pune, Maharashtra",
    services: [
      {
        name: "Cash Counter",
        description:
          "Cash deposits, withdrawals and other counter services.",
        estimatedWaitMinutes: 8,
      },
      {
        name: "Customer Support",
        description:
          "Assistance with accounts, cards and general banking queries.",
        estimatedWaitMinutes: 15,
      },
    ],
  },

  {
    id: "10000000-0000-4000-8000-000000000004",
    name: "District Service Center",
    sector: "Government Offices",
    description:
      "Access document and other public service facilities.",
    location: "Kolhapur, Maharashtra",
    services: [
      {
        name: "Document Services",
        description:
          "Document submissions, verification and public enquiries.",
        estimatedWaitMinutes: 20,
      },
    ],
  },

  {
    id: "10000000-0000-4000-8000-000000000005",
    name: "Community Service Hub",
    sector: "Other Services",
    description:
      "Get help with general enquiries and community services.",
    location: "Sangli, Maharashtra",
    services: [
      {
        name: "General Help Desk",
        description:
          "General enquiries and community support.",
        estimatedWaitMinutes: 10,
      },
    ],
  },
];

async function main() {
  if (seedDemoData) {
    /*
     * STEP 1
     * Create the Main Organizations.
     */
    for (const mainOrganization of mainOrganizations) {
      await prisma.mainOrganization.upsert({
        where: {
          id: mainOrganization.id,
        },
        update: {
          name: mainOrganization.name,
          description: mainOrganization.description,
          status: "ACTIVE",
        },
        create: {
          id: mainOrganization.id,
          name: mainOrganization.name,
          description: mainOrganization.description,
          status: "ACTIVE",
        },
      });
    }

    /*
     * STEP 2
     * Create/update Sub-Organizations and connect
     * each one to its Main Organization.
     */
    for (const organizationData of organizations) {
      const { services, ...organization } = organizationData;

      const mainOrganization = mainOrganizations.find(
        (mainOrg) => mainOrg.name === organization.sector
      );

      if (!mainOrganization) {
        throw new Error(
          `Main Organization not found for sector: ${organization.sector}`
        );
      }

      await prisma.organization.upsert({
        where: {
          id: organization.id,
        },

        update: {
          name: organization.name,
          sector: organization.sector,
          description: organization.description,
          location: organization.location,
          status: "ACTIVE",
          mainOrganizationId: mainOrganization.id,
        },

        create: {
          ...organization,
          status: "ACTIVE",
          mainOrganizationId: mainOrganization.id,
        },
      });

      /*
       * STEP 3
       * Create/update services belonging to this
       * Sub-Organization.
       */
      for (const service of services) {
        await prisma.service.upsert({
          where: {
            organizationId_name: {
              organizationId: organization.id,
              name: service.name,
            },
          },

          update: {
            description: service.description,
            estimatedWaitMinutes: service.estimatedWaitMinutes,
            status: "ACTIVE",
          },

          create: {
            ...service,
            organizationId: organization.id,
            status: "ACTIVE",
          },
        });
      }
    }
  }

  const platformAdminConfig = process.env.PLATFORM_ADMIN_ACCOUNTS;
  if (!seedDemoData && platformAdminConfig) {
    let platformAdmins;
    try {
      platformAdmins = JSON.parse(platformAdminConfig);
    } catch {
      throw new Error("PLATFORM_ADMIN_ACCOUNTS must be a valid JSON array.");
    }
    if (!Array.isArray(platformAdmins) || platformAdmins.length !== 4) {
      throw new Error("PLATFORM_ADMIN_ACCOUNTS must contain exactly four administrator records.");
    }

    for (const [index, account] of platformAdmins.entries()) {
      const name = typeof account.name === "string" ? account.name.trim() : "";
      const email = typeof account.email === "string" ? account.email.trim().toLowerCase() : "";
      const masterPassword = typeof account.masterPassword === "string" ? account.masterPassword : "";
      if (!name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || masterPassword.length < 12) {
        throw new Error(`Platform admin ${index + 1} needs a name, valid email, and system master password of at least 12 characters.`);
      }

      const masterPasswordHash = await bcrypt.hash(masterPassword, 12);
      await prisma.platformAdminCredential.upsert({
        where: { email },
        update: { name, masterPasswordHash },
        create: { name, email, masterPasswordHash },
      });
    }

    // Remove stale gateway records that have no linked Platform Admin user.
    // This lets a local setup correct an email collision without leaving an
    // obsolete, unusable system credential behind. Linked admin accounts are
    // preserved even if their email is later removed from the seed config.
    const configuredAdminEmails = platformAdmins.map((account) => account.email.trim().toLowerCase());
    await prisma.platformAdminCredential.deleteMany({
      where: {
        email: { notIn: configuredAdminEmails },
        userId: null,
      },
    });

    console.log("Four platform administrator accounts seeded.");
  } else if (!seedDemoData) {
    console.warn("Platform administrator accounts were not seeded. Configure PLATFORM_ADMIN_ACCOUNTS with exactly four accounts before running the platform admin module.");
  }

  if (seedDemoData) {
    console.log("Demo organizations and services seeded successfully.");
  } else if (platformAdminConfig) {
    console.log("Configured platform administrator credentials seeded; demo data was skipped.");
  } else {
    console.log("Demo data was skipped. Set PLATFORM_ADMIN_ACCOUNTS to provision administrators.");
  }
}

main()
  .catch((error) => {
    console.error("Seeding failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
