CREATE TYPE "StaffAvailability" AS ENUM ('ONLINE', 'OFFLINE', 'BUSY');

ALTER TABLE "User"
ADD COLUMN "availability" "StaffAvailability" NOT NULL DEFAULT 'OFFLINE';

CREATE INDEX "User_organizationId_role_availability_idx"
ON "User"("organizationId", "role", "availability");
