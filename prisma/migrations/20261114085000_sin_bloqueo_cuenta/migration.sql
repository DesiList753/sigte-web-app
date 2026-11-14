-- Fase 8 [val.]: sin bloqueo temporal de cuenta. El PDF (§2.3.5) exige el
-- desafío en lugar del bloqueo, para que nadie pueda dejar fuera de su cuenta
-- a un usuario legítimo. Los fallos se cuentan en RateLimitCounter.
ALTER TABLE "User" DROP COLUMN "failedLoginAttempts",
DROP COLUMN "lockedUntil";
