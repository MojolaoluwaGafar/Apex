-- AlterTable
ALTER TABLE "Goal" ADD COLUMN     "areaId" TEXT;

-- AlterTable
ALTER TABLE "Habit" ADD COLUMN     "areaId" TEXT;

-- CreateIndex
CREATE INDEX "Goal_areaId_idx" ON "Goal"("areaId");

-- CreateIndex
CREATE INDEX "Habit_areaId_idx" ON "Habit"("areaId");

-- AddForeignKey
ALTER TABLE "Habit" ADD CONSTRAINT "Habit_areaId_fkey" FOREIGN KEY ("areaId") REFERENCES "Area"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Goal" ADD CONSTRAINT "Goal_areaId_fkey" FOREIGN KEY ("areaId") REFERENCES "Area"("id") ON DELETE SET NULL ON UPDATE CASCADE;
