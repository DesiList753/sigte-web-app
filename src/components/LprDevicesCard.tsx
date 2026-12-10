"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Badge, Card, Modal } from "@/components/ui-system";
import { I } from "@/components/Icon";

/** Cámaras LPR de la organización (Fase 9, D4): alta, rotación y revocación de claves. */
type Device = {
  id: string;
  name: string;
  gateLabel: string;
  block: { id: string; name: string } | null;
  keyPrefix: string;
  active: boolean;
  revokedAt: string | null;
  online: boolean;
  lastSeenAt: string | null;
};
type Block = { id: string; name: string };

function lastSeen(iso: string | null) {
  if (!iso) return "Sin conexión aún";
  return new Date(iso).toLocaleString("es-CL", { dateStyle: "short", timeStyle: "medium" });
}

export function LprDevicesCard() {
  const [devices, setDevices] = useState<Device[] | null>(null);
  const [blocks, setBlocks] = useState<Block[]>([]);
  const [showNew, setShowNew] = useState(false);
  const [form, setForm] = useState({ name: "", gateLabel: "", blockId: "" });
  const [busy, setBusy] = useState(false);
  // La clave se muestra una sola vez, al crear o rotar.
  const [issued, setIssued] = useState<{ name: string; apiKey: string } | null>(null);

  async function load() {
    const r = await fetch("/api/lpr-devices");
    if (r.ok) setDevices((await r.json()).devices);
  }

  useEffect(() => {
    fetch("/api/lpr-devices")
      .then((r) => (r.ok ? r.json() : { devices: [] }))
      .then((d) => setDevices(d.devices));
    fetch("/api/parking")
      .then((r) => (r.ok ? r.json() : { blocks: [] }))
      .then((d) => setBlocks((d.blocks ?? []).map((b: Block) => ({ id: b.id, name: b.name }))));
  }, []);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const r = await fetch("/api/lpr-devices", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: form.name.trim(), gateLabel: form.gateLabel.trim(), blockId: form.blockId || null }),
      });
      const data = await r.json();
      if (!r.ok) {
        toast.error(data.issues?.[0]?.message ?? data.error ?? "No se pudo crear");
        return;
      }
      setShowNew(false);
      setForm({ name: "", gateLabel: "", blockId: "" });
      setIssued({ name: data.device.name, apiKey: data.apiKey });
      load();
    } finally {
      setBusy(false);
    }
  }

  async function act(d: Device, action: "rotate" | "revoke") {
    const question =
      action === "rotate"
        ? `¿Rotar la clave de ${d.name}? La cámara dejará de funcionar hasta que configures la clave nueva.`
        : `¿Revocar ${d.name}? La cámara no podrá volver a registrar accesos.`;
    if (!confirm(question)) return;
    const r = await fetch(`/api/lpr-devices/${d.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action }),
    });
    const data = await r.json();
    if (!r.ok) {
      toast.error(data.error ?? "No se pudo completar");
      return;
    }
    if (data.apiKey) setIssued({ name: d.name, apiKey: data.apiKey });
    else toast.success("Cámara revocada");
    load();
  }

  async function copyKey() {
    if (!issued) return;
    try {
      await navigator.clipboard.writeText(issued.apiKey);
      toast.success("Clave copiada");
    } catch {
      toast.error("No se pudo copiar");
    }
  }

  return (
    <Card
      title="Portería LPR"
      action={
        <button type="button" className="btn primary" onClick={() => setShowNew(true)}>
          <I name="plus" size={18} />
          Nueva cámara
        </button>
      }
    >
      <p className="muted" style={{ fontSize: 13, marginBottom: 12 }}>
        Cada cámara se autentica con su propia clave. Si deja de enviar señal por más de 3,5 segundos, la caseta pasa a
        QR o credencial.
      </p>
      <table className="table">
        <thead>
          <tr>
            <th>Cámara</th>
            <th>Portería</th>
            <th>Bloque</th>
            <th>Estado</th>
            <th>Última señal</th>
            <th style={{ textAlign: "right" }}>Acciones</th>
          </tr>
        </thead>
        <tbody>
          {devices === null ? (
            <tr>
              <td colSpan={6} style={{ textAlign: "center", padding: 24 }} className="muted">
                Cargando…
              </td>
            </tr>
          ) : devices.length === 0 ? (
            <tr>
              <td colSpan={6} style={{ textAlign: "center", padding: 24 }} className="muted">
                Sin cámaras registradas
              </td>
            </tr>
          ) : (
            devices.map((d) => (
              <tr key={d.id}>
                <td>
                  <span style={{ fontWeight: 600 }}>{d.name}</span>
                  <span className="muted mono" style={{ display: "block", fontSize: 12 }}>
                    sigte_lpr_{d.keyPrefix}_…
                  </span>
                </td>
                <td>{d.gateLabel}</td>
                <td className="muted">{d.block?.name ?? "Bloque por defecto"}</td>
                <td>
                  {d.revokedAt ? (
                    <Badge kind="neutral">Revocada</Badge>
                  ) : d.online ? (
                    <Badge kind="go">En línea</Badge>
                  ) : (
                    <Badge kind="no">Fuera de línea</Badge>
                  )}
                </td>
                <td className="muted" style={{ fontSize: 12.5 }}>{lastSeen(d.lastSeenAt)}</td>
                <td style={{ textAlign: "right" }}>
                  {!d.revokedAt && (
                    <span className="row" style={{ gap: 6, justifyContent: "flex-end" }}>
                      <button type="button" className="btn ghost" onClick={() => act(d, "rotate")}>
                        <I name="refresh" size={16} />
                        Rotar clave
                      </button>
                      <button type="button" className="btn ghost" onClick={() => act(d, "revoke")}>
                        <I name="lock" size={16} />
                        Revocar
                      </button>
                    </span>
                  )}
                </td>
              </tr>
            ))
          )}
        </tbody>
      </table>

      {showNew && (
        <Modal title="Nueva cámara LPR" onClose={() => setShowNew(false)}>
          <form onSubmit={create} style={{ display: "grid", gap: 14 }}>
            <div className="field">
              <label className="field-lbl" htmlFor="lpr-name">Nombre</label>
              <input
                id="lpr-name"
                className="input"
                required
                minLength={2}
                maxLength={60}
                placeholder="Cámara acceso principal"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
              />
            </div>
            <div className="field">
              <label className="field-lbl" htmlFor="lpr-gate">Portería</label>
              <input
                id="lpr-gate"
                className="input"
                required
                maxLength={40}
                placeholder="Acceso Av. España"
                value={form.gateLabel}
                onChange={(e) => setForm({ ...form, gateLabel: e.target.value })}
              />
            </div>
            <div className="field">
              <label className="field-lbl" htmlFor="lpr-block">Bloque de ingreso</label>
              <select
                id="lpr-block"
                className="select"
                value={form.blockId}
                onChange={(e) => setForm({ ...form, blockId: e.target.value })}
              >
                <option value="">Bloque por defecto de la organización</option>
                {blocks.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="row" style={{ justifyContent: "flex-end", gap: 8 }}>
              <button type="button" className="btn ghost" onClick={() => setShowNew(false)}>
                Cancelar
              </button>
              <button type="submit" className="btn primary" disabled={busy}>
                {busy ? "Creando…" : "Crear cámara"}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {issued && (
        <Modal title={`Clave de ${issued.name}`} onClose={() => setIssued(null)} width={520}>
          <div style={{ display: "grid", gap: 14 }}>
            <div className="callout warn" style={{ padding: "8px 12px", fontSize: 12.5 }}>
              Copia la clave y configúrala en la cámara (cabecera <span className="mono">X-LPR-API-Key</span>). No se
              volverá a mostrar.
            </div>
            <div className="row" style={{ gap: 8 }}>
              <input
                className="input mono"
                style={{ textTransform: "none", flex: 1, minWidth: 0 }}
                readOnly
                value={issued.apiKey}
                aria-label="Clave de la cámara"
              />
              <button type="button" className="btn secondary" onClick={copyKey}>
                Copiar
              </button>
            </div>
            <div className="row" style={{ justifyContent: "flex-end" }}>
              <button type="button" className="btn primary" onClick={() => setIssued(null)}>
                Listo
              </button>
            </div>
          </div>
        </Modal>
      )}
    </Card>
  );
}
