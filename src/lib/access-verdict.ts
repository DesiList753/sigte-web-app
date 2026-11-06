/**
 * Veredicto único de acceso (Fase R, C4), compartido por la consulta en
 * pórtico, el registro manual, el QR, la reubicación y la cámara LPR.
 *
 * Prioridad: STOLEN > BLOCKED > OWNER_INACTIVE. Los tres deniegan; BLOCKED y
 * OWNER_INACTIVE se pueden forzar con MANUAL + IN + nota (queda encadenado);
 * STOLEN no se puede forzar por ninguna vía ni rol.
 */
export type DenyReason = "STOLEN" | "BLOCKED" | "OWNER_INACTIVE";

export type AccessVerdict = { verdict: "ALLOW" } | { verdict: "DENY"; reason: DenyReason; overridable: boolean };

export function evaluateVehicleAccess(v: { stolen: boolean; authorized: boolean; ownerActive: boolean }): AccessVerdict {
  if (v.stolen) return { verdict: "DENY", reason: "STOLEN", overridable: false };
  if (!v.authorized) return { verdict: "DENY", reason: "BLOCKED", overridable: true };
  if (!v.ownerActive) return { verdict: "DENY", reason: "OWNER_INACTIVE", overridable: true };
  return { verdict: "ALLOW" };
}

/** Motivo que ve el guardia (GuardVerdict.motivo). */
export const GUARD_REASON = {
  STOLEN: "VEHICULO_ROBADO",
  BLOCKED: "VEHICULO_NO_AUTORIZADO",
  OWNER_INACTIVE: "MIEMBRO_INACTIVO",
} as const satisfies Record<DenyReason, string>;

export const REASON_TEXT: Record<DenyReason, string> = {
  STOLEN: "Vehículo con encargo por robo",
  BLOCKED: "Vehículo no autorizado",
  OWNER_INACTIVE: "El titular no está activo en la organización",
};
