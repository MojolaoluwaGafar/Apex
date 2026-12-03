-- CreateEnum
CREATE TYPE "AutoSaveFrequency" AS ENUM ('DAILY', 'WEEKLY', 'MONTHLY');

-- CreateEnum
CREATE TYPE "AutoSaveMode" AS ENUM ('REMIND', 'RECORD');

-- AlterTable
ALTER TABLE "SavingsGoal" ADD COLUMN     "autoSaveAmountMinor" BIGINT,
ADD COLUMN     "autoSaveEvery" "AutoSaveFrequency",
ADD COLUMN     "autoSaveFromId" TEXT,
ADD COLUMN     "autoSaveMode" "AutoSaveMode",
ADD COLUMN     "autoSaveNext" DATE,
ADD COLUMN     "autoSaveStart" DATE,
ADD COLUMN     "lockBrokenAt" TIMESTAMP(3),
ADD COLUMN     "lockedUntil" DATE;

-- AddForeignKey
ALTER TABLE "SavingsGoal" ADD CONSTRAINT "SavingsGoal_autoSaveFromId_fkey" FOREIGN KEY ("autoSaveFromId") REFERENCES "FinanceAccount"("id") ON DELETE SET NULL ON UPDATE CASCADE;

