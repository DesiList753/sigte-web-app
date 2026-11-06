/**
 * Nombre de un bloque archivado (Fase 2, D10). `@@unique([organizationId, name])`
 * impediría reutilizar el nombre, así que al archivar se renombra con la fecha
 * y un sufijo del id (evita choques si se archiva dos veces el mismo día).
 */
export function archivedName(name: string, id: string, now: Date = new Date()): string {
  return `${name} (archivado ${now.toISOString().slice(0, 10)} · ${id.slice(0, 4)})`;
}
