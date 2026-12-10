"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { Card, Plate, Badge, Metric } from "@/components/ui-system";
import { I } from "@/components/Icon";
import { QrScanner } from "@/components/QrScanner";
import { useFeature } from "@/components/PlanContext";

/** Veredicto minimizado de caseta (Fase 7, D7): sin RUT, correo, credencial, rol ni infracciones. */
type Verdict = {
  veredicto: "ALLOW" | "DENY";
  autorizado: boolean;
  motivo?: "VEHICULO_NO_AUTORIZADO";
  nombreApellido: string;
  patente: string;
  vehiculo: string;
  vehicleRef: string;
  bloque: { id: string; name: string } | null;
};
const MOTIVO: Record<NonNullable<Verdict["motivo"]>, string> = {
  VEHICULO_NO_AUTORIZADO: "Vehículo no autorizado",
};
type Block = {
  id: string;
  name: string;
  capacity: number;
  occupied: number;
  free: number;
  entryAllowed?: boolean;
  closedReason?: string | null;
  isDefault: boolean;
};
type Totals = { inside: number; capacity: number; free: number; defaultBlockId: string | null };
type LookupResponse = { verdict: Verdict | null; qrError?: "invalido" | "expirado" | "usado" };

export default function GuardAccess() {
  const qrEnabled = useFeature("QR");
  const credentialsEnabled = useFeature("CREDENTIALS");
  const [mode, setMode] = useState<"plate" | "qr" | "uid">("plate");
  const [query, setQuery] = useState("");
  const [result, setResult] = useState<LookupResponse | null>(null);
  // Valor con el que se identificó el vehículo: el registro vuelve a enviarlo
  // (patente, token QR o credencial) para que el servidor lo valide de nuevo.
  const [identifiedBy, setIdentifiedBy] = useState<{ mode: typeof mode; value: string } | null>(null);
  const [blocks, setBlocks] = useState<Block[]>([]);
  const [totals, setTotals] = useState<Totals | null>(null);
  const [selectedBlock, setSelectedBlock] = useState<string>(""); // "" = usar default
  const [busy, setBusy] = useState(false);
  const [scanning, setScanning] = useState(false);
  const lprEnabled = useFeature("LPR");
  // Porterías con la cámara LPR fuera de línea (Fase 9, RQ-08): sin señal > 3,5 s.
  // Polling cada 1 s (LPR_STATUS_POLL_MS) → conmutación en ≤ 4,5 s en el peor caso.
  const [lprOffline, setLprOffline] = useState<string[]>([]);

  useEffect(() => {
    refreshParking();
  }, []);

  useEffect(() => {
    if (!lprEnabled) return;
    let alive = true;
    let wasOffline = false;
    async function poll() {
      try {
        const r = await fetch("/api/lpr-devices/status");
        if (!r.ok || !alive) return;
        const data: { devices: { gateLabel: string; online: boolean }[] } = await r.json();
        const gates = data.devices.filter((d) => !d.online).map((d) => d.gateLabel);
        setLprOffline(gates);
        // Al caer la cámara, la caseta pasa sola al método de contingencia.
        if (gates.length > 0 && !wasOffline) {
          performance.mark("sigte:lpr-offline-shown");
          setMode(qrEnabled ? "qr" : "uid");
          setResult(null);
          setQuery("");
        }
        wasOffline = gates.length > 0;
      } catch {
        // Sin red: el próximo ciclo vuelve a intentar.
      }
    }
    poll();
    const timer = setInterval(poll, 1000);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [lprEnabled, qrEnabled]);

  async function refreshParking() {
    const r = await fetch("/api/parking").then((r) => r.json());
    setBlocks(r.blocks ?? []);
    setTotals(r.totals ?? null);
  }

  async function lookup(value?: string) {
    const v = (value ?? query).trim();
    if (!v) return;
    // RQ-02: marca Performance API para medir las 30 lecturas del ciclo en caseta (≤ 2 s).
    performance.mark("sigte:lookup-start");
    const r = await fetch(
      `/api/access/lookup?${mode}=${encodeURIComponent(v)}&view=guard`
    ).then((r) => r.json());
    setResult(r);
    setIdentifiedBy(r.verdict ? { mode, value: v } : null);
    performance.mark("sigte:lookup-end");
    performance.measure("sigte:verdict-cycle", "sigte:lookup-start", "sigte:lookup-end");
    if (r.qrError === "expirado") toast.error("QR expirado (válido por 5 minutos)");
    else if (r.qrError === "invalido") toast.error("QR inválido o falsificado");
    else if (r.qrError === "usado") toast.error("Este QR ya fue utilizado. Pide al conductor que genere uno nuevo.");
    else if (!r.verdict) toast.error("Vehículo no encontrado en el sistema");
  }

  function handleScan(text: string) {
    setScanning(false);
    setQuery(text);
    lookup(text);
  }

  async function register(direction: "IN" | "OUT") {
    if (!result?.verdict || !identifiedBy) return;
    setBusy(true);
    try {
      const credential =
        identifiedBy.mode === "plate"
          ? { method: "PLATE", plate: identifiedBy.value }
          : identifiedBy.mode === "qr"
          ? { method: "QR", qrToken: identifiedBy.value }
          : { method: "CARD", credentialId: identifiedBy.value };
      const r = await fetch("/api/access", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...credential,
          direction,
          blockId: direction === "IN" ? selectedBlock || undefined : undefined,
        }),
      });
      const data = await r.json();
      if (!r.ok) {
        toast.error(data.error ?? "Error al registrar");
        // Un QR consumido o vencido no se puede reintentar: hay que identificar de nuevo.
        if (data.code === "QR_REPLAY" || data.code === "QR_EXPIRED" || data.code === "QR_INVALID") {
          setResult(null);
          setIdentifiedBy(null);
        }
      } else {
        if (data.warning) toast.warning(data.warning);
        toast.success(direction === "IN" ? "Ingreso registrado" : "Salida registrada");
        setQuery("");
        setResult(null);
        refreshParking();
      }
    } finally {
      setBusy(false);
    }
  }

  const defaultBlock = blocks.find((b) => b.isDefault);
  const pctGlobal = totals && totals.capacity > 0
    ? Math.round((totals.inside / totals.capacity) * 100)
    : 0;

  const MODES: { id: typeof mode; label: string; icon: string }[] = [
    { id: "plate", label: "Patente", icon: "camera" },
    ...(qrEnabled ? [{ id: "qr" as const, label: "QR", icon: "qr" }] : []),
    ...(credentialsEnabled ? [{ id: "uid" as const, label: "Credencial", icon: "idcard" }] : []),
  ];

  return (
    <div className="app-page">
      <div className="row between" style={{ marginBottom: 20, flexWrap: "wrap", gap: 12 }}>
        <div>
          <h1 style={{ fontFamily: "var(--ff-display)", fontSize: 24 }}>Control de acceso</h1>
          <p className="muted" style={{ fontSize: 13 }}>
            {["Validación por patente", qrEnabled && "código QR", credentialsEnabled && "credencial"]
              .filter(Boolean)
              .join(", ")}
          </p>
        </div>
        <Link href="/guard/occupancy" className="btn ghost">
          <I name="eye" size={16} />
          Ver estacionamiento en vivo
        </Link>
      </div>

      {totals && (
        <div className="row" style={{ gap: 12, marginBottom: 16, flexWrap: "wrap" }}>
          <div style={{ flex: 1, minWidth: 180 }}>
            <Metric
              label="Vehículos dentro · tiempo real"
              icon="parking"
              value={totals.inside}
              sub={`de ${totals.capacity} · ${pctGlobal}% ocupación`}
            />
          </div>
          <div style={{ flex: 1, minWidth: 180 }}>
            <Metric label="Cupos libres" icon="check" value={totals.free} sub="disponibles ahora" />
          </div>
          <div style={{ flex: 1, minWidth: 180 }}>
            <Metric label="Capacidad total" icon="barrier" value={totals.capacity} sub="suma de bloques" />
          </div>
        </div>
      )}

      {lprOffline.length > 0 && (
        <div className="callout warn" style={{ padding: "10px 14px", fontSize: 13.5 }}>
          <strong>LPR fuera de línea: usar QR o credencial.</strong> {lprOffline.join(", ")}
        </div>
      )}

      <Card title="Identificar vehículo">
        <p className="muted" style={{ fontSize: 13, marginBottom: 14 }}>
          Elige el método y escanea / ingresa el valor
        </p>

        <div className="row" style={{ gap: 8, marginBottom: 14, flexWrap: "wrap" }}>
          {MODES.map((m) => (
            <button
              key={m.id}
              type="button"
              className={"btn " + (mode === m.id ? "primary" : "ghost")}
              onClick={() => {
                setMode(m.id);
                setResult(null);
                setQuery("");
                setScanning(false);
              }}
            >
              <I name={m.icon} size={16} />
              {m.label}
            </button>
          ))}
        </div>

        <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
          <div className="searchbox" style={{ flex: 1, minWidth: 220 }}>
            <I name="search" size={17} />
            <input
              className="input mono"
              placeholder={
                mode === "plate"
                  ? "AABB12"
                  : mode === "qr"
                  ? "Escanea el código QR"
                  : "USR-2026-123"
              }
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && lookup()}
            />
          </div>
          {mode === "qr" && (
            <button
              className={"btn " + (scanning ? "" : "ghost")}
              onClick={() => setScanning((s) => !s)}
            >
              <I name="scan" size={16} />
              {scanning ? "Detener" : "Escanear"}
            </button>
          )}
          <button className="btn primary" onClick={() => lookup()}>
            <I name="search" size={16} />
            Buscar
          </button>
        </div>

        {scanning && mode === "qr" && (
          <QrScanner onScan={handleScan} onClose={() => setScanning(false)} />
        )}

        {result?.verdict && (
          <VerdictCard
            verdict={result.verdict}
            blocks={blocks}
            defaultBlock={defaultBlock}
            selectedBlock={selectedBlock}
            onBlockChange={setSelectedBlock}
            busy={busy}
            onIn={() => register("IN")}
            onOut={() => register("OUT")}
          />
        )}
      </Card>
    </div>
  );
}

function VerdictCard({
  verdict,
  blocks,
  defaultBlock,
  selectedBlock,
  onBlockChange,
  busy,
  onIn,
  onOut,
}: {
  verdict: Verdict;
  blocks: Block[];
  defaultBlock?: Block;
  selectedBlock: string;
  onBlockChange: (id: string) => void;
  busy: boolean;
  onIn: () => void;
  onOut: () => void;
}) {
  const inside = !!verdict.bloque;
  const targetBlock = selectedBlock
    ? blocks.find((b) => b.id === selectedBlock)
    : defaultBlock;
  const targetClosed = !inside && targetBlock?.entryAllowed === false;
  const allow = verdict.veredicto === "ALLOW";

  return (
    <Card pad="sm" style={{ marginTop: 16 }}>
      <div
        role="status"
        aria-live="assertive"
        style={{
          borderRadius: 10,
          padding: "14px 16px",
          marginBottom: 14,
          background: allow ? "var(--ok-050)" : "var(--no-050)",
          color: allow ? "var(--ok-700)" : "var(--no-700)",
          fontWeight: 700,
          fontSize: 20,
          display: "flex",
          alignItems: "center",
          gap: 10,
        }}
      >
        <I name={allow ? "check" : "x"} size={24} />
        {allow ? "ACCESO AUTORIZADO" : "ACCESO DENEGADO"}
      </div>
      {!allow && verdict.motivo && (
        <p style={{ fontSize: 13.5, marginBottom: 12, fontWeight: 600 }}>{MOTIVO[verdict.motivo]}</p>
      )}
      <div className="row between" style={{ alignItems: "flex-start", flexWrap: "wrap", gap: 12 }}>
        <div>
          <Plate size="lg">{verdict.patente}</Plate>
          <p className="muted" style={{ fontSize: 13, marginTop: 6 }}>{verdict.vehiculo || "—"}</p>
          <p style={{ fontSize: 15, marginTop: 8, fontWeight: 600 }}>{verdict.nombreApellido}</p>
          <p className="muted" style={{ fontSize: 12, marginTop: 4 }}>
            Coteja la patente, marca, modelo y color con el vehículo físico.
          </p>
        </div>
        {verdict.bloque && <Badge kind="info">{verdict.bloque.name}</Badge>}
      </div>
      {!inside && allow && (
        <div className="field" style={{ marginTop: 14 }}>
          <div className="row between" style={{ alignItems: "center" }}>
            <label className="field-lbl" htmlFor="bloque-asignar">Bloque a asignar (opcional)</label>
            {defaultBlock && (
              <Badge kind={defaultBlock.entryAllowed === false ? "no" : "info"}>
                Default: {defaultBlock.name}
                {defaultBlock.entryAllowed === false ? " (Cerrado)" : ""}
              </Badge>
            )}
          </div>
          <select
            id="bloque-asignar"
            className="select"
            value={selectedBlock}
            onChange={(e) => onBlockChange(e.target.value)}
          >
            <option value="" disabled={defaultBlock?.entryAllowed === false}>
              Usar default ({defaultBlock?.name ?? "No definido"}
              {defaultBlock?.entryAllowed === false ? " · Ingreso cerrado" : ""})
            </option>
            {blocks.map((b) => {
              const closed = b.entryAllowed === false;
              return (
                <option key={b.id} value={b.id} disabled={closed || b.free <= 0}>
                  {b.isDefault ? "⭐ " : ""}
                  {b.name} ·{" "}
                  {closed
                    ? `Cerrado (${b.closedReason ?? "sin ingreso"})`
                    : `${b.free}/${b.capacity} libres`}
                </option>
              );
            })}
          </select>
          {targetClosed ? (
            <div className="callout warn" style={{ padding: "8px 12px", fontSize: 12.5, marginTop: 4 }}>
              El bloque <strong>{targetBlock?.name}</strong> tiene el ingreso cerrado (
              {targetBlock?.closedReason ?? "no disponible"}). Elige un bloque habilitado.
            </div>
          ) : (
            <span className="field-hint">
              Si no eliges un bloque, el vehículo queda en{" "}
              {defaultBlock?.name ?? "el bloque default"} y lo puedes mover luego desde
              &quot;Estacionamiento en vivo&quot;.
            </span>
          )}
        </div>
      )}

      <div className="row" style={{ gap: 8, marginTop: 14 }}>
        <button
          className="btn primary lg"
          style={{ flex: 1 }}
          onClick={onIn}
          disabled={busy || !allow || inside || targetClosed}
        >
          <I name="login" size={18} />
          Registrar ingreso
        </button>
        <button
          className="btn lg"
          style={{ flex: 1 }}
          onClick={onOut}
          disabled={busy || !inside}
        >
          <I name="logout" size={18} />
          Registrar salida
        </button>
      </div>
    </Card>
  );
}
