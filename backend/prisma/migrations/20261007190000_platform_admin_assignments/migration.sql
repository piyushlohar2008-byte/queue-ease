CREATE TYPE "AdminAssignmentAction" AS ENUM ('ASSIGNED', 'REPLACED');

CREATE TABLE "OrganizationAdminAssignment" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "adminUserId" TEXT,
    "assignedById" TEXT,
    "adminName" TEXT NOT NULL,
    "adminEmail" TEXT NOT NULL,
    "assignedByName" TEXT NOT NULL,
    "assignedByEmail" TEXT NOT NULL,
    "action" "AdminAssignmentAction" NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OrganizationAdminAssignment_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "OrganizationAdminAssignment_organizationId_fkey"
      FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "OrganizationAdminAssignment_adminUserId_fkey"
      FOREIGN KEY ("adminUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "OrganizationAdminAssignment_assignedById_fkey"
      FOREIGN KEY ("assignedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE INDEX "OrganizationAdminAssignment_organizationId_createdAt_idx"
  ON "OrganizationAdminAssignment"("organizationId", "createdAt");
CREATE INDEX "OrganizationAdminAssignment_adminUserId_createdAt_idx"
  ON "OrganizationAdminAssignment"("adminUserId", "createdAt");
CREATE INDEX "OrganizationAdminAssignment_assignedById_createdAt_idx"
  ON "OrganizationAdminAssignment"("assignedById", "createdAt");

CREATE UNIQUE INDEX "User_one_active_organization_admin"
  ON "User"("organizationId")
  WHERE "role" = 'ORGANIZATION_ADMIN' AND "status" = 'ACTIVE' AND "organizationId" IS NOT NULL;

ALTER TABLE "Token" ADD COLUMN "counterId" TEXT;
CREATE INDEX "Token_counterId_status_issuedAt_idx" ON "Token"("counterId", "status", "issuedAt");
ALTER TABLE "Token"
  ADD CONSTRAINT "Token_counterId_fkey"
  FOREIGN KEY ("counterId") REFERENCES "Counter"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "PlatformAdminCredential" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "masterPasswordHash" TEXT NOT NULL,
    "userId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "PlatformAdminCredential_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "PlatformAdminCredential_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "PlatformAdminCredential_email_key" ON "PlatformAdminCredential"("email");
CREATE UNIQUE INDEX "PlatformAdminCredential_userId_key" ON "PlatformAdminCredential"("userId");
