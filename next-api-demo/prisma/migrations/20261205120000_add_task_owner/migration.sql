-- Keep existing tasks and their legacy role values while adding optional ownership.
ALTER TABLE "Task" ADD COLUMN "ownerId" INTEGER REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE INDEX "Task_ownerId_idx" ON "Task"("ownerId");
