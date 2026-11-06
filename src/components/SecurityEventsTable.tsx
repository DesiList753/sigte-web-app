"use client";

import { useEffect, useState } from "react";
import { formatDate } from "@/lib/utils";

type SecurityEventRow = {
  id: string;
  createdAt: string;
  type: string;
  severity: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
  organizationId: string | null;
  route: string;
  actorRef: string | null;
  sessionRef: string | null;
  detail: unknown;
};

const SEVERITY_LABEL = { LOW: "Baja", MEDIUM: "Media", HIGH: "Alta", CRITICAL: "Crítica" } as const;
const SEVERITY_CLASS = { LOW: "", MEDIUM: "wait", HIGH: "no", CRITICAL: "no" } as const;

/** Eventos de seguridad (Fase 4). Las referencias son HMAC: no identifican a nadie sin la clave. */
export function SecurityEventsTable({ organizationId, organizations }: { organizationId: string; organizations: Map<string, string> }) {
  const [type, setType] = useState("");
  const [types, setTypes] = useState<string[]>([]);
  const [events, setEvents] = useState<SecurityEventRow[] | null>(null);

  useEffect(() => {
    const q = new URLSearchParams({ limit: "200" });
    if (type) q.set("type", type);
    if (organizationId) q.set("organizationId", organizationId);
    fetch(`/api/platform/security-events?${q}`)
      .then((r) => r.json())
      .then((data) => {
        setEvents(data.events ?? []);
        setTypes(data.types ?? []);
      });
  }, [type, organizationId]);

  return (
    <div>
      <div className="row" style={{ padding: 12, gap: 12 }}>
        <select className="select" style={{ width: "auto", minWidth: 220 }} aria-label="Filtrar por tipo" value={type} onChange={(e) => setType(e.target.value)}>
          <option value="">Todos los tipos</option>
          {types.map((t) => (
            <option key={t} value={t}>{t}</option>
          ))}
        </select>
      </div>
      <div style={{ overflowX: "auto" }}>
        <table className="table">
          <thead>
            <tr>
              <th>Fecha</th>
              <th>Tipo</th>
              <th>Severidad</th>
              <th>Organización</th>
              <th>Ruta</th>
              <th>Actor (ref.)</th>
              <th>Detalle</th>
            </tr>
          </thead>
          <tbody>
            {events?.map((e) => (
              <tr key={e.id}>
                <td className="mono muted" style={{ whiteSpace: "nowrap", fontSize: 12.5 }}>{formatDate(e.createdAt)}</td>
                <td className="mono" style={{ fontSize: 12.5 }}>{e.type}</td>
                <td><span className={`badge ${SEVERITY_CLASS[e.severity]}`}>{SEVERITY_LABEL[e.severity]}</span></td>
                <td>{e.organizationId ? organizations.get(e.organizationId) ?? "—" : "Plataforma"}</td>
                <td className="mono muted" style={{ fontSize: 12 }}>{e.route}</td>
                <td className="mono muted" style={{ fontSize: 12 }}>{e.actorRef ? `${e.actorRef.slice(0, 10)}…` : "—"}</td>
                <td className="mono muted" style={{ fontSize: 12 }}>{e.detail ? JSON.stringify(e.detail) : "—"}</td>
              </tr>
            ))}
            {events?.length === 0 && (
              <tr>
                <td colSpan={7} className="muted" style={{ textAlign: "center", padding: 24 }}>Sin eventos</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {events === null && <p className="muted" style={{ padding: 24, textAlign: "center" }}>Cargando…</p>}
    </div>
  );
}
