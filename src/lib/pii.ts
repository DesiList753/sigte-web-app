import { randomUUID } from "crypto";
import { blindIndex, decryptField, encryptField } from "./crypto";
import { maskName, maskPlate, normalizePlate } from "./masking";
import { evaluateVehicleAccess, GUARD_REASON } from "./access-verdict";
import { cleanRut, formatRut } from "./rut";

/**
 * Capa de acceso a datos personales cifrados (Fase 5). Las rutas no usan
 * criptografía directamente: escriben con *CreateData y buscan con *Where.
 */

// ─── Patentes ───────────────────────────────────────────────────────────

const plateAad = (vehicleId: string) => `vehicle:${vehicleId}:plate`;

export function plateIndexFor(organizationId: string, plate: string): string {
  return blindIndex("plate", normalizePlate(plate), organizationId);
}

/** Columnas de una patente nueva. El id se genera aquí porque lo necesita la AAD. */
export function vehicleCreateData(organizationId: string, plate: string, id: string = randomUUID()) {
  const normalized = normalizePlate(plate);
  const index = plateIndexFor(organizationId, normalized);
  return { id, plateCipher: encryptField(normalized, plateAad(id)), plateIndex: index, activePlateIndex: index };
}

/** Vehículo activo con esa patente (para findUnique). */
export function plateWhere(organizationId: string, plate: string) {
  return { organizationId_activePlateIndex: { organizationId, activePlateIndex: plateIndexFor(organizationId, plate) } };
}

/** Todos los vehículos con esa patente, incluidos los archivados (historial, encargos por robo). */
export function plateHistoryWhere(organizationId: string, plate: string) {
  return { organizationId, plateIndex: plateIndexFor(organizationId, plate) };
}

export function readPlate(v: { id: string; plateCipher: string }): string {
  return decryptField(v.plateCipher, plateAad(v.id));
}

type WithCipher = { id: string; plateCipher: string; plateIndex?: string; activePlateIndex?: string | null };

/**
 * Vehículo listo para enviar al cliente: sin texto cifrado ni índices, con la
 * patente descifrada (`view: "full"`) o enmascarada (`view: "masked"`).
 */
export function toVehicleJSON<T extends WithCipher>(v: T, view: "full" | "masked" = "full") {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { plateCipher, plateIndex, activePlateIndex, ...rest } = v;
  const plate = readPlate(v);
  return { ...rest, plate: view === "full" ? plate : maskPlate(plate) };
}

/** Patente enmascarada para mensajes y registros secundarios (notificaciones, AuditLog). */
export function maskedPlateOf(v: { id: string; plateCipher: string }): string {
  return maskPlate(readPlate(v));
}

// ─── RUT ────────────────────────────────────────────────────────────────

const rutAad = (userId: string) => `user:${userId}:rut`;

/** Sin puntos ni guion, sin ceros a la izquierda, DV en mayúscula. */
export function normalizeRut(rut: string): string {
  return cleanRut(rut).replace(/^0+/, "");
}

export function rutIndexFor(rut: string): string {
  return blindIndex("rut", normalizeRut(rut));
}

/** Columnas del RUT de un usuario. Se guarda formateado ("12.345.678-5") para mostrarlo. */
export function rutData(userId: string, rut: string) {
  return { rutCipher: encryptField(formatRut(normalizeRut(rut)), rutAad(userId)), rutIndex: rutIndexFor(rut) };
}

export function readRut(u: { id: string; rutCipher: string | null }): string | null {
  return u.rutCipher ? decryptField(u.rutCipher, rutAad(u.id)) : null;
}

// ─── Vista de caseta (Fase 7, RT-03 / RQ-03 / D7) ───────────────────────

export type GuardVerdict = {
  veredicto: "ALLOW" | "DENY";
  autorizado: boolean;
  motivo?: (typeof GUARD_REASON)[keyof typeof GUARD_REASON];
  /** true si el ingreso se puede forzar con MANUAL + nota (C4); nunca ante un robo. */
  forzable?: boolean;
  nombreApellido: string;
  patenteEnmascarada: string;
  /** Marca, modelo y color: no identifican a la persona y ayudan a cotejar el vehículo físico. */
  vehiculo: string;
  /** UUID opaco: necesario para MANUAL, salidas y reubicaciones. */
  vehicleRef: string;
  bloque: { id: string; name: string } | null;
};

/** Claves que puede ver el guardia. La prueba de allowlist (RQ-03) falla ante cualquier otra. */
export const GUARD_VERDICT_KEYS: readonly (keyof GuardVerdict)[] = [
  "veredicto",
  "autorizado",
  "motivo",
  "forzable",
  "nombreApellido",
  "patenteEnmascarada",
  "vehiculo",
  "vehicleRef",
  "bloque",
];

type VerdictInput = {
  id: string;
  plateCipher: string;
  authorized: boolean;
  stolen?: boolean;
  make: string | null;
  model: string | null;
  color: string | null;
  currentBlock?: { id: string; name: string } | null;
  owner: { name: string; memberships?: { active?: boolean }[] };
};

export function toGuardVerdict(v: VerdictInput): GuardVerdict {
  const ownerActive = v.owner.memberships?.[0]?.active ?? true;
  const result = evaluateVehicleAccess({ stolen: !!v.stolen, authorized: v.authorized, ownerActive });
  const verdict: GuardVerdict = {
    veredicto: result.verdict,
    autorizado: result.verdict === "ALLOW",
    nombreApellido: maskName(v.owner.name),
    patenteEnmascarada: maskedPlateOf(v),
    vehiculo: [[v.make, v.model].filter(Boolean).join(" "), v.color].filter(Boolean).join(" · "),
    vehicleRef: v.id,
    bloque: v.currentBlock ? { id: v.currentBlock.id, name: v.currentBlock.name } : null,
  };
  if (result.verdict === "DENY") {
    verdict.motivo = GUARD_REASON[result.reason];
    verdict.forzable = result.overridable;
  }
  return verdict;
}
