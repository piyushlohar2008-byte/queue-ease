# QueueEase Update 2.0

QueueEase 2.0 adds internal tools for organization administrators and staff. This update applies to the web and Android clients through the shared React interface and Express API.

## Included features

1. **Organization audit trail** — administrator changes, token recovery, staff availability, and shift handovers are recorded with actor, time, affected record, and relevant reason/details.
2. **Token recovery** — an organization administrator can restore a completed or skipped token with a required reason. The action is audited and the visitor is notified. Recovered tokens are placed at the back of the active queue.
3. **Monthly operational reports** — filter by month and service; review token totals, completion/skip/open counts, average wait, average handling time, and service/counter breakdowns.
4. **Operational health alerts** — the backend monitors queue backlog, estimated wait, and service coverage. Alerts are persisted, deduplicated with a configurable cooldown, and delivered through the existing notification center. Staff and organization administrators have a notification bell.
5. **Staff shift handover** — online staff can hand their queue to an available colleague assigned to the same service. The recipient keeps their own counter assignment, shift, and queue, and sees the handed-over counter queue as a separate list. The recipient is set online, and staff actions remain restricted to the selected/authorized queue. When the original staff member returns online, the queue goes back to their list and is removed from the covering colleague’s list; an in-progress service must finish first. A reason is recorded and notifications are sent. The handing-over staff member must resolve an accepted/serving token first.
6. **Organization settings** — configure the organization time zone, default operating hours, and operational alert thresholds. Explicit service/counter schedules keep priority over organization defaults.

The data retention and organization invitation features are not part of this release.

## Backend and database

The migrations add organization settings, token recovery and stable queue order metadata, shift/handover records, operational alert records, and queue event types.

Apply database migrations and regenerate the Prisma client before deploying the backend:

```powershell
cd backend
npx prisma migrate deploy
npx prisma generate
```

The server starts a one-minute operational alert worker. It uses each organization's configured thresholds and sends notices through the existing notification service.

## API additions

- `GET /api/admin/settings`
- `PATCH /api/admin/settings`
- `GET /api/admin/reports?month=YYYY-MM&serviceId=...`
- `POST /api/admin/tokens/:tokenId/recover`
- `GET /api/admin/operational-alerts`
- `GET /api/staff/handover-options`
- `POST /api/staff/handover`

The frontend adds administrator navigation entries for **Reports & Alerts** and **Organization Settings**, and staff/admin navigation exposes the shared notification bell.

All new endpoints require the existing role authentication and organization scoping.
