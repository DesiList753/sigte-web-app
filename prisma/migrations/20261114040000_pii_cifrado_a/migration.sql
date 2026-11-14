-- Fase 5 (RT-04 / RQ-10), paso A: columnas de patente y RUT cifrados, nulables.
-- Después de esta migración se ejecuta scripts/encrypt-pii.ts (necesita las claves
-- de la app) y recién entonces la migración B elimina el texto claro.
ALTER TABLE "Vehicle" ADD COLUMN "plateCipher" TEXT, ADD COLUMN "plateIndex" TEXT, ADD COLUMN "activePlateIndex" TEXT;
ALTER TABLE "User" ADD COLUMN "rutCipher" TEXT, ADD COLUMN "rutIndex" TEXT;
