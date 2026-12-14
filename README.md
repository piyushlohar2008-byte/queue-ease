# QueueEase

QueueEase is a multi-organization queue management application. Visitors choose an organization and service, join a queue, and receive live updates. Staff process a queue that is locked to one service. Organization and platform administrators have separate management permissions.

## Stack

- Frontend: React, Vite, Tailwind CSS
- Backend: Node.js, Express
- Data: PostgreSQL through Prisma
- Realtime updates: Server-sent events
- Shared realtime delivery: PostgreSQL-backed event relay (about one-second cross-process polling)
- Sensitive endpoint throttling: PostgreSQL-backed fixed-window rate limits shared by API processes, including visitor token generation
- API hardening: explicit CORS origin, bounded JSON request bodies, security response headers, and JSON error responses
- Authentication: database-backed HttpOnly cookie sessions

## Local setup

Requirements: Node.js 20.19+ (or 22.12+), PostgreSQL, and npm.

1. Create a PostgreSQL database and configure `backend/.env` from `backend/.env.example`.
   Set the SMTP values in that file to enable password recovery and organization inquiry emails. On startup the API verifies SMTP connectivity and authentication without sending a message; `/api/health` reports whether email delivery is ready. An organization inquiry is sent to the configured Platform Admin email addresses; send a real inquiry to verify end-to-end delivery with your provider.
2. Configure four platform admin accounts in `PLATFORM_ADMIN_ACCOUNTS`. Use unique emails and passwords of at least 12 characters. This JSON setting is only read by the seed command; credentials are never included in source control.
3. Install dependencies and prepare the database:

   ```powershell
   cd backend
   npm install
   npx prisma migrate deploy
   npx prisma generate
   npm run db:seed
   ```

4. Start the backend in one terminal:

   ```powershell
   cd backend
   npm run dev
   ```

5. In another terminal, configure `frontend/.env` from `frontend/.env.example`, install dependencies, and start the frontend:

   ```powershell
   cd frontend
   npm install
   npm run dev
   ```

The default frontend is `http://localhost:5173` and the API is `http://localhost:5000`. `npm run db:seed` provisions only the four platform admin credentials when the four-account JSON setting is present; it never creates organizations or services. To create the sample categories, organizations, and services for local development, explicitly allow and run the demo seed in a non-production environment:

   ```powershell
   $env:ALLOW_DEMO_SEED = "true"
   npm run db:seed:demo
   Remove-Item Env:ALLOW_DEMO_SEED
   ```

The demo seed refuses to run when `NODE_ENV=production` and requires the one-command `ALLOW_DEMO_SEED=true` opt-in. For a clean production database, run migrations and `npm run db:seed` with the real `PLATFORM_ADMIN_ACCOUNTS` configuration; this creates no demo organization data.

When deploying behind a trusted reverse proxy, set `TRUST_PROXY` in `backend/.env` to the proxy hop count or trusted proxy CIDRs so IP-based rate limits use the original client address. Leave it unset for local development.

`backend/app/main.py` is an old, standalone FastAPI sample with in-memory demo data. It is not imported, started, or used by the active Express API; queue wait estimates are handled by the Node backend. Do not expose the FastAPI sample as a production service.

## Roles

- **Visitor:** may register directly and use queue, token history, and notifications.
- **Organization Admin:** assigned to one sub-organization by a Platform Admin. Manages that organization’s staff and services.
- **Staff:** created by an Organization Admin and assigned to exactly one service. Queue API access is checked against that assignment.
- **Platform Admin:** one of four configured accounts. Assigns or replaces organization admins and views platform-wide metrics.

The login page lets users select Visitor, Admin, or Staff. Registration is deliberately visitor-only. Admin and staff role assignment is restricted to the provisioning workflows so users cannot grant themselves elevated access.

## Organization onboarding inquiries

Prospective organizations can use the **Send us an inquiry** link on the login page. The public `/register-organization` form collects organization and contact details, then sends them by email to all configured Platform Admin accounts and active Platform Admin profiles. The form does not create an organization, grant access, or save an organization record; a Platform Admin must verify the request and create/provision the organization separately. Services are configured later by that organization's administrator.

Both visitor account registration and organization inquiries use a server-generated, six-character visual CAPTCHA. Challenges are stored as hashes, expire after five minutes, are single-use, and can be refreshed. Organization inquiries are limited to three submissions per IP per hour. SMTP and database connectivity must be available for an inquiry to be accepted; failed delivery is reported to the submitter rather than shown as success.

## Recent UI and workflow updates

- Platform Admin, Organization Admin, Staff, and Visitor screens share the updated responsive QueueEase visual system while keeping their role-specific routes, data, and permissions.
- Signed-in compact navigation keeps the available link visible instead of hiding it behind a menu toggle. The organization inquiry link is available on the public login page and is not placed inside a role module.
- Organization Admins can permanently delete a staff account from staff management. Deletion is tenant-scoped, blocked while that staff member is serving a token, revokes access by removing the account/session records, and retains token history and audit history.
- Organization inquiry email contains organization and contact information. Service names are intentionally omitted because Organization Admins configure services after onboarding.

## Useful commands

```powershell
# frontend
npm run build
npm run lint

# backend
npm run dev
npm test
npm run db:seed
npm run db:seed:demo # requires ALLOW_DEMO_SEED=true and NODE_ENV other than production
npx prisma migrate deploy
npx prisma validate
```

## Project areas

- `frontend/src/pages`: user-facing screens
- `frontend/src/services`: API and authentication clients
- `backend/src/controllers`: API behavior and authorization checks
- `backend/src/routes`: HTTP route definitions
- `backend/prisma`: database schema, migrations, and sample seed data

For Firebase Cloud Messaging setup and Android release alerts, see [`docs/ANDROID_PUSH_NOTIFICATIONS.md`](docs/ANDROID_PUSH_NOTIFICATIONS.md).
## Operating schedules

Organization administrators configure operating weekdays, opening and closing times, an optional daily queue cutoff, and optional closed calendar dates for each service or counter. Token creation checks the saved schedule on the server using the organization's IANA time zone, so schedule edits and closed dates take effect without a restart. Scheduled staff availability is reconciled at backend startup and about once per minute; staff are automatically marked Offline when their assigned schedule is closed.

Visitor token endpoints require the Visitor role. Staff queue actions use separate authenticated routes and are scoped to the staff member's assignment.
