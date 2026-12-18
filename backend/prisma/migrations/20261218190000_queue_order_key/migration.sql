ALTER TABLE "Token" ADD COLUMN "queueOrderAt" TIMESTAMPTZ(3);

UPDATE "Token"
SET "queueOrderAt" = COALESCE("requeuedAt", "issuedAt");

ALTER TABLE "Token" ALTER COLUMN "queueOrderAt" SET DEFAULT CURRENT_TIMESTAMP;
ALTER TABLE "Token" ALTER COLUMN "queueOrderAt" SET NOT NULL;

CREATE INDEX "Token_sessionId_queueOrderAt_id_idx"
ON "Token"("sessionId", "queueOrderAt", "id");
