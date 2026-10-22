# QueueEase API authorization matrix

All routes are mounted below `/api`. `authenticateToken` reads the HTTP-only session cookie, rejects revoked/expired sessions, and attaches the authenticated user and tenant. Organization and staff controllers then apply organization/service filters to reads and writes.

| Route group | Access | Tenant and ownership rule |
|---|---|---|
| `GET /health` | Public | Health check only. |
| `POST /auth/register`, `POST /auth/login`, `POST /auth/captcha-challenge` | Public; registration and CAPTCHA challenge creation are rate limited | Registration creates Visitors only and requires a valid one-time CAPTCHA challenge. CAPTCHA answers are hashed at rest, expire after five minutes, and are consumed on successful or unsuccessful verification. Login verifies the requested role against the account. |
| `POST /platform-access/verify-system`, `/setup`, `/login` | Public with short-lived server ticket | System credential hash and ticket are verified server-side; personal credentials are separate. |
| `POST /inquiries/organization` | Public, limited to 3 requests per IP per hour | Requires organization/contact details and a valid one-time CAPTCHA. Sends the inquiry by email to configured Platform Admin accounts and active Platform Admin profiles; it does not create or activate an organization or save a registration record. |
| `GET /organizations`, `GET /organizations/main-organizations`, `GET /organizations/main-organizations/:mainOrganizationId/organizations`, `GET /organizations/:id`, `GET /organizations/:id/services` | Public | Only active categories, organizations, and services are returned. Token creation independently revalidates the selected tenant and service. |
| `POST /organizations`, `POST /organizations/main-organizations`, `GET /organizations/platform-directory`, `GET /organizations/platform-main-organizations`, `PATCH /organizations/:id/status`, `PATCH /organizations/main-organizations/:id/status` | Platform Admin | Category and tenant lifecycle is controlled by Platform Admin; deactivation preserves records and revokes affected sessions. |
| `POST /tokens`, `GET /tokens/my`, `DELETE /tokens/:tokenId` | Authenticated Visitor | Token generation validates active organization/service; token reads and cancellation are restricted to the signed-in visitor's own tokens. One active token per visitor/service is enforced transactionally. |
| `GET /staff`, `POST /staff`, `PATCH /staff/:staffId/assignment`, `PATCH /staff/:staffId/status`, `DELETE /staff/:staffId` | Organization Admin | Staff, services, and counters are constrained to `req.user.organizationId`. Reassignment and permanent account deletion are blocked while the staff member is serving a token. Deletion removes account access and assignments while preserving queue events and token history. |
| `GET /staff/queue`, `GET /staff/history`, `PATCH /staff/availability`, staff token action routes | Staff | Every queue action validates the staff member's single assigned active service and tenant. Availability changes are limited to the signed-in staff account; `BUSY` is set by active serving work. |
| `/admin/*` | Organization Admin | Dashboard, service/counter management, token audit, and audit log are scoped to the authenticated organization. |
| `/platform-admin/*` | Platform Admin | Platform metrics, administrator assignment/current directory/history, and profile operations. Admin replacement revokes the former administrator's sessions. |
| `/notifications/*`, `/realtime/queue` | Authenticated user | Notifications and live queue updates are tied to the authenticated user. |

## Audit coverage

`QueueEvent` records token lifecycle actions. `OrganizationAdminAssignment` preserves administrator assignment/replacement history. `AuditLog` records staff creation, reassignment, status, availability changes, and account deletion; organization/category lifecycle actions; and service/counter changes. Organization Admin audit reads filter by the authenticated organization ID. Account deletion does not erase prior queue events; deleted actors are detached from those events.

## Database queries and timestamps

The application uses Prisma Client for database reads and writes, with parameterized raw SQL for audit-log access, staff availability checks, rate limiting, and a small number of grouped queries. The complete source call-site inventory is in [`database-queries.txt`](database-queries.txt); it includes file and line references. The data model is defined in `../backend/prisma/schema.prisma`, and schema changes are recorded in `../backend/prisma/migrations/`.

Persisted event and record timestamps use PostgreSQL `timestamptz` and represent absolute instants. The application uses `Asia/Kolkata` as the default organization time zone for day boundaries and displays audit and activity timestamps in IST. Audit-log queries use explicit start-inclusive and end-exclusive time bounds calculated for the organization’s local day; they do not depend on the database server’s session time zone. `QueueSession.sessionDate` is a date-only business value, not an event timestamp.

## Verification notes

This matrix documents route guards and controller filters in the current implementation. Keep it updated when adding routes. Organization inquiries are sent through the configured SMTP transport; delivery failures return an error instead of displaying a success state. Integration coverage against a configured database is still needed for end-to-end tenant-isolation verification.
