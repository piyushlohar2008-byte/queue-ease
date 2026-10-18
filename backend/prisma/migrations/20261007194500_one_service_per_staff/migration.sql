-- Enforce the staff service lock at the database level: each staff member
-- can have only one assignment row at a time.
CREATE UNIQUE INDEX "StaffService_staffId_key" ON "StaffService"("staffId");
