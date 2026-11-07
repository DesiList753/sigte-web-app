-- Fase 9 (RQ-08 / D4): cámaras LPR autenticadas con clave de dispositivo,
-- heartbeat persistido e idempotencia de capturas (lprDeviceId, lprCaptureId).

-- AlterEnum
ALTER TYPE "AuditEntity" ADD VALUE 'LPR_DEVICE';

-- AlterEnum
ALTER TYPE "PlanFeature" ADD VALUE 'LPR';

-- AlterTable
ALTER TABLE "AccessLog" ADD COLUMN     "lprCaptureId" TEXT,
ADD COLUMN     "lprDeviceId" UUID;

-- CreateTable
CREATE TABLE "LprDevice" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "gateLabel" TEXT NOT NULL,
    "blockId" UUID,
    "keyPrefix" TEXT NOT NULL,
    "keyHash" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "online" BOOLEAN NOT NULL DEFAULT false,
    "lastSeenAt" TIMESTAMP(3),
    "lastLatencyMs" INTEGER,
    "revokedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LprDevice_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "LprDevice_keyPrefix_key" ON "LprDevice"("keyPrefix");

-- CreateIndex
CREATE INDEX "LprDevice_organizationId_idx" ON "LprDevice"("organizationId");

-- CreateIndex
CREATE UNIQUE INDEX "AccessLog_lprDeviceId_lprCaptureId_key" ON "AccessLog"("lprDeviceId", "lprCaptureId");

-- AddForeignKey
ALTER TABLE "AccessLog" ADD CONSTRAINT "AccessLog_lprDeviceId_fkey" FOREIGN KEY ("lprDeviceId") REFERENCES "LprDevice"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LprDevice" ADD CONSTRAINT "LprDevice_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LprDevice" ADD CONSTRAINT "LprDevice_blockId_fkey" FOREIGN KEY ("blockId") REFERENCES "ParkingBlock"("id") ON DELETE SET NULL ON UPDATE CASCADE;

