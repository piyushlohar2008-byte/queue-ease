-- The application and its organization data are configured for India. Existing
-- organizations were implicitly stored as UTC, which made daytime schedules
-- appear closed when evaluated against Indian local time.
UPDATE "Organization"
SET "timezone" = 'Asia/Kolkata'
WHERE "timezone" = 'UTC';

ALTER TABLE "Organization"
ALTER COLUMN "timezone" SET DEFAULT 'Asia/Kolkata';
