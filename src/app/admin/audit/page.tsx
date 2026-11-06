"use client";

import { useEffect, useState } from "react";
import { Card } from "@/components/ui-system";
import { AuditTable, type AuditRow } from "@/components/AuditTable";
import { IntegrityStatus, type IntegrityInfo } from "@/components/IntegrityStatus";

export default function AdminAudit() {
  const [logs, setLogs] = useState<AuditRow[] | null>(null);
  const [integrity, setIntegrity] = useState<IntegrityInfo | undefined>(undefined);

  useEffect(() => {
    fetch("/api/audit")
      .then((r) => r.json())
      .then((data) => {
        setLogs(data.logs ?? []);
        setIntegrity(data.integrity ?? null);
      });
  }, []);

  return (
    <div style={{ padding: 24 }}>
      <h1 style={{ fontFamily: "var(--ff-display)", fontSize: 24 }}>Auditoría</h1>
      <p className="muted" style={{ fontSize: 13, marginBottom: 16 }}>
        Acciones importantes realizadas en tu organización
      </p>
      {integrity !== undefined && (
        <Card style={{ marginBottom: 16, padding: 16 }}>
          <IntegrityStatus status={integrity} />
        </Card>
      )}
      <Card>
        {logs === null ? (
          <p className="muted" style={{ padding: 24, textAlign: "center" }}>Cargando…</p>
        ) : (
          <AuditTable logs={logs} />
        )}
      </Card>
    </div>
  );
}
