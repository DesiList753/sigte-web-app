// Benchmark real de la captura LPR (Fase 9 / RQ-01). Ejecuta contra un preview
// o el laboratorio, NUNCA contra producción:
//
//   k6 run -e BASE_URL=https://<preview>.vercel.app -e LPR_KEY=sigte_lpr_... \
//          -e PLATES=BBCL12,CDFG34 qa-tests/k6/lpr.js
//
// LPR_KEY es la clave de una cámara de prueba (Configuración → Portería LPR).
// PLATES son patentes sintéticas del seed. La cuota LPR es de 120/min por
// dispositivo: para 50 req/s se necesitan varias cámaras (LPR_KEYS separadas
// por coma), cada una bajo su cuota.
import http from "k6/http";
import { check } from "k6";
import { Trend } from "k6/metrics";

const BASE_URL = __ENV.BASE_URL || "http://localhost:3000";
const KEYS = (__ENV.LPR_KEYS || __ENV.LPR_KEY || "").split(",").filter(Boolean);
const PLATES = (__ENV.PLATES || "BBCL12").split(",");
const serverTime = new Trend("server_timing_app", true);

export const options = {
  scenarios: {
    capturas: { executor: "constant-arrival-rate", rate: Number(__ENV.RATE || 50), timeUnit: "1s", duration: __ENV.DURATION || "2m", preAllocatedVUs: 60 },
  },
  thresholds: {
    http_req_failed: ["rate<0.01"],
    server_timing_app: ["p(95)<200"],
  },
};

export function setup() {
  if (KEYS.length === 0) throw new Error("Define LPR_KEY o LPR_KEYS");
}

export default function lprCapture() {
  const key = KEYS[__ITER % KEYS.length];
  const res = http.post(
    `${BASE_URL}/api/access/lpr`,
    JSON.stringify({
      captureId: `k6-${__VU}-${__ITER}-${Date.now()}`,
      plate: PLATES[__ITER % PLATES.length],
      // Alterna ingreso y salida para no llenar los bloques.
      direction: __ITER % 2 === 0 ? "IN" : "OUT",
      confidence: 0.95,
      capturedAt: new Date().toISOString(),
    }),
    { headers: { "Content-Type": "application/json", "X-LPR-API-Key": key } }
  );
  check(res, { "veredicto": (r) => r.status === 200 || r.status === 201 });
  const m = /app;dur=([\d.]+)/.exec(res.headers["Server-Timing"] || "");
  if (m) serverTime.add(Number(m[1]));
}
