// Latencia del registro en caseta (RQ-01): POST /api/access por patente, medida
// en servidor con la cabecera Server-Timing. Laboratorio o preview con claves
// de prueba de Turnstile, NUNCA producción.
//
//   k6 run -e BASE_URL=http://localhost:3000 -e GUARD_EMAIL=guardia@usm.cl \
//          -e GUARD_PASSWORD=guard123 -e PLATES=BBCL12,CDFG34 -e SESSIONS=20 qa-tests/k6/access.js
//
// Escenario nominal ajustado: 20 sesiones simultáneas (~20 req/s = 1 200 veh/min,
// más de 10× la carga punta real de las 3 porterías de la sede). Se mantiene
// parametrizable (-e SESSIONS=50 -e DURATION=2m) para perfil de estrés del
// candado global de la cadena (pg_advisory_xact_lock). La cuota ACCESS es de
// 60/min por sesión (~1 req/s por VU). El consumo atómico de QR de un solo uso
// y su microbenchmark se validan aparte (RQ-05, pnpm test:integration).
import http from "k6/http";
import { check, sleep } from "k6";
import { Trend } from "k6/metrics";

const BASE_URL = __ENV.BASE_URL || "http://localhost:3000";
const PLATES = (__ENV.PLATES || "BBCL12").split(",").map((p) => p.trim()).filter(Boolean);
// Token de prueba de Turnstile: lo acepta la clave secreta de prueba de Cloudflare.
const TURNSTILE_TEST_TOKEN = "XXXX.DUMMY.TOKEN.XXXX";
const serverTime = new Trend("server_timing_app", true);

export const options = {
  scenarios: {
    caseta: { executor: "constant-vus", vus: Number(__ENV.SESSIONS || 20), duration: __ENV.DURATION || "1m" },
  },
  thresholds: {
    http_req_failed: ["rate<0.01"],
    server_timing_app: ["p(95)<200"],
  },
};

let sessionCookie = "";

function login() {
  // Obtiene la cookie firmada de sesión anónima antes del login para evitar desafíos innecesarios en laboratorio.
  const page = http.get(`${BASE_URL}/login`);
  const anonEntry = Object.entries(page.cookies).find(([k]) => k.endsWith("sigte_anon"));
  const anonHeader = anonEntry && anonEntry[1]?.[0] ? `${anonEntry[0]}=${anonEntry[1][0].value}` : "";
  const res = http.post(
    `${BASE_URL}/api/auth/login`,
    JSON.stringify({ email: __ENV.GUARD_EMAIL, password: __ENV.GUARD_PASSWORD, turnstileToken: TURNSTILE_TEST_TOKEN }),
    { headers: { "Content-Type": "application/json", ...(anonHeader ? { Cookie: anonHeader } : {}) } }
  );
  check(res, { "login": (r) => r.status === 200 });
  // En k6 el cookie jar por defecto se reinicia entre iteraciones: persistimos la cookie de sesión por VU.
  const sessEntry = Object.entries(res.cookies).find(([k]) => k.endsWith("sigte_session"));
  if (sessEntry && sessEntry[1]?.[0]) {
    sessionCookie = `${sessEntry[0]}=${sessEntry[1][0].value}`;
  }
}

export default function guardAccess() {
  if (!sessionCookie) login();
  const plate = PLATES[(__VU + __ITER) % PLATES.length];
  const direction = __ITER % 2 === 0 ? "IN" : "OUT";
  const res = http.post(`${BASE_URL}/api/access`, JSON.stringify({ method: "PLATE", plate, direction }), {
    headers: { "Content-Type": "application/json", Cookie: sessionCookie },
  });
  check(res, { "registro": (r) => r.status === 201 || r.status === 409 });
  const m = /app;dur=([\d.]+)/.exec(res.headers["Server-Timing"] || "");
  if (m) serverTime.add(Number(m[1]));
  sleep(1);
}
