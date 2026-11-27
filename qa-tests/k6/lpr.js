// Benchmark real de la captura LPR (Fase 9 / RQ-01). Ejecuta contra un preview
// o el laboratorio, NUNCA contra producción:
//
//   k6 run -e BASE_URL=http://localhost:3000 -e LPR_KEYS=sigte_lpr_1,sigte_lpr_2,... \
//          -e PLATES=BBCL12,CDFG34 -e RATE=20 qa-tests/k6/lpr.js
//
// LPR_KEYS son claves de cámaras de prueba (Configuración → Portería LPR).
// PLATES son patentes sintéticas del seed. La cuota LPR es de 120/min (2 req/s)
// por dispositivo: se exige al menos ceil(RATE / 2) dispositivos distintos para
// medir el rendimiento del backend sin activar respuestas 429 del limitador.
import http from "k6/http";
import { check } from "k6";
import { Trend } from "k6/metrics";

const BASE_URL = __ENV.BASE_URL || "http://localhost:3000";
const KEYS = (__ENV.LPR_KEYS || __ENV.LPR_KEY || "").split(",").map((k) => k.trim()).filter(Boolean);
const PLATES = (__ENV.PLATES || "BBCL12").split(",").map((p) => p.trim()).filter(Boolean);
const RATE = Number(__ENV.RATE || 20);
const serverTime = new Trend("server_timing_app", true);

export const options = {
  scenarios: {
    capturas: {
      executor: "constant-arrival-rate",
      rate: RATE,
      timeUnit: "1s",
      duration: __ENV.DURATION || "1m",
      preAllocatedVUs: Math.max(30, RATE + 10),
    },
  },
  thresholds: {
    http_req_failed: ["rate<0.01"],
    server_timing_app: ["p(95)<200"],
  },
};

export function setup() {
  if (KEYS.length === 0) throw new Error("Define LPR_KEY o LPR_KEYS");
  const minKeys = Math.ceil(RATE / 2);
  if (KEYS.length < minKeys) {
    throw new Error(
      `Cuota LPR es 120 req/min (2 req/s) por cámara: para RATE=${RATE} req/s necesitas al menos ${minKeys} claves en LPR_KEYS (tienes ${KEYS.length}).`
    );
  }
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
