-- AlterTable
ALTER TABLE "Organization" ADD COLUMN     "mainOrganizationId" TEXT;

-- CreateTable
CREATE TABLE "MainOrganization" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "status" "OrganizationStatus" NOT NULL DEFAULT 'ACTIVE',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MainOrganization_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "MainOrganization_name_key" ON "MainOrganization"("name");

-- CreateIndex
CREATE INDEX "MainOrganization_status_idx" ON "MainOrganization"("status");

-- CreateIndex
CREATE INDEX "Organization_mainOrganizationId_idx" ON "Organization"("mainOrganizationId");

-- AddForeignKey
ALTER TABLE "Organization" ADD CONSTRAINT "Organization_mainOrganizationId_fkey" FOREIGN KEY ("mainOrganizationId") REFERENCES "MainOrganization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
