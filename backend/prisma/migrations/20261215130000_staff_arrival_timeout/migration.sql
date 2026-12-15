ALTER TABLE "Token"
ADD COLUMN "arrivalDeadline" TIMESTAMPTZ(3),
ADD COLUMN "skipReason" TEXT;

CREATE INDEX "Token_status_arrivalDeadline_idx"
ON "Token"("status", "arrivalDeadline");

-- Give tokens accepted before this migration the same three-minute window.
-- The worker will immediately time out any whose original window has elapsed.
UPDATE "Token"
SET "arrivalDeadline" = COALESCE("calledAt", "updatedAt", NOW()) + INTERVAL '3 minutes'
WHERE "status" = 'CALLED' AND "arrivalDeadline" IS NULL;
