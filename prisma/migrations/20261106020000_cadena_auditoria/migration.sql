-- Fase 3 (RT-06 / RQ-04): cadena de auditoría global y triggers append-only.
--
-- SecurityAuditLog: sin UPDATE, DELETE ni TRUNCATE (nunca se depura: solo
-- contiene UUID, enums, digests y referencias HMAC).
-- AccessLog y AuditLog: sin UPDATE; DELETE solo pasado el periodo de retención (3 años).
-- Infraction: solo cambian el estado y la resolución; las columnas probatorias son inmutables.
--
-- El rol de la aplicación (sigte_app, prisma/sql/roles.sql) no es propietario
-- de las tablas y no puede desactivar estos triggers. Un superusuario sí podría:
-- el HMAC con K_audit detecta cualquier alteración o eliminación intermedia; el
-- truncamiento de la cola no se detecta (sin anclaje externo, limitación declarada).

-- CreateTable
CREATE TABLE "SecurityAuditLog" (
    "id" UUID NOT NULL,
    "sequence" BIGINT NOT NULL,
    "organizationId" UUID,
    "eventType" TEXT NOT NULL,
    "actorRef" TEXT NOT NULL,
    "subjectRef" UUID,
    "payload" JSONB NOT NULL,
    "prevHash" TEXT NOT NULL,
    "hash" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SecurityAuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "SecurityAuditLog_sequence_key" ON "SecurityAuditLog"("sequence");

-- CreateIndex
CREATE UNIQUE INDEX "SecurityAuditLog_hash_key" ON "SecurityAuditLog"("hash");

-- CreateIndex
CREATE INDEX "SecurityAuditLog_organizationId_sequence_idx" ON "SecurityAuditLog"("organizationId", "sequence");

-- CreateIndex
CREATE INDEX "SecurityAuditLog_subjectRef_idx" ON "SecurityAuditLog"("subjectRef");

-- CreateIndex
CREATE INDEX "SecurityAuditLog_eventType_sequence_idx" ON "SecurityAuditLog"("eventType", "sequence");


-- Triggers --------------------------------------------------------------------

CREATE FUNCTION sigte_forbid() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'SIGTE: % prohibido sobre %', TG_OP, TG_TABLE_NAME USING ERRCODE = 'P0001';
END $$;

CREATE TRIGGER sal_no_update_delete BEFORE UPDATE OR DELETE ON "SecurityAuditLog"
  FOR EACH ROW EXECUTE FUNCTION sigte_forbid();
CREATE TRIGGER sal_no_truncate BEFORE TRUNCATE ON "SecurityAuditLog"
  FOR EACH STATEMENT EXECUTE FUNCTION sigte_forbid();

-- Bitácoras de solo inserción: UPDATE prohibido; DELETE solo pasada la retención.
CREATE FUNCTION sigte_append_only_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  ts timestamp;
BEGIN
  IF TG_OP = 'UPDATE' THEN
    RAISE EXCEPTION 'SIGTE: % es de solo inserción', TG_TABLE_NAME USING ERRCODE = 'P0001';
  END IF;
  -- IF y no CASE: PL/pgSQL resuelve OLD."campo" al ejecutar, y AccessLog no tiene createdAt.
  IF TG_TABLE_NAME = 'AccessLog' THEN
    ts := OLD."timestamp";
  ELSE
    ts := OLD."createdAt";
  END IF;
  IF ts > now() - interval '3 years' THEN
    RAISE EXCEPTION 'SIGTE: % dentro del periodo de retención', TG_TABLE_NAME USING ERRCODE = 'P0001';
  END IF;
  RETURN OLD;
END $$;

CREATE TRIGGER accesslog_guard BEFORE UPDATE OR DELETE ON "AccessLog"
  FOR EACH ROW EXECUTE FUNCTION sigte_append_only_guard();
CREATE TRIGGER auditlog_guard BEFORE UPDATE OR DELETE ON "AuditLog"
  FOR EACH ROW EXECUTE FUNCTION sigte_append_only_guard();

-- Infraction: solo cambian status/resolución; columnas probatorias inmutables.
-- DELETE solo de infracciones cerradas cuya resolución superó la retención
-- (la misma regla de la depuración); una infracción abierta no se borra nunca.
CREATE FUNCTION sigte_infraction_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD."status" NOT IN ('RESOLVED', 'DISMISSED')
       OR COALESCE(OLD."resolvedAt", OLD."createdAt") > now() - interval '3 years' THEN
      RAISE EXCEPTION 'SIGTE: Infraction abierta o dentro del periodo de retención' USING ERRCODE = 'P0001';
    END IF;
    RETURN OLD;
  END IF;
  IF (NEW."id", NEW."vehicleId", NEW."userId", NEW."guardId", NEW."type", NEW."description", NEW."createdAt", NEW."organizationId", NEW."evidenceUrl")
     IS DISTINCT FROM
     (OLD."id", OLD."vehicleId", OLD."userId", OLD."guardId", OLD."type", OLD."description", OLD."createdAt", OLD."organizationId", OLD."evidenceUrl")
  THEN
    RAISE EXCEPTION 'SIGTE: los campos probatorios de Infraction son inmutables' USING ERRCODE = 'P0001';
  END IF;
  RETURN NEW;
END $$;

CREATE TRIGGER infraction_guard BEFORE UPDATE OR DELETE ON "Infraction"
  FOR EACH ROW EXECUTE FUNCTION sigte_infraction_guard();

-- TRUNCATE salta los triggers de fila: se prohíbe también en las bitácoras.
CREATE TRIGGER accesslog_no_truncate BEFORE TRUNCATE ON "AccessLog"
  FOR EACH STATEMENT EXECUTE FUNCTION sigte_forbid();
CREATE TRIGGER auditlog_no_truncate BEFORE TRUNCATE ON "AuditLog"
  FOR EACH STATEMENT EXECUTE FUNCTION sigte_forbid();
CREATE TRIGGER infraction_no_truncate BEFORE TRUNCATE ON "Infraction"
  FOR EACH STATEMENT EXECUTE FUNCTION sigte_forbid();
