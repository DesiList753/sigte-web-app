import { vehicleCreateData } from "@/lib/pii";

/**
 * Vehículo de prueba con la patente cifrada como en la base (Fase 5): reemplaza
 * `plate` por plateCipher/plateIndex/activePlateIndex con su id y organización.
 */
export function withCipher<T extends { id: string; organizationId: string; plate: string }>(v: T) {
  const { plate, ...rest } = v;
  return { ...rest, ...vehicleCreateData(v.organizationId, plate, v.id) };
}
