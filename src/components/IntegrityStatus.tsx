"use client";

import { useState } from "react";
import { toast } from "sonner";
import { formatDate } from "@/lib/utils";

export type IntegrityInfo = { valid: boolean; verifiedAt: string; source: "manual" | "cron" } | null;

/**
 * Estado de la cadena de auditoría inmutable (Fase 3). En la plataforma
 * permite verificar en el momento; en una organización solo muestra el
 * último resultado global.
 */
export function IntegrityStatus({ status, canVerify }: { status: IntegrityInfo; canVerify?: boolean }) {
  const [current, setCurrent] = useState<IntegrityInfo>(status);
  const [busy, setBusy] = useState(false);
  const shown = current ?? status;

  async function verify() {
    setBusy(true);
    try {
      const r = await fetch("/api/platform/audit/verify", { method: "POST" });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error ?? "No se pudo verificar");
      setCurrent(data.status);
      if (data.status.valid) toast.success(`Cadena íntegra: ${data.chain.count} eslabones verificados`);
      else
        toast.error(
          data.chain.valid
            ? `Se detectaron ${data.rows.mismatches.length + data.rows.missing.length} registros alterados`
            : `Cadena rota en la secuencia ${data.chain.brokenAt} (${data.chain.reason})`
        );
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const tone = !shown ? "var(--ink-400)" : shown.valid ? "var(--ok)" : "var(--no)";
  return (
    <div className="row" style={{ gap: 12, alignItems: "center", flexWrap: "wrap" }} role="status">
      <span style={{ width: 10, height: 10, borderRadius: 999, background: tone, display: "inline-block" }} aria-hidden />
      <span style={{ fontSize: 13 }}>
        {!shown
          ? "Integridad de la bitácora: aún sin verificar"
          : shown.valid
          ? `Bitácora íntegra · verificada ${formatDate(shown.verifiedAt)}${shown.source === "cron" ? " (automática)" : ""}`
          : `Se detectó una alteración en la bitácora · ${formatDate(shown.verifiedAt)}`}
      </span>
      {canVerify && (
        <button className="btn ghost" onClick={verify} disabled={busy}>
          {busy ? "Verificando…" : "Verificar integridad"}
        </button>
      )}
    </div>
  );
}
