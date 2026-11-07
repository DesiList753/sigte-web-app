-- Separación de privilegios en la base de datos (Fase 3, RT-06).
--
-- Ejecutar a mano en cada entorno, con el rol PROPIETARIO de las tablas
-- (el mismo de DIRECT_URL), DESPUÉS de cada `prisma migrate deploy`.
-- Es idempotente.
--
--   psql "$DIRECT_URL" -v app_password="'<clave de sigte_app>'" -f prisma/sql/roles.sql
--
-- La app se conecta como sigte_app (DATABASE_URL). sigte_app no es propietario,
-- así que no puede desactivar triggers (ALTER TABLE … DISABLE TRIGGER exige ser
-- propietario) ni modificar la cadena de auditoría.

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'sigte_app') THEN
    CREATE ROLE sigte_app LOGIN;
  END IF;
END $$;

ALTER ROLE sigte_app WITH LOGIN PASSWORD :app_password NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS;

GRANT USAGE ON SCHEMA public TO sigte_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO sigte_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO sigte_app;

-- La cadena: solo lectura e inserción.
REVOKE UPDATE, DELETE, TRUNCATE ON "SecurityAuditLog" FROM sigte_app;
-- Bitácoras probatorias: sin TRUNCATE (los triggers controlan UPDATE/DELETE).
REVOKE TRUNCATE ON "AccessLog", "Infraction", "AuditLog" FROM sigte_app;
-- AccessLog y AuditLog nunca se actualizan: sin UPDATE (RT-06, INSERT/SELECT).
-- Su DELETE queda solo para la depuración y el trigger lo limita a lo que
-- superó la retención. Infraction conserva UPDATE para el estado de resolución.
REVOKE UPDATE ON "AccessLog", "AuditLog" FROM sigte_app;
-- La tabla de migraciones solo la usa el propietario.
REVOKE ALL ON "_prisma_migrations" FROM sigte_app;

-- Tablas que creen migraciones futuras (las crea el propietario).
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO sigte_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO sigte_app;
