-- Fase 5 (RT-04 / RQ-10), paso B: elimina la patente y el RUT en claro.
--
-- Requiere haber ejecutado scripts/encrypt-pii.ts después del paso A. Si quedan
-- filas sin cifrar, la migración aborta sin cambios. En ese caso:
--   1) pnpm prisma migrate resolve --rolled-back 20261114040001_pii_cifrado_b
--   2) pnpm pii:encrypt
--   3) pnpm prisma migrate deploy
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM "Vehicle" WHERE "plateCipher" IS NULL OR "plateIndex" IS NULL) THEN
    RAISE EXCEPTION 'SIGTE: hay vehículos sin cifrar. Ejecuta scripts/encrypt-pii.ts antes de esta migración.';
  END IF;
  IF EXISTS (SELECT 1 FROM "User" WHERE "rut" IS NOT NULL AND ("rutCipher" IS NULL OR "rutIndex" IS NULL)) THEN
    RAISE EXCEPTION 'SIGTE: hay RUT sin cifrar. Ejecuta scripts/encrypt-pii.ts antes de esta migración.';
  END IF;
END $$;

DROP INDEX "Vehicle_organizationId_plate_key";
DROP INDEX "User_rut_key";

ALTER TABLE "Vehicle" DROP COLUMN "plate",
  ALTER COLUMN "plateCipher" SET NOT NULL,
  ALTER COLUMN "plateIndex" SET NOT NULL;
ALTER TABLE "User" DROP COLUMN "rut";

CREATE UNIQUE INDEX "Vehicle_organizationId_activePlateIndex_key" ON "Vehicle"("organizationId", "activePlateIndex");
CREATE INDEX "Vehicle_organizationId_plateIndex_idx" ON "Vehicle"("organizationId", "plateIndex");
CREATE UNIQUE INDEX "User_rutIndex_key" ON "User"("rutIndex");
