-- AlterTable
ALTER TABLE "User" ADD COLUMN     "reminderPrefs" JSONB NOT NULL DEFAULT '{}';

-- CreateTable
CREATE TABLE "NotificationDismissal" (
    "id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "dismissedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "userId" TEXT NOT NULL,

    CONSTRAINT "NotificationDismissal_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "NotificationDismissal_userId_dismissedAt_idx" ON "NotificationDismissal"("userId", "dismissedAt");

-- CreateIndex
CREATE UNIQUE INDEX "NotificationDismissal_userId_key_key" ON "NotificationDismissal"("userId", "key");

-- AddForeignKey
ALTER TABLE "NotificationDismissal" ADD CONSTRAINT "NotificationDismissal_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

