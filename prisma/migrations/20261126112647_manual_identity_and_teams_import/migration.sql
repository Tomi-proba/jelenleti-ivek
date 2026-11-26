-- AlterTable
ALTER TABLE "PushSubscription" ADD COLUMN     "email" TEXT;

-- AlterTable
ALTER TABLE "Session" ADD COLUMN     "intervalMode" TEXT NOT NULL DEFAULT 'fixed',
ADD COLUMN     "maxIntervalMinutes" INTEGER,
ADD COLUMN     "minIntervalMinutes" INTEGER,
ADD COLUMN     "roundTimestamps" JSONB,
ALTER COLUMN "intervalMinutes" DROP NOT NULL;

-- CreateTable
CREATE TABLE "TeamsAttendance" (
    "id" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT,
    "joinTimeRaw" TEXT,
    "leaveTimeRaw" TEXT,
    "durationRaw" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TeamsAttendance_pkey" PRIMARY KEY ("id")
);

-- AddForeignKey
ALTER TABLE "TeamsAttendance" ADD CONSTRAINT "TeamsAttendance_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "Session"("id") ON DELETE CASCADE ON UPDATE CASCADE;
