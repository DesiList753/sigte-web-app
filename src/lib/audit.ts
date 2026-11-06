import type { AccessLog, AuditAction, AuditEntity, Infraction, Prisma } from "@prisma/client";
import { appendChain, sealPayload, type ChainEventType } from "./audit-chain";
import { pseudonymRef } from "./crypto";

export type AuditInput = {
  organizationId: string | null;
  actor: { sub: string; name: string };
  action: AuditAction;
  entity: AuditEntity;
  entityId?: string | null;
  /** Sin datos personales en claro: ids, enums y valores enmascarados (Fase 5). */
  detail?: Prisma.InputJsonObject;
};

export function auditData(input: AuditInput): Prisma.AuditLogUncheckedCreateInput {
  return {
    organizationId: input.organizationId,
    actorId: input.actor.sub,
    actorName: input.actor.name,
    action: input.action,
    entity: input.entity,
    entityId: input.entityId ?? null,
    detail: input.detail,
  };
}

export function actorRef(userId: string) {
  return pseudonymRef("actor", userId);
}

/** Actor de las tareas automáticas (cron, depuración, anclaje). */
export const SYSTEM_ACTOR_REF = () => pseudonymRef("actor", "system");

/**
 * Crea el AuditLog y su eslabón ADMIN_ACTION en la misma transacción (Fase 3):
 * si la acción se revierte, el registro y el eslabón también.
 */
export async function recordAudit(tx: Prisma.TransactionClient, input: AuditInput) {
  const log = await tx.auditLog.create({ data: auditData(input) });
  await appendChain(tx, {
    eventType: "ADMIN_ACTION",
    organizationId: input.organizationId,
    actorRef: actorRef(input.actor.sub),
    subjectRef: log.id,
    payload: sealPayload("AuditLog", log, { action: input.action, entity: input.entity, entityId: input.entityId ?? null }),
  });
  return log;
}

/** Sella un acceso recién creado (ACCESS_REGISTERED o ACCESS_OVERRIDDEN). */
export async function sealAccess(
  tx: Prisma.TransactionClient,
  log: AccessLog,
  opts: { actorRef: string; eventType?: ChainEventType; extra?: Prisma.InputJsonObject }
) {
  await appendChain(tx, {
    eventType: opts.eventType ?? "ACCESS_REGISTERED",
    organizationId: log.organizationId,
    actorRef: opts.actorRef,
    subjectRef: log.id,
    payload: sealPayload("AccessLog", log, {
      vehicleId: log.vehicleId,
      method: log.method,
      direction: log.direction,
      authorized: log.authorized,
      blockId: log.blockId,
      ...opts.extra,
    }),
  });
}

/** Sella la creación o el cambio de estado de una infracción. */
export async function sealInfraction(
  tx: Prisma.TransactionClient,
  inf: Infraction,
  eventType: "INFRACTION_CREATED" | "INFRACTION_STATUS_CHANGED",
  actorId: string
) {
  await appendChain(tx, {
    eventType,
    organizationId: inf.organizationId,
    actorRef: actorRef(actorId),
    subjectRef: inf.id,
    payload: sealPayload("Infraction", inf, { vehicleId: inf.vehicleId, type: inf.type, status: inf.status }),
  });
}
