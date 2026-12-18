ALTER TABLE "Organization" ADD COLUMN "settings" JSONB;
ALTER TABLE "Token" ADD COLUMN "requeuedAt" TIMESTAMPTZ(3), ADD COLUMN "assignedStaffId" TEXT;
CREATE INDEX "Token_assignedStaffId_status_idx" ON "Token"("assignedStaffId", "status");
CREATE INDEX "Token_sessionId_requeuedAt_issuedAt_idx" ON "Token"("sessionId", "requeuedAt", "issuedAt");
ALTER TABLE "Token" ADD CONSTRAINT "Token_assignedStaffId_fkey" FOREIGN KEY ("assignedStaffId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TYPE "QueueEventType" ADD VALUE IF NOT EXISTS 'TOKEN_REOPENED';
ALTER TYPE "QueueEventType" ADD VALUE IF NOT EXISTS 'TOKEN_REQUEUED';
ALTER TYPE "QueueEventType" ADD VALUE IF NOT EXISTS 'STAFF_HANDOVER';

CREATE TYPE "StaffShiftStatus" AS ENUM ('ACTIVE', 'HANDED_OVER', 'ENDED');
CREATE TYPE "HandoverStatus" AS ENUM ('COMPLETED', 'CANCELLED');
CREATE TYPE "OperationalAlertStatus" AS ENUM ('OPEN', 'RESOLVED');

CREATE TABLE "StaffShift" (
  "id" TEXT NOT NULL,
  "staffId" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "serviceId" TEXT NOT NULL,
  "counterId" TEXT,
  "status" "StaffShiftStatus" NOT NULL DEFAULT 'ACTIVE',
  "startedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "endedAt" TIMESTAMPTZ(3),
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "StaffShift_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "StaffShift_staffId_status_startedAt_idx" ON "StaffShift"("staffId", "status", "startedAt");
CREATE INDEX "StaffShift_organizationId_serviceId_status_idx" ON "StaffShift"("organizationId", "serviceId", "status");
ALTER TABLE "StaffShift" ADD CONSTRAINT "StaffShift_staffId_fkey" FOREIGN KEY ("staffId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "StaffShift" ADD CONSTRAINT "StaffShift_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "StaffShift" ADD CONSTRAINT "StaffShift_serviceId_fkey" FOREIGN KEY ("serviceId") REFERENCES "Service"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "StaffShift" ADD CONSTRAINT "StaffShift_counterId_fkey" FOREIGN KEY ("counterId") REFERENCES "Counter"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "StaffHandover" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "shiftId" TEXT,
  "fromStaffId" TEXT,
  "toStaffId" TEXT NOT NULL,
  "serviceId" TEXT NOT NULL,
  "counterId" TEXT,
  "reason" TEXT NOT NULL,
  "status" "HandoverStatus" NOT NULL DEFAULT 'COMPLETED',
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "StaffHandover_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "StaffHandover_organizationId_createdAt_idx" ON "StaffHandover"("organizationId", "createdAt");
CREATE INDEX "StaffHandover_fromStaffId_createdAt_idx" ON "StaffHandover"("fromStaffId", "createdAt");
CREATE INDEX "StaffHandover_toStaffId_createdAt_idx" ON "StaffHandover"("toStaffId", "createdAt");
ALTER TABLE "StaffHandover" ADD CONSTRAINT "StaffHandover_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "StaffHandover" ADD CONSTRAINT "StaffHandover_shiftId_fkey" FOREIGN KEY ("shiftId") REFERENCES "StaffShift"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "StaffHandover" ADD CONSTRAINT "StaffHandover_fromStaffId_fkey" FOREIGN KEY ("fromStaffId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "StaffHandover" ADD CONSTRAINT "StaffHandover_toStaffId_fkey" FOREIGN KEY ("toStaffId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "StaffHandover" ADD CONSTRAINT "StaffHandover_serviceId_fkey" FOREIGN KEY ("serviceId") REFERENCES "Service"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "StaffHandover" ADD CONSTRAINT "StaffHandover_counterId_fkey" FOREIGN KEY ("counterId") REFERENCES "Counter"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "OperationalAlert" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "serviceId" TEXT,
  "alertKey" TEXT NOT NULL,
  "type" TEXT NOT NULL,
  "message" TEXT NOT NULL,
  "status" "OperationalAlertStatus" NOT NULL DEFAULT 'OPEN',
  "firstSeenAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "lastSeenAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "lastNotifiedAt" TIMESTAMPTZ(3),
  "resolvedAt" TIMESTAMPTZ(3),
  "occurrenceCount" INTEGER NOT NULL DEFAULT 1,
  CONSTRAINT "OperationalAlert_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "OperationalAlert_organizationId_alertKey_key" ON "OperationalAlert"("organizationId", "alertKey");
CREATE INDEX "OperationalAlert_organizationId_status_lastSeenAt_idx" ON "OperationalAlert"("organizationId", "status", "lastSeenAt");
ALTER TABLE "OperationalAlert" ADD CONSTRAINT "OperationalAlert_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "OperationalAlert" ADD CONSTRAINT "OperationalAlert_serviceId_fkey" FOREIGN KEY ("serviceId") REFERENCES "Service"("id") ON DELETE CASCADE ON UPDATE CASCADE;
