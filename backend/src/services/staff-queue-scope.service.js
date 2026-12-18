import prisma from "../config/prisma.js";

export async function getStaffQueueScopes(staffId, organizationId, client = prisma) {
  const [assignments, handovers] = await Promise.all([
    client.staffService.findMany({
      where: { staffId, service: { organizationId, status: "ACTIVE" } },
      include: { service: { select: { id: true, name: true, organization: { select: { timezone: true } } } }, counter: { select: { id: true, label: true, location: true } } },
    }),
    client.staffHandover.findMany({
      where: { toStaffId: staffId, organizationId, status: "ACTIVE", service: { status: "ACTIVE" } },
      include: { service: { select: { id: true, name: true, organization: { select: { timezone: true } } } }, counter: { select: { id: true, label: true, location: true } }, fromStaff: { select: { id: true, name: true } } },
    }),
  ]);
  return [
    ...assignments.map((assignment) => ({ ...assignment, queueId: `assigned:${assignment.serviceId}:${assignment.counterId || "all"}`, queueType: "OWN", sourceStaff: null })),
    ...handovers.map((handover) => ({ ...handover, queueId: `handover:${handover.id}`, queueType: "HANDOVER", sourceStaff: handover.fromStaff })),
  ];
}

export function tokenQueueScopeFilter(scopes) {
  return { OR: scopes.map((scope) => ({ session: { serviceId: scope.serviceId }, ...(scope.counterId ? { counterId: scope.counterId } : {}) })) };
}

export function scopeForToken(scopes, token) {
  const serviceId = token.session?.serviceId || token.serviceId;
  return scopes.find((scope) => scope.serviceId === serviceId && (!scope.counterId || !token.counterId || scope.counterId === token.counterId)) || null;
}

export async function getStaffTokenScope(staffId, organizationId, tokenId, client = prisma) {
  const scopes = await getStaffQueueScopes(staffId, organizationId, client);
  const token = await client.token.findFirst({
    where: { id: tokenId, session: { organizationId, status: "OPEN", service: { status: "ACTIVE" } } },
    select: { id: true, counterId: true, session: { select: { serviceId: true } } },
  });
  return token ? scopeForToken(scopes, token) : null;
}
