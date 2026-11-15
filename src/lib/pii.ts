import { randomUUID } from "crypto";
import { blindIndex, decryptField, encryptField } from "./crypto";
import { maskName, maskPlate, normalizePlate } from "./masking";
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

/** Todos los vehículos con esa patente, incluidos los archivados (historial). */
export function plateHistoryWhere(organizationId: string, plate: string) {
  return { organizationId, plateIndex: plateIndexFor(organizationId, plate) };
}

export function readPlate(v: { id: string; plateCipher: string }): string {
  return decryptField(v.plateCipher, plateAad(v.id));
}

type WithCipher = { id: string; plateCipher: string; plateIndex?: string; activePlateIndex?: string | null };

/**
 * Vehículo listo para enviar al cliente: sin texto cifrado ni índices y con la
 * patente descifrada. La patente completa es un dato operativo (el guardia la
 * coteja con el vehículo físico); se descifra solo en el servidor.
 */
export function toVehicleJSON<T extends WithCipher>(v: T) {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { plateCipher, plateIndex, activePlateIndex, ...rest } = v;
  return { ...rest, plate: readPlate(v) };
}

/** Patente enmascarada para lo que queda guardado en claro (notificaciones, AuditLog). */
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
  motivo?: "VEHICULO_NO_AUTORIZADO";
  nombreApellido: string;
  /** Patente completa: dato operativo para cotejar el vehículo físico. */
  patente: string;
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
  "nombreApellido",
  "patente",
  "vehiculo",
  "vehicleRef",
  "bloque",
];

type VerdictInput = {
  id: string;
  plateCipher: string;
  authorized: boolean;
  make: string | null;
  model: string | null;
  color: string | null;
  currentBlock?: { id: string; name: string } | null;
  owner: { name: string; memberships?: { active?: boolean }[] };
};

export function toGuardVerdict(v: VerdictInput): GuardVerdict {
  const verdict: GuardVerdict = {
    veredicto: v.authorized ? "ALLOW" : "DENY",
    autorizado: v.authorized,
    nombreApellido: maskName(v.owner.name),
    patente: readPlate(v),
    vehiculo: [[v.make, v.model].filter(Boolean).join(" "), v.color].filter(Boolean).join(" · "),
    vehicleRef: v.id,
    bloque: v.currentBlock ? { id: v.currentBlock.id, name: v.currentBlock.name } : null,
  };
  if (!v.authorized) verdict.motivo = "VEHICULO_NO_AUTORIZADO";
  return verdict;
}
