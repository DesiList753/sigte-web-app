-- Fase 0 (RT-04, D5): migración de todos los identificadores de cuid a UUID v4.
-- Preserva los datos: las PK se reescriben y las FK (todas ON UPDATE CASCADE) propagan el cambio.
-- Las referencias sin FK (User.lastOrganizationId y AuditLog.entityId) se reescriben con tablas de correspondencia.
-- Requisito de despliegue: respaldo de Neon inmediatamente antes; todas las sesiones quedan invalidadas.

-- 1) Tablas de correspondencia old → new
CREATE TEMP TABLE "map_plan" ON COMMIT DROP AS SELECT id AS old, gen_random_uuid()::text AS new FROM "Plan";
CREATE TEMP TABLE "map_org" ON COMMIT DROP AS SELECT id AS old, gen_random_uuid()::text AS new FROM "Organization";
CREATE TEMP TABLE "map_usr" ON COMMIT DROP AS SELECT id AS old, gen_random_uuid()::text AS new FROM "User";
CREATE TEMP TABLE "map_prt" ON COMMIT DROP AS SELECT id AS old, gen_random_uuid()::text AS new FROM "PasswordResetToken";
CREATE TEMP TABLE "map_mem" ON COMMIT DROP AS SELECT id AS old, gen_random_uuid()::text AS new FROM "Membership";
CREATE TEMP TABLE "map_veh" ON COMMIT DROP AS SELECT id AS old, gen_random_uuid()::text AS new FROM "Vehicle";
CREATE TEMP TABLE "map_blk" ON COMMIT DROP AS SELECT id AS old, gen_random_uuid()::text AS new FROM "ParkingBlock";
CREATE TEMP TABLE "map_evt" ON COMMIT DROP AS SELECT id AS old, gen_random_uuid()::text AS new FROM "ParkingEvent";
CREATE TEMP TABLE "map_acc" ON COMMIT DROP AS SELECT id AS old, gen_random_uuid()::text AS new FROM "AccessLog";
CREATE TEMP TABLE "map_inf" ON COMMIT DROP AS SELECT id AS old, gen_random_uuid()::text AS new FROM "Infraction";
CREATE TEMP TABLE "map_ntf" ON COMMIT DROP AS SELECT id AS old, gen_random_uuid()::text AS new FROM "Notification";
CREATE TEMP TABLE "map_aud" ON COMMIT DROP AS SELECT id AS old, gen_random_uuid()::text AS new FROM "AuditLog";
CREATE TEMP TABLE "map_inv" ON COMMIT DROP AS SELECT id AS old, gen_random_uuid()::text AS new FROM "Invitation";

-- 2) Referencias sin FK (antes de reescribir las PK, porque se comparan con el id antiguo)
UPDATE "User" t SET "lastOrganizationId" = m.new FROM "map_org" m WHERE t."lastOrganizationId" = m.old;
UPDATE "AuditLog" t SET "entityId" = m.new FROM "map_org" m WHERE t.entity = 'ORGANIZATION' AND t."entityId" = m.old;
UPDATE "AuditLog" t SET "entityId" = m.new FROM "map_usr" m WHERE t.entity = 'USER' AND t."entityId" = m.old;
UPDATE "AuditLog" t SET "entityId" = m.new FROM "map_veh" m WHERE t.entity = 'VEHICLE' AND t."entityId" = m.old;
UPDATE "AuditLog" t SET "entityId" = m.new FROM "map_blk" m WHERE t.entity = 'PARKING_BLOCK' AND t."entityId" = m.old;
UPDATE "AuditLog" t SET "entityId" = m.new FROM "map_inf" m WHERE t.entity = 'INFRACTION' AND t."entityId" = m.old;
UPDATE "AuditLog" t SET "entityId" = m.new FROM "map_plan" m WHERE t.entity = 'PLAN' AND t."entityId" = m.old;
UPDATE "AuditLog" t SET "entityId" = m.new FROM "map_evt" m WHERE t.entity = 'EVENT' AND t."entityId" = m.old;

-- 3) Reescribir las PK; ON UPDATE CASCADE actualiza todas las FK
UPDATE "Plan" t SET id = m.new FROM "map_plan" m WHERE t.id = m.old;
UPDATE "Organization" t SET id = m.new FROM "map_org" m WHERE t.id = m.old;
UPDATE "User" t SET id = m.new FROM "map_usr" m WHERE t.id = m.old;
UPDATE "PasswordResetToken" t SET id = m.new FROM "map_prt" m WHERE t.id = m.old;
UPDATE "Membership" t SET id = m.new FROM "map_mem" m WHERE t.id = m.old;
UPDATE "Vehicle" t SET id = m.new FROM "map_veh" m WHERE t.id = m.old;
UPDATE "ParkingBlock" t SET id = m.new FROM "map_blk" m WHERE t.id = m.old;
UPDATE "ParkingEvent" t SET id = m.new FROM "map_evt" m WHERE t.id = m.old;
UPDATE "AccessLog" t SET id = m.new FROM "map_acc" m WHERE t.id = m.old;
UPDATE "Infraction" t SET id = m.new FROM "map_inf" m WHERE t.id = m.old;
UPDATE "Notification" t SET id = m.new FROM "map_ntf" m WHERE t.id = m.old;
UPDATE "AuditLog" t SET id = m.new FROM "map_aud" m WHERE t.id = m.old;
UPDATE "Invitation" t SET id = m.new FROM "map_inv" m WHERE t.id = m.old;

-- 4) Eliminar las FK para poder cambiar el tipo
ALTER TABLE "PasswordResetToken" DROP CONSTRAINT "PasswordResetToken_userId_fkey";
ALTER TABLE "Vehicle" DROP CONSTRAINT "Vehicle_currentBlockId_fkey";
ALTER TABLE "Vehicle" DROP CONSTRAINT "Vehicle_organizationId_fkey";
ALTER TABLE "Vehicle" DROP CONSTRAINT "Vehicle_ownerId_fkey";
ALTER TABLE "ParkingBlock" DROP CONSTRAINT "ParkingBlock_organizationId_fkey";
ALTER TABLE "AccessLog" DROP CONSTRAINT "AccessLog_blockId_fkey";
ALTER TABLE "AccessLog" DROP CONSTRAINT "AccessLog_guardId_fkey";
ALTER TABLE "AccessLog" DROP CONSTRAINT "AccessLog_organizationId_fkey";
ALTER TABLE "AccessLog" DROP CONSTRAINT "AccessLog_userId_fkey";
ALTER TABLE "AccessLog" DROP CONSTRAINT "AccessLog_vehicleId_fkey";
ALTER TABLE "Infraction" DROP CONSTRAINT "Infraction_guardId_fkey";
ALTER TABLE "Infraction" DROP CONSTRAINT "Infraction_organizationId_fkey";
ALTER TABLE "Infraction" DROP CONSTRAINT "Infraction_resolvedById_fkey";
ALTER TABLE "Infraction" DROP CONSTRAINT "Infraction_userId_fkey";
ALTER TABLE "Infraction" DROP CONSTRAINT "Infraction_vehicleId_fkey";
ALTER TABLE "Notification" DROP CONSTRAINT "Notification_eventId_fkey";
ALTER TABLE "Notification" DROP CONSTRAINT "Notification_organizationId_fkey";
ALTER TABLE "Notification" DROP CONSTRAINT "Notification_userId_fkey";
ALTER TABLE "Organization" DROP CONSTRAINT "Organization_defaultBlockId_fkey";
ALTER TABLE "Organization" DROP CONSTRAINT "Organization_planId_fkey";
ALTER TABLE "AuditLog" DROP CONSTRAINT "AuditLog_actorId_fkey";
ALTER TABLE "AuditLog" DROP CONSTRAINT "AuditLog_organizationId_fkey";
ALTER TABLE "Membership" DROP CONSTRAINT "Membership_organizationId_fkey";
ALTER TABLE "Membership" DROP CONSTRAINT "Membership_userId_fkey";
ALTER TABLE "ParkingEvent" DROP CONSTRAINT "ParkingEvent_createdById_fkey";
ALTER TABLE "ParkingEvent" DROP CONSTRAINT "ParkingEvent_organizationId_fkey";
ALTER TABLE "ParkingEventBlock" DROP CONSTRAINT "ParkingEventBlock_blockId_fkey";
ALTER TABLE "ParkingEventBlock" DROP CONSTRAINT "ParkingEventBlock_eventId_fkey";
ALTER TABLE "Invitation" DROP CONSTRAINT "Invitation_organizationId_fkey";
ALTER TABLE "Invitation" DROP CONSTRAINT "Invitation_invitedById_fkey";

-- 5) Cambiar el tipo a uuid
ALTER TABLE "AccessLog" ALTER COLUMN "blockId" SET DATA TYPE UUID USING "blockId"::uuid, ALTER COLUMN "guardId" SET DATA TYPE UUID USING "guardId"::uuid, ALTER COLUMN "id" SET DATA TYPE UUID USING "id"::uuid, ALTER COLUMN "organizationId" SET DATA TYPE UUID USING "organizationId"::uuid, ALTER COLUMN "userId" SET DATA TYPE UUID USING "userId"::uuid, ALTER COLUMN "vehicleId" SET DATA TYPE UUID USING "vehicleId"::uuid;
ALTER TABLE "AuditLog" ALTER COLUMN "actorId" SET DATA TYPE UUID USING "actorId"::uuid, ALTER COLUMN "id" SET DATA TYPE UUID USING "id"::uuid, ALTER COLUMN "organizationId" SET DATA TYPE UUID USING "organizationId"::uuid;
ALTER TABLE "Infraction" ALTER COLUMN "guardId" SET DATA TYPE UUID USING "guardId"::uuid, ALTER COLUMN "id" SET DATA TYPE UUID USING "id"::uuid, ALTER COLUMN "organizationId" SET DATA TYPE UUID USING "organizationId"::uuid, ALTER COLUMN "resolvedById" SET DATA TYPE UUID USING "resolvedById"::uuid, ALTER COLUMN "userId" SET DATA TYPE UUID USING "userId"::uuid, ALTER COLUMN "vehicleId" SET DATA TYPE UUID USING "vehicleId"::uuid;
ALTER TABLE "Membership" ALTER COLUMN "id" SET DATA TYPE UUID USING "id"::uuid, ALTER COLUMN "organizationId" SET DATA TYPE UUID USING "organizationId"::uuid, ALTER COLUMN "userId" SET DATA TYPE UUID USING "userId"::uuid;
ALTER TABLE "Notification" ALTER COLUMN "eventId" SET DATA TYPE UUID USING "eventId"::uuid, ALTER COLUMN "id" SET DATA TYPE UUID USING "id"::uuid, ALTER COLUMN "organizationId" SET DATA TYPE UUID USING "organizationId"::uuid, ALTER COLUMN "userId" SET DATA TYPE UUID USING "userId"::uuid;
ALTER TABLE "Organization" ALTER COLUMN "defaultBlockId" SET DATA TYPE UUID USING "defaultBlockId"::uuid, ALTER COLUMN "id" SET DATA TYPE UUID USING "id"::uuid, ALTER COLUMN "planId" SET DATA TYPE UUID USING "planId"::uuid;
ALTER TABLE "ParkingBlock" ALTER COLUMN "id" SET DATA TYPE UUID USING "id"::uuid, ALTER COLUMN "organizationId" SET DATA TYPE UUID USING "organizationId"::uuid;
ALTER TABLE "ParkingEvent" ALTER COLUMN "createdById" SET DATA TYPE UUID USING "createdById"::uuid, ALTER COLUMN "id" SET DATA TYPE UUID USING "id"::uuid, ALTER COLUMN "organizationId" SET DATA TYPE UUID USING "organizationId"::uuid;
ALTER TABLE "ParkingEventBlock" ALTER COLUMN "blockId" SET DATA TYPE UUID USING "blockId"::uuid, ALTER COLUMN "eventId" SET DATA TYPE UUID USING "eventId"::uuid;
ALTER TABLE "PasswordResetToken" ALTER COLUMN "id" SET DATA TYPE UUID USING "id"::uuid, ALTER COLUMN "userId" SET DATA TYPE UUID USING "userId"::uuid;
ALTER TABLE "Plan" ALTER COLUMN "id" SET DATA TYPE UUID USING "id"::uuid;
ALTER TABLE "User" ALTER COLUMN "id" SET DATA TYPE UUID USING "id"::uuid, ALTER COLUMN "lastOrganizationId" SET DATA TYPE UUID USING "lastOrganizationId"::uuid;
ALTER TABLE "Vehicle" ALTER COLUMN "currentBlockId" SET DATA TYPE UUID USING "currentBlockId"::uuid, ALTER COLUMN "id" SET DATA TYPE UUID USING "id"::uuid, ALTER COLUMN "organizationId" SET DATA TYPE UUID USING "organizationId"::uuid, ALTER COLUMN "ownerId" SET DATA TYPE UUID USING "ownerId"::uuid;
ALTER TABLE "Invitation" ALTER COLUMN "id" SET DATA TYPE UUID USING "id"::uuid, ALTER COLUMN "organizationId" SET DATA TYPE UUID USING "organizationId"::uuid, ALTER COLUMN "invitedById" SET DATA TYPE UUID USING "invitedById"::uuid;

-- 6) Recrear las FK con las mismas reglas
ALTER TABLE "PasswordResetToken" ADD CONSTRAINT "PasswordResetToken_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"(id) ON UPDATE CASCADE ON DELETE CASCADE;
ALTER TABLE "Vehicle" ADD CONSTRAINT "Vehicle_currentBlockId_fkey" FOREIGN KEY ("currentBlockId") REFERENCES "ParkingBlock"(id) ON UPDATE CASCADE ON DELETE SET NULL;
ALTER TABLE "Vehicle" ADD CONSTRAINT "Vehicle_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"(id) ON UPDATE CASCADE ON DELETE RESTRICT;
ALTER TABLE "Vehicle" ADD CONSTRAINT "Vehicle_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"(id) ON UPDATE CASCADE ON DELETE CASCADE;
ALTER TABLE "ParkingBlock" ADD CONSTRAINT "ParkingBlock_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"(id) ON UPDATE CASCADE ON DELETE RESTRICT;
ALTER TABLE "AccessLog" ADD CONSTRAINT "AccessLog_blockId_fkey" FOREIGN KEY ("blockId") REFERENCES "ParkingBlock"(id) ON UPDATE CASCADE ON DELETE SET NULL;
ALTER TABLE "AccessLog" ADD CONSTRAINT "AccessLog_guardId_fkey" FOREIGN KEY ("guardId") REFERENCES "User"(id) ON UPDATE CASCADE ON DELETE SET NULL;
ALTER TABLE "AccessLog" ADD CONSTRAINT "AccessLog_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"(id) ON UPDATE CASCADE ON DELETE RESTRICT;
ALTER TABLE "AccessLog" ADD CONSTRAINT "AccessLog_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"(id) ON UPDATE CASCADE ON DELETE SET NULL;
ALTER TABLE "AccessLog" ADD CONSTRAINT "AccessLog_vehicleId_fkey" FOREIGN KEY ("vehicleId") REFERENCES "Vehicle"(id) ON UPDATE CASCADE ON DELETE CASCADE;
ALTER TABLE "Infraction" ADD CONSTRAINT "Infraction_guardId_fkey" FOREIGN KEY ("guardId") REFERENCES "User"(id) ON UPDATE CASCADE ON DELETE RESTRICT;
ALTER TABLE "Infraction" ADD CONSTRAINT "Infraction_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"(id) ON UPDATE CASCADE ON DELETE RESTRICT;
ALTER TABLE "Infraction" ADD CONSTRAINT "Infraction_resolvedById_fkey" FOREIGN KEY ("resolvedById") REFERENCES "User"(id) ON UPDATE CASCADE ON DELETE SET NULL;
ALTER TABLE "Infraction" ADD CONSTRAINT "Infraction_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"(id) ON UPDATE CASCADE ON DELETE SET NULL;
ALTER TABLE "Infraction" ADD CONSTRAINT "Infraction_vehicleId_fkey" FOREIGN KEY ("vehicleId") REFERENCES "Vehicle"(id) ON UPDATE CASCADE ON DELETE CASCADE;
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "ParkingEvent"(id) ON UPDATE CASCADE ON DELETE SET NULL;
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"(id) ON UPDATE CASCADE ON DELETE RESTRICT;
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"(id) ON UPDATE CASCADE ON DELETE CASCADE;
ALTER TABLE "Organization" ADD CONSTRAINT "Organization_defaultBlockId_fkey" FOREIGN KEY ("defaultBlockId") REFERENCES "ParkingBlock"(id) ON UPDATE CASCADE ON DELETE RESTRICT;
ALTER TABLE "Organization" ADD CONSTRAINT "Organization_planId_fkey" FOREIGN KEY ("planId") REFERENCES "Plan"(id) ON UPDATE CASCADE ON DELETE RESTRICT;
ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"(id) ON UPDATE CASCADE ON DELETE SET NULL;
ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"(id) ON UPDATE CASCADE ON DELETE SET NULL;
ALTER TABLE "Membership" ADD CONSTRAINT "Membership_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"(id) ON UPDATE CASCADE ON DELETE RESTRICT;
ALTER TABLE "Membership" ADD CONSTRAINT "Membership_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"(id) ON UPDATE CASCADE ON DELETE CASCADE;
ALTER TABLE "ParkingEvent" ADD CONSTRAINT "ParkingEvent_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"(id) ON UPDATE CASCADE ON DELETE SET NULL;
ALTER TABLE "ParkingEvent" ADD CONSTRAINT "ParkingEvent_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"(id) ON UPDATE CASCADE ON DELETE RESTRICT;
ALTER TABLE "ParkingEventBlock" ADD CONSTRAINT "ParkingEventBlock_blockId_fkey" FOREIGN KEY ("blockId") REFERENCES "ParkingBlock"(id) ON UPDATE CASCADE ON DELETE CASCADE;
ALTER TABLE "ParkingEventBlock" ADD CONSTRAINT "ParkingEventBlock_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "ParkingEvent"(id) ON UPDATE CASCADE ON DELETE CASCADE;
ALTER TABLE "Invitation" ADD CONSTRAINT "Invitation_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"(id) ON UPDATE CASCADE ON DELETE CASCADE;
ALTER TABLE "Invitation" ADD CONSTRAINT "Invitation_invitedById_fkey" FOREIGN KEY ("invitedById") REFERENCES "User"(id) ON UPDATE CASCADE ON DELETE SET NULL;
