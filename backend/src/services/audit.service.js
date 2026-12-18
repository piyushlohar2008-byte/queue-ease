import prisma from "../config/prisma.js";

export async function writeAuditLog({ client = prisma, actor, organizationId = null, action, entityType, entityId = null, details = null, throwOnError = false }) {
  try {
    await client.$executeRaw`
      INSERT INTO "AuditLog" (
        "actorUserId", "actorName", "actorEmail", "organizationId",
        "action", "entityType", "entityId", "details"
      ) VALUES (
        ${actor?.id ?? null}, ${actor?.name ?? null}, ${actor?.email ?? null},
        ${organizationId}, ${action}, ${entityType}, ${entityId},
        ${details == null ? null : JSON.stringify(details)}::jsonb
      )
    `;
  } catch (error) {
    // Audit failures should be visible to operators without turning a
    // successful business action into a misleading failure response.
    console.error("Audit log write failed:", error);
    if (throwOnError) throw error;
  }
}

export async function getOrganizationAuditLogs(organizationId, adminUserId, start, end, limit = 200) {
  return prisma.$queryRaw`
    SELECT "id", "actorUserId", "actorName", "actorEmail", "action",
      "entityType", "entityId", "details", "createdAt"
    FROM "AuditLog"
    WHERE "organizationId" = ${organizationId}
      AND "createdAt" >= ${start}
      AND "createdAt" < ${end}
      AND (
        "actorUserId" = ${adminUserId}
        OR EXISTS (
          SELECT 1
          FROM "User" AS staff
          WHERE staff."id" = "AuditLog"."actorUserId"
            AND staff."organizationId" = ${organizationId}
            AND staff."role" = 'STAFF'
        )
        OR (
          "entityType" = 'STAFF'
          AND "actorEmail" IS NOT NULL
          AND NOT EXISTS (
            SELECT 1
            FROM "User" AS former_staff
            WHERE former_staff."id" = "AuditLog"."actorUserId"
          )
        )
      )
    ORDER BY "createdAt" DESC
    LIMIT ${limit}
  `;
}
