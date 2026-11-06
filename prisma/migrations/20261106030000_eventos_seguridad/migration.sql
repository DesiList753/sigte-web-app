-- Fase 4 (RQ-07): eventos de seguridad sin datos personales (referencias HMAC y códigos).
-- CreateEnum
CREATE TYPE "SecurityEventType" AS ENUM ('AUTH_FAILURE', 'AUTH_LOCKED', 'CAPTCHA_REQUIRED', 'CAPTCHA_FAILED', 'CAPTCHA_PASSED', 'RATE_LIMITED', 'GLOBAL_CAPTCHA_ON', 'QR_INVALID', 'QR_EXPIRED', 'QR_REPLAY', 'RBAC_DENIED', 'TENANT_DENIED', 'LPR_KEY_INVALID', 'LPR_OFFLINE', 'LPR_ONLINE', 'PII_VIEW', 'STOLEN_VEHICLE_ACCESS_ATTEMPT', 'ACCESS_OVERRIDDEN', 'DRIVER_VERIFY_FAILED');

-- CreateEnum
CREATE TYPE "SecuritySeverity" AS ENUM ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL');

-- CreateTable
CREATE TABLE "SecurityEvent" (
    "id" UUID NOT NULL,
    "type" "SecurityEventType" NOT NULL,
    "severity" "SecuritySeverity" NOT NULL,
    "organizationId" UUID,
    "sessionRef" TEXT,
    "actorRef" TEXT,
    "ipRef" TEXT,
    "route" TEXT NOT NULL,
    "detail" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SecurityEvent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "SecurityEvent_organizationId_createdAt_idx" ON "SecurityEvent"("organizationId", "createdAt");

-- CreateIndex
CREATE INDEX "SecurityEvent_type_createdAt_idx" ON "SecurityEvent"("type", "createdAt");

-- CreateIndex
CREATE INDEX "SecurityEvent_createdAt_idx" ON "SecurityEvent"("createdAt");

