-- The prior migration interpreted legacy timestamp-without-time-zone values
-- as IST. JavaScript Date values were stored as UTC wall time, so restore
-- those instants for records present at the migration boundary. AuditLog and
-- OrganizationAdminAssignment are intentionally excluded: their timestamps
-- come from database now() defaults while PostgreSQL is set to Asia/Calcutta,
-- so the prior IST conversion already preserved their intended time.
DO $$
DECLARE
  legacy_cutoff TIMESTAMPTZ;
BEGIN
  SELECT finished_at AT TIME ZONE current_setting('TimeZone')
    INTO legacy_cutoff
  FROM "_prisma_migrations"
  WHERE migration_name = '20261022120000_datetime_columns_timestamptz'
    AND finished_at IS NOT NULL
  ORDER BY finished_at DESC
  LIMIT 1;

  IF legacy_cutoff IS NULL THEN
    RAISE EXCEPTION 'Could not find completion time for legacy datetime migration';
  END IF;

  UPDATE "MainOrganization"
  SET "createdAt" = CASE WHEN "createdAt" < legacy_cutoff THEN "createdAt" + INTERVAL '5 hours 30 minutes' ELSE "createdAt" END,
      "updatedAt" = CASE WHEN "updatedAt" < legacy_cutoff THEN "updatedAt" + INTERVAL '5 hours 30 minutes' ELSE "updatedAt" END
  WHERE "createdAt" < legacy_cutoff OR "updatedAt" < legacy_cutoff;

  UPDATE "Organization"
  SET "createdAt" = CASE WHEN "createdAt" < legacy_cutoff THEN "createdAt" + INTERVAL '5 hours 30 minutes' ELSE "createdAt" END,
      "updatedAt" = CASE WHEN "updatedAt" < legacy_cutoff THEN "updatedAt" + INTERVAL '5 hours 30 minutes' ELSE "updatedAt" END
  WHERE "createdAt" < legacy_cutoff OR "updatedAt" < legacy_cutoff;

  UPDATE "User"
  SET "createdAt" = CASE WHEN "createdAt" < legacy_cutoff THEN "createdAt" + INTERVAL '5 hours 30 minutes' ELSE "createdAt" END,
      "updatedAt" = CASE WHEN "updatedAt" < legacy_cutoff THEN "updatedAt" + INTERVAL '5 hours 30 minutes' ELSE "updatedAt" END
  WHERE "createdAt" < legacy_cutoff OR "updatedAt" < legacy_cutoff;

  UPDATE "Service"
  SET "createdAt" = CASE WHEN "createdAt" < legacy_cutoff THEN "createdAt" + INTERVAL '5 hours 30 minutes' ELSE "createdAt" END,
      "updatedAt" = CASE WHEN "updatedAt" < legacy_cutoff THEN "updatedAt" + INTERVAL '5 hours 30 minutes' ELSE "updatedAt" END
  WHERE "createdAt" < legacy_cutoff OR "updatedAt" < legacy_cutoff;

  UPDATE "StaffService"
  SET "createdAt" = "createdAt" + INTERVAL '5 hours 30 minutes'
  WHERE "createdAt" < legacy_cutoff;

  UPDATE "Counter"
  SET "createdAt" = CASE WHEN "createdAt" < legacy_cutoff THEN "createdAt" + INTERVAL '5 hours 30 minutes' ELSE "createdAt" END,
      "updatedAt" = CASE WHEN "updatedAt" < legacy_cutoff THEN "updatedAt" + INTERVAL '5 hours 30 minutes' ELSE "updatedAt" END
  WHERE "createdAt" < legacy_cutoff OR "updatedAt" < legacy_cutoff;

  UPDATE "QueueSession"
  SET "createdAt" = CASE WHEN "createdAt" < legacy_cutoff THEN "createdAt" + INTERVAL '5 hours 30 minutes' ELSE "createdAt" END,
      "updatedAt" = CASE WHEN "updatedAt" < legacy_cutoff THEN "updatedAt" + INTERVAL '5 hours 30 minutes' ELSE "updatedAt" END
  WHERE "createdAt" < legacy_cutoff OR "updatedAt" < legacy_cutoff;

  UPDATE "Token"
  SET "issuedAt" = CASE WHEN "issuedAt" < legacy_cutoff THEN "issuedAt" + INTERVAL '5 hours 30 minutes' ELSE "issuedAt" END,
      "calledAt" = CASE WHEN "calledAt" < legacy_cutoff THEN "calledAt" + INTERVAL '5 hours 30 minutes' ELSE "calledAt" END,
      "servingAt" = CASE WHEN "servingAt" < legacy_cutoff THEN "servingAt" + INTERVAL '5 hours 30 minutes' ELSE "servingAt" END,
      "completedAt" = CASE WHEN "completedAt" < legacy_cutoff THEN "completedAt" + INTERVAL '5 hours 30 minutes' ELSE "completedAt" END,
      "skippedAt" = CASE WHEN "skippedAt" < legacy_cutoff THEN "skippedAt" + INTERVAL '5 hours 30 minutes' ELSE "skippedAt" END,
      "cancelledAt" = CASE WHEN "cancelledAt" < legacy_cutoff THEN "cancelledAt" + INTERVAL '5 hours 30 minutes' ELSE "cancelledAt" END,
      "updatedAt" = CASE WHEN "updatedAt" < legacy_cutoff THEN "updatedAt" + INTERVAL '5 hours 30 minutes' ELSE "updatedAt" END
  WHERE "issuedAt" < legacy_cutoff OR "calledAt" < legacy_cutoff OR "servingAt" < legacy_cutoff
     OR "completedAt" < legacy_cutoff OR "skippedAt" < legacy_cutoff OR "cancelledAt" < legacy_cutoff
     OR "updatedAt" < legacy_cutoff;

  UPDATE "QueueEvent"
  SET "eventTime" = "eventTime" + INTERVAL '5 hours 30 minutes'
  WHERE "eventTime" < legacy_cutoff;

  UPDATE "Session"
  SET "expiresAt" = "expiresAt" + INTERVAL '5 hours 30 minutes',
      "revokedAt" = CASE WHEN "revokedAt" < legacy_cutoff THEN "revokedAt" + INTERVAL '5 hours 30 minutes' ELSE "revokedAt" END,
      "lastUsedAt" = CASE WHEN "lastUsedAt" < legacy_cutoff THEN "lastUsedAt" + INTERVAL '5 hours 30 minutes' ELSE "lastUsedAt" END,
      "createdAt" = "createdAt" + INTERVAL '5 hours 30 minutes'
  WHERE "createdAt" < legacy_cutoff;

  UPDATE "PasswordResetToken"
  SET "expiresAt" = "expiresAt" + INTERVAL '5 hours 30 minutes',
      "usedAt" = CASE WHEN "usedAt" < legacy_cutoff THEN "usedAt" + INTERVAL '5 hours 30 minutes' ELSE "usedAt" END,
      "createdAt" = "createdAt" + INTERVAL '5 hours 30 minutes'
  WHERE "createdAt" < legacy_cutoff;

  UPDATE "Notification"
  SET "createdAt" = "createdAt" + INTERVAL '5 hours 30 minutes',
      "readAt" = CASE WHEN "readAt" < legacy_cutoff THEN "readAt" + INTERVAL '5 hours 30 minutes' ELSE "readAt" END
  WHERE "createdAt" < legacy_cutoff;

  UPDATE "PlatformAdminCredential"
  SET "createdAt" = CASE WHEN "createdAt" < legacy_cutoff THEN "createdAt" + INTERVAL '5 hours 30 minutes' ELSE "createdAt" END,
      "updatedAt" = CASE WHEN "updatedAt" < legacy_cutoff THEN "updatedAt" + INTERVAL '5 hours 30 minutes' ELSE "updatedAt" END
  WHERE "createdAt" < legacy_cutoff OR "updatedAt" < legacy_cutoff;

END $$;
