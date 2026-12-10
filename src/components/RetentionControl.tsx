"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Badge, Modal } from "@/components/ui-system";
import { formatDate } from "@/lib/utils";
import type { RetentionCounts, RetentionResult } from "@/lib/retention";

const LABELS: { key: keyof RetentionCounts; label: string }[] = [
  { key: "accessLogs", label: "Accesos (3 años)" },
  { key: "infractions", label: "Infracciones cerradas (3 años)" },
  { key: "auditLogs", label: "Auditoría (3 años)" },
  { key: "vehicles", label: "Vehículos archivados (3 años)" },
  { key: "blocks", label: "Bloques archivados (3 años)" },
  { key: "securityEvents", label: "Eventos de seguridad (1 año)" },
  { key: "notifications", label: "Notificaciones (1 año)" },
  { key: "usedNonces", label: "Nonces QR vencidos" },
  { key: "rateLimitCounters", label: "Contadores de cuota" },
  { key: "passwordResetTokens", label: "Tokens de recuperación" },
];

/**
 * Control manual de retención y depuración (Fase 10, RT-05 / RQ-10).
 * Solo disponible en /platform/audit para SUPER_ADMIN.
 */
export function RetentionControl() {
  const [busy, setBusy] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [result, setResult] = useState<RetentionResult | null>(null);

  async function run(dryRun: boolean) {
    setBusy(true);
    try {
      const r = await fetch("/api/platform/retention", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ dryRun }),
      });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error ?? "No se pudo ejecutar la depuración");
      const parsed = data as RetentionResult;
      setResult(parsed);
      const total = Object.values(parsed.purged).reduce((a, b) => a + b, 0);
      if (dryRun) {
        toast.success(`Simulación lista: ${total} registro(s) elegible(s) para depuración`);
      } else {
        toast.success(
          parsed.partial
            ? `Depuración parcial: ${total} registro(s) eliminados (vuelve a ejecutar para completar)`
            : `Depuración completada: ${total} registro(s) eliminados y sellados en la cadena`
        );
      }
      setConfirmOpen(false);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const total = result ? Object.values(result.purged).reduce((a, b) => a + b, 0) : 0;

  return (
    <div>
      <div className="row between" style={{ gap: 12, alignItems: "center", flexWrap: "wrap" }}>
        <div>
          <span style={{ fontSize: 13, fontWeight: 600 }}>Retención y depuración de datos</span>
          <p className="muted" style={{ fontSize: 12, marginTop: 2 }}>
            Bitácoras e infracciones cerradas: 3 años · Eventos y notificaciones: 1 año · Efímeros: 1 día.
          </p>
        </div>
        <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
          <button type="button" className="btn ghost" onClick={() => run(true)} disabled={busy}>
            {busy ? "Procesando…" : "Simular depuración"}
          </button>
          <button type="button" className="btn secondary" onClick={() => setConfirmOpen(true)} disabled={busy}>
            Ejecutar depuración
          </button>
        </div>
      </div>

      {result && (
        <div style={{ marginTop: 12, paddingTop: 12, borderTop: "1px solid var(--line)" }} role="status">
          <div className="row" style={{ gap: 8, alignItems: "center", flexWrap: "wrap", marginBottom: 8 }}>
            <Badge kind={result.dryRun ? "info" : "go"}>{result.dryRun ? "Simulación (dry-run)" : "Ejecutado"}</Badge>
            {result.partial && <Badge kind="wait">Lote parcial</Badge>}
            <span style={{ fontSize: 12.5 }}>
              Total: <strong>{total}</strong> registro(s) · corte 3 años: {formatDate(result.cutoff)}
            </span>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(210px, 1fr))", gap: 6, fontSize: 12 }}>
            {LABELS.map(({ key, label }) => (
              <div key={key} className="row between" style={{ padding: "4px 8px", borderRadius: 6, background: "var(--surface-2, rgba(0,0,0,0.03))" }}>
                <span className="muted">{label}</span>
                <span className="mono" style={{ fontWeight: 600 }}>
                  {result.purged[key]}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {confirmOpen && (
        <Modal title="Confirmar depuración de datos" onClose={() => !busy && setConfirmOpen(false)} width={480}>
          <div style={{ display: "grid", gap: 14 }}>
            <p style={{ fontSize: 13.5 }}>
              Se eliminarán de forma definitiva todos los registros que ya cumplieron su plazo de retención (3 años en bitácoras y 1 año en eventos) y se sellará un eslabón <span className="mono">DATA_PRUNING</span> en la cadena de auditoría.
            </p>
            <div className="row" style={{ justifyContent: "flex-end", gap: 8 }}>
              <button type="button" className="btn ghost" onClick={() => setConfirmOpen(false)} disabled={busy}>
                Cancelar
              </button>
              <button type="button" className="btn primary" onClick={() => run(false)} disabled={busy}>
                {busy ? "Depurando…" : "Confirmar depuración"}
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
