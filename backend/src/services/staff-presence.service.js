import prisma from "../config/prisma.js";
import { getEffectiveSchedule, getOperatingHoursStatus } from "./schedule.service.js";
import { publishQueueUpdate } from "./queue-update.service.js";
import { getOrganizationDate } from "./date.service.js";
import { writeAuditLog } from "./audit.service.js";

export async function enforceScheduledStaffAvailability() {
  const staff = await prisma.user.findMany({
    where: { role: "STAFF", status: "ACTIVE", availability: "ONLINE" },
    include: {
      organization: { select: { id: true, timezone: true, settings: true } },
      staffAssignments: { include: { service: { select: { id: true, settings: true } } } },
    },
  });
  const expired = staff.filter((member) => {
    const assignment = member.staffAssignments[0];
    return assignment && !getOperatingHoursStatus(getEffectiveSchedule(assignment.service.settings, assignment.counterId) || member.organization?.settings?.operatingSchedule, member.organization?.timezone).open;
  });
  const expiredIds = expired.map((member) => member.id);
  if (!expiredIds.length) return;

  await prisma.user.updateMany({ where: { id: { in: expiredIds }, availability: "ONLINE" }, data: { availability: "OFFLINE" } });

  // Broadcast SSE events and write audit logs for each auto-offlined staff member.
  for (const member of expired) {
    try {
      const assignment = member.staffAssignments[0];
      if (!assignment) continue;
      const today = getOrganizationDate(member.organization?.timezone);
      const session = await prisma.queueSession.findFirst({
        where: { organizationId: member.organizationId, serviceId: assignment.service.id, sessionDate: today, status: "OPEN" },
        select: { id: true },
      });
      if (session) await publishQueueUpdate(session.id, { reason: "STAFF_AUTO_OFFLINE", staffId: member.id, availability: "OFFLINE" });
      await writeAuditLog({ actor: { id: "SYSTEM", name: "System" }, organizationId: member.organizationId, action: "STAFF_AUTO_OFFLINE", entityType: "STAFF", entityId: member.id, details: { reason: "Operating hours ended" } });
    } catch (error) {
      console.error(`Auto-offline broadcast/audit error for staff ${member.id}:`, error.message);
    }
  }
}
