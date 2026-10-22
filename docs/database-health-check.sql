/*
  QueueEase PostgreSQL health-check query pack

  Purpose: inspect the complete application database using read-only queries.
  Compatible with PostgreSQL / pgAdmin and the Prisma schema in backend/prisma/schema.prisma.

  Safety:
  - This script does not insert, update, or delete data.
  - It intentionally does not select password hashes, session token hashes,
    password-reset token hashes, or raw audit details.
  - Some result sets contain account emails and operational data. Do not share
    unredacted exports publicly.

  Usage: open in pgAdmin Query Tool and run a section at a time, or execute the
  whole file. Each SELECT returns its own result set.
*/

BEGIN TRANSACTION READ ONLY;

-- 01. Confirm which PostgreSQL database/server is being inspected.
SELECT current_database() AS database_name,
       current_user AS database_user,
       current_setting('server_version') AS postgres_version,
       current_setting('TimeZone') AS database_timezone,
       CURRENT_TIMESTAMP AS checked_at;

-- 02. Inventory application tables and views in the public schema.
SELECT table_name, table_type
FROM information_schema.tables
WHERE table_schema = 'public'
ORDER BY table_type, table_name;

-- 03. Check Prisma migration history without exposing migration log contents.
SELECT migration_name, started_at, finished_at, rolled_back_at,
       applied_steps_count,
       CASE
         WHEN finished_at IS NOT NULL AND rolled_back_at IS NULL THEN 'APPLIED'
         WHEN rolled_back_at IS NOT NULL THEN 'ROLLED BACK'
         ELSE 'INCOMPLETE / FAILED'
       END AS migration_state
FROM public."_prisma_migrations"
ORDER BY started_at;

-- 04. Row counts for all QueueEase application tables.
SELECT 'MainOrganization' AS table_name, COUNT(*)::bigint AS row_count FROM public."MainOrganization"
UNION ALL SELECT 'Organization', COUNT(*) FROM public."Organization"
UNION ALL SELECT 'User', COUNT(*) FROM public."User"
UNION ALL SELECT 'Service', COUNT(*) FROM public."Service"
UNION ALL SELECT 'StaffService', COUNT(*) FROM public."StaffService"
UNION ALL SELECT 'Counter', COUNT(*) FROM public."Counter"
UNION ALL SELECT 'QueueSession', COUNT(*) FROM public."QueueSession"
UNION ALL SELECT 'Token', COUNT(*) FROM public."Token"
UNION ALL SELECT 'QueueEvent', COUNT(*) FROM public."QueueEvent"
UNION ALL SELECT 'Session', COUNT(*) FROM public."Session"
UNION ALL SELECT 'PasswordResetToken', COUNT(*) FROM public."PasswordResetToken"
UNION ALL SELECT 'Notification', COUNT(*) FROM public."Notification"
UNION ALL SELECT 'OrganizationAdminAssignment', COUNT(*) FROM public."OrganizationAdminAssignment"
UNION ALL SELECT 'PlatformAdminCredential', COUNT(*) FROM public."PlatformAdminCredential"
UNION ALL SELECT 'CaptchaChallenge', COUNT(*) FROM public."CaptchaChallenge"
UNION ALL SELECT 'ApiRateLimit', COUNT(*) FROM public."ApiRateLimit"
UNION ALL SELECT 'PlatformAccessTicket', COUNT(*) FROM public."PlatformAccessTicket"
UNION ALL SELECT 'RealtimeMessage', COUNT(*) FROM public."RealtimeMessage"
UNION ALL SELECT 'AuditLog', COUNT(*) FROM public."AuditLog"
ORDER BY table_name;

-- 04a. CAPTCHA challenge summary (does not expose the stored answer hashes).
SELECT COUNT(*) FILTER (WHERE expires_at > CURRENT_TIMESTAMP) AS unexpired_challenges,
       COUNT(*) FILTER (WHERE expires_at <= CURRENT_TIMESTAMP) AS expired_challenges
FROM public."CaptchaChallenge";

-- 04b. Rate-limit bucket cleanup summary (does not expose client identity hashes).
SELECT COUNT(*) AS total_buckets,
       COUNT(*) FILTER (WHERE window_start < CURRENT_TIMESTAMP - INTERVAL '24 hours') AS older_than_24_hours
FROM public."ApiRateLimit";

-- 05. Main organizations and their current status.
SELECT id, name, status, description, "createdAt", "updatedAt"
FROM public."MainOrganization"
ORDER BY name;

-- 06. Organizations with their parent organization.
SELECT o.id, o.name, o.sector, o.status, o.location, o.address,
       o."contactEmail", o.phone, o.timezone,
       mo.name AS main_organization, o."createdAt", o."updatedAt"
FROM public."Organization" AS o
LEFT JOIN public."MainOrganization" AS mo ON mo.id = o."mainOrganizationId"
ORDER BY mo.name NULLS FIRST, o.name;

-- 07. Organization overview: users, services, counters, and tokens.
SELECT o.id, o.name, o.status,
       (SELECT COUNT(*) FROM public."User" u WHERE u."organizationId" = o.id) AS user_count,
       (SELECT COUNT(*) FROM public."User" u WHERE u."organizationId" = o.id AND u.role = 'ORGANIZATION_ADMIN' AND u.status = 'ACTIVE') AS active_admin_count,
       (SELECT COUNT(*) FROM public."Service" s WHERE s."organizationId" = o.id) AS service_count,
       (SELECT COUNT(*) FROM public."Counter" c WHERE c."organizationId" = o.id) AS counter_count,
       (SELECT COUNT(*) FROM public."Token" t JOIN public."QueueSession" qs ON qs.id = t."sessionId" WHERE qs."organizationId" = o.id) AS token_count
FROM public."Organization" AS o
ORDER BY o.name;

-- 08. User directory. Password hashes are deliberately excluded.
SELECT u.id, u.name, u.email, u.mobile, u.role, u.status, u.availability,
       o.name AS organization, u."createdAt", u."updatedAt"
FROM public."User" AS u
LEFT JOIN public."Organization" AS o ON o.id = u."organizationId"
ORDER BY u.role, u.name;

-- 09. User totals by role, status, and staff availability.
SELECT role, status, availability, COUNT(*) AS account_count
FROM public."User"
GROUP BY role, status, availability
ORDER BY role, status, availability;

-- 10. Platform Admin gateway credentials joined to their personal profiles.
-- Password hashes are excluded. profile_linked = false means profile setup is not complete.
SELECT pac.id AS gateway_id, pac.name AS gateway_name, pac.email AS gateway_email,
       (pac."userId" IS NOT NULL) AS profile_linked,
       u.id AS user_id, u.name AS profile_name, u.email AS profile_email,
       u.role AS profile_role, u.status AS profile_status,
       pac."createdAt" AS gateway_created_at
FROM public."PlatformAdminCredential" AS pac
LEFT JOIN public."User" AS u ON u.id = pac."userId"
ORDER BY pac.email;

-- 11. Platform Admin user profiles that do not have a gateway credential link.
SELECT u.id, u.name, u.email, u.status, u."createdAt"
FROM public."User" AS u
LEFT JOIN public."PlatformAdminCredential" AS pac ON pac."userId" = u.id
WHERE u.role = 'PLATFORM_ADMIN' AND pac.id IS NULL
ORDER BY u.email;

-- 12. Services, descriptions, estimates, status, and related row counts.
SELECT s.id, o.name AS organization, s.name AS service, s.description,
       s."estimatedWaitMinutes", s.status,
       (SELECT COUNT(*) FROM public."Counter" c WHERE c."serviceId" = s.id) AS counter_count,
       (SELECT COUNT(*) FROM public."StaffService" ss WHERE ss."serviceId" = s.id) AS assigned_staff_count,
       (SELECT COUNT(*) FROM public."QueueSession" qs WHERE qs."serviceId" = s.id) AS queue_session_count
FROM public."Service" AS s
JOIN public."Organization" AS o ON o.id = s."organizationId"
ORDER BY o.name, s.name;

-- 13. Counters, service, organization, location, and current assignment count.
SELECT c.id, o.name AS organization, s.name AS service, c.label AS counter,
       c.location, c.status,
       (SELECT COUNT(*) FROM public."StaffService" ss WHERE ss."counterId" = c.id) AS assigned_staff_count,
       c."createdAt", c."updatedAt"
FROM public."Counter" AS c
JOIN public."Organization" AS o ON o.id = c."organizationId"
JOIN public."Service" AS s ON s.id = c."serviceId"
ORDER BY o.name, s.name, c.label;

-- 14. Staff assignments, including staff availability and assigned counter.
SELECT u.id AS staff_id, u.name AS staff_name, u.email AS staff_email,
       u.status AS staff_status, u.availability,
       o.name AS staff_organization, s.name AS assigned_service,
       c.label AS assigned_counter, c.location AS counter_location,
       ss."createdAt" AS assigned_at
FROM public."StaffService" AS ss
JOIN public."User" AS u ON u.id = ss."staffId"
JOIN public."Service" AS s ON s.id = ss."serviceId"
LEFT JOIN public."Organization" AS o ON o.id = u."organizationId"
LEFT JOIN public."Counter" AS c ON c.id = ss."counterId"
ORDER BY o.name, s.name, u.name;

-- 15. Staff accounts missing an assignment or having an inactive/invalid assignment.
SELECT u.id, u.name, u.email, u.status, u.availability,
       ss.id AS assignment_id, s.name AS assigned_service, s.status AS service_status
FROM public."User" AS u
LEFT JOIN public."StaffService" AS ss ON ss."staffId" = u.id
LEFT JOIN public."Service" AS s ON s.id = ss."serviceId"
WHERE u.role = 'STAFF'
  AND (ss.id IS NULL OR s.id IS NULL OR s.status <> 'ACTIVE' OR u.status <> 'ACTIVE')
ORDER BY u.name;

-- 16. Current staff online/busy/offline totals per organization.
SELECT COALESCE(o.name, '(no organization)') AS organization,
       u.availability, COUNT(*) AS staff_count
FROM public."User" AS u
LEFT JOIN public."Organization" AS o ON o.id = u."organizationId"
WHERE u.role = 'STAFF'
GROUP BY o.name, u.availability
ORDER BY organization, u.availability;

-- 17. Organization administrator assignment history (no password fields).
SELECT a.id, o.name AS organization, a.action,
       a."adminName", a."adminEmail", a."assignedByName", a."assignedByEmail",
       u.status AS linked_admin_status, a."createdAt"
FROM public."OrganizationAdminAssignment" AS a
JOIN public."Organization" AS o ON o.id = a."organizationId"
LEFT JOIN public."User" AS u ON u.id = a."adminUserId"
ORDER BY a."createdAt" DESC;

-- 18. Queue sessions with service and organization details.
SELECT qs.id, o.name AS organization, s.name AS service, qs."sessionDate",
       qs.status, qs."tokenSequence", qs."createdAt", qs."updatedAt"
FROM public."QueueSession" AS qs
JOIN public."Organization" AS o ON o.id = qs."organizationId"
JOIN public."Service" AS s ON s.id = qs."serviceId"
ORDER BY qs."sessionDate" DESC, o.name, s.name;

-- 19. Today's queue totals by organization and service in IST.
SELECT o.name AS organization, s.name AS service, qs.status AS session_status,
       COUNT(t.id) AS total_tokens,
       COUNT(t.id) FILTER (WHERE t.status = 'WAITING') AS waiting,
       COUNT(t.id) FILTER (WHERE t.status = 'CALLED') AS called,
       COUNT(t.id) FILTER (WHERE t.status = 'SERVING') AS serving,
       COUNT(t.id) FILTER (WHERE t.status = 'COMPLETED') AS completed,
       COUNT(t.id) FILTER (WHERE t.status = 'SKIPPED') AS skipped,
       COUNT(t.id) FILTER (WHERE t.status = 'CANCELLED') AS cancelled
FROM public."QueueSession" AS qs
JOIN public."Organization" AS o ON o.id = qs."organizationId"
JOIN public."Service" AS s ON s.id = qs."serviceId"
LEFT JOIN public."Token" AS t ON t."sessionId" = qs.id
WHERE qs."sessionDate" = (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Kolkata')::date
GROUP BY o.name, s.name, qs.status
ORDER BY o.name, s.name;

-- 20. Recent tokens with service/counter/status/timestamps. Visitor email is omitted.
SELECT t.id, o.name AS organization, s.name AS service,
       t."tokenNumber", t.status AS token_status,
       c.label AS counter, t."issuedAt", t."calledAt", t."servingAt",
       t."completedAt", t."skippedAt", t."cancelledAt"
FROM public."Token" AS t
JOIN public."QueueSession" AS qs ON qs.id = t."sessionId"
JOIN public."Organization" AS o ON o.id = qs."organizationId"
JOIN public."Service" AS s ON s.id = qs."serviceId"
LEFT JOIN public."Counter" AS c ON c.id = t."counterId"
ORDER BY t."issuedAt" DESC
LIMIT 200;

-- 21. Queue events with actor names and email addresses; no raw secrets are stored here.
SELECT e.id, e."eventTime", e."eventType", e.note,
       t."tokenNumber", u.name AS actor_name, u.email AS actor_email
FROM public."QueueEvent" AS e
JOIN public."Token" AS t ON t.id = e."tokenId"
LEFT JOIN public."User" AS u ON u.id = e."actorUserId"
ORDER BY e."eventTime" DESC
LIMIT 300;

-- 22. Notification metadata only; message contents are omitted.
SELECT n.id, u.email AS recipient_email, n.type, n.title,
       (n."readAt" IS NOT NULL) AS is_read, n."createdAt",
       t."tokenNumber"
FROM public."Notification" AS n
JOIN public."User" AS u ON u.id = n."userId"
LEFT JOIN public."Token" AS t ON t.id = n."tokenId"
ORDER BY n."createdAt" DESC
LIMIT 300;

-- 23. Login session metadata only. Session token hashes are excluded.
SELECT u.email, u.role, s.id AS session_id, s."createdAt",
       s."lastUsedAt", s."expiresAt", s."revokedAt",
       CASE
         WHEN s."revokedAt" IS NOT NULL THEN 'REVOKED'
         WHEN s."expiresAt" <= CURRENT_TIMESTAMP THEN 'EXPIRED'
         ELSE 'ACTIVE'
       END AS session_state
FROM public."Session" AS s
JOIN public."User" AS u ON u.id = s."userId"
ORDER BY s."createdAt" DESC
LIMIT 300;

-- 24. Password-reset request metadata only. Reset token hashes are excluded.
SELECT u.email, prt.id AS reset_record_id, prt."createdAt",
       prt."expiresAt", prt."usedAt",
       CASE
         WHEN prt."usedAt" IS NOT NULL THEN 'USED'
         WHEN prt."expiresAt" <= CURRENT_TIMESTAMP THEN 'EXPIRED'
         ELSE 'PENDING'
       END AS reset_state
FROM public."PasswordResetToken" AS prt
JOIN public."User" AS u ON u.id = prt."userId"
ORDER BY prt."createdAt" DESC;

-- 25. Audit-log summary; the JSON details field is deliberately excluded.
SELECT a.id, a."createdAt", a.action, a."entityType", a."entityId",
       a."actorName", a."actorEmail", o.name AS organization,
       (a.details IS NOT NULL) AS has_details
FROM public."AuditLog" AS a
LEFT JOIN public."Organization" AS o ON o.id = a."organizationId"
ORDER BY a."createdAt" DESC
LIMIT 500;

-- 26. Data-integrity check: counters whose organization differs from their service.
SELECT c.id, c.label, c."organizationId" AS counter_organization_id,
       s."organizationId" AS service_organization_id,
       c."serviceId"
FROM public."Counter" AS c
JOIN public."Service" AS s ON s.id = c."serviceId"
WHERE c."organizationId" <> s."organizationId";

-- 27. Data-integrity check: staff assignments with role/org/service mismatches.
SELECT ss.id AS assignment_id, u.id AS staff_id, u.role AS user_role,
       u."organizationId" AS staff_organization_id,
       s."organizationId" AS service_organization_id,
       ss."serviceId", ss."counterId"
FROM public."StaffService" AS ss
JOIN public."User" AS u ON u.id = ss."staffId"
JOIN public."Service" AS s ON s.id = ss."serviceId"
LEFT JOIN public."Counter" AS c ON c.id = ss."counterId"
WHERE u.role <> 'STAFF'
   OR u."organizationId" IS DISTINCT FROM s."organizationId"
   OR (ss."counterId" IS NOT NULL AND (c.id IS NULL OR c."serviceId" <> s.id));

-- 28. Data-integrity check: queue sessions whose organization differs from service.
SELECT qs.id AS queue_session_id, qs."organizationId" AS session_organization_id,
       s."organizationId" AS service_organization_id, qs."serviceId", qs."sessionDate"
FROM public."QueueSession" AS qs
JOIN public."Service" AS s ON s.id = qs."serviceId"
WHERE qs."organizationId" <> s."organizationId";

-- 29. Data-integrity check: tokens assigned to a counter for a different service.
SELECT t.id AS token_id, t."tokenNumber", t."sessionId", qs."serviceId" AS queue_service_id,
       t."counterId", c."serviceId" AS counter_service_id
FROM public."Token" AS t
JOIN public."QueueSession" AS qs ON qs.id = t."sessionId"
JOIN public."Counter" AS c ON c.id = t."counterId"
WHERE t."counterId" IS NOT NULL AND c."serviceId" <> qs."serviceId";

-- 30. Data-integrity check: platform gateway/profile email or role mismatches.
SELECT pac.email AS gateway_email, pac."userId", u.email AS profile_email,
       u.role AS profile_role, u.status AS profile_status
FROM public."PlatformAdminCredential" AS pac
JOIN public."User" AS u ON u.id = pac."userId"
WHERE lower(pac.email) <> lower(u.email) OR u.role <> 'PLATFORM_ADMIN';

-- 31. Data-integrity check: multiple active organization administrators.
SELECT "organizationId", COUNT(*) AS active_admin_count,
       ARRAY_AGG(email ORDER BY email) AS admin_emails
FROM public."User"
WHERE role = 'ORGANIZATION_ADMIN'
  AND status = 'ACTIVE'
  AND "organizationId" IS NOT NULL
GROUP BY "organizationId"
HAVING COUNT(*) > 1;

-- 32. Operational check: more than one token currently serving per counter/session.
SELECT t."sessionId", t."counterId", COUNT(*) AS serving_count,
       ARRAY_AGG(t."tokenNumber" ORDER BY t."tokenNumber") AS serving_tokens
FROM public."Token" AS t
WHERE t.status = 'SERVING'
GROUP BY t."sessionId", t."counterId"
HAVING COUNT(*) > 1;

-- 33. Operational check: status/timestamp discrepancies for tokens.
SELECT id, "tokenNumber", status, "issuedAt", "calledAt", "servingAt",
       "completedAt", "skippedAt", "cancelledAt"
FROM public."Token"
WHERE (status = 'COMPLETED' AND "completedAt" IS NULL)
   OR (status = 'SKIPPED' AND "skippedAt" IS NULL)
   OR (status = 'CANCELLED' AND "cancelledAt" IS NULL)
   OR (status = 'SERVING' AND "servingAt" IS NULL)
   OR (status = 'CALLED' AND "calledAt" IS NULL)
ORDER BY "issuedAt" DESC;

-- 34. Schema check: foreign-key constraints in the public schema.
SELECT tc.table_name, kcu.column_name, ccu.table_name AS referenced_table,
       ccu.column_name AS referenced_column, rc.delete_rule, rc.update_rule
FROM information_schema.table_constraints AS tc
JOIN information_schema.key_column_usage AS kcu
  ON tc.constraint_catalog = kcu.constraint_catalog
 AND tc.constraint_schema = kcu.constraint_schema
 AND tc.constraint_name = kcu.constraint_name
JOIN information_schema.constraint_column_usage AS ccu
  ON ccu.constraint_catalog = tc.constraint_catalog
 AND ccu.constraint_schema = tc.constraint_schema
 AND ccu.constraint_name = tc.constraint_name
JOIN information_schema.referential_constraints AS rc
  ON rc.constraint_catalog = tc.constraint_catalog
 AND rc.constraint_schema = tc.constraint_schema
 AND rc.constraint_name = tc.constraint_name
WHERE tc.constraint_schema = 'public'
  AND tc.constraint_type = 'FOREIGN KEY'
ORDER BY tc.table_name, kcu.column_name;

-- 35. Schema check: indexes for QueueEase tables.
SELECT schemaname, tablename, indexname, indexdef
FROM pg_indexes
WHERE schemaname = 'public'
ORDER BY tablename, indexname;

-- 36. Quick PostgreSQL table activity/size overview (statistics may be approximate).
SELECT relname AS table_name, n_live_tup AS estimated_live_rows,
       n_dead_tup AS estimated_dead_rows,
       pg_size_pretty(pg_total_relation_size(relid)) AS total_size
FROM pg_stat_user_tables
ORDER BY pg_total_relation_size(relid) DESC;

COMMIT;
