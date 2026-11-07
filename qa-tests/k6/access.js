// Latencia del registro en caseta (RQ-01): consulta + POST /api/access por
// patente, medida en servidor con la cabecera Server-Timing. Laboratorio o
// preview con claves de prueba de Turnstile, NUNCA producción.
//
//   k6 run -e BASE_URL=http://localhost:3000 -e GUARD_EMAIL=guardia@... \
//          -e GUARD_PASSWORD=... -e PLATES=BBCL12,CDFG34 -e SESSIONS=50 qa-tests/k6/access.js
//
// La cuota ACCESS es de 60/min por sesión: cada VU inicia su propia sesión y
// hace ~1 req/s, así 50 VUs dan ~50 req/s sin tocar el limitador. El consumo
// de QR de un solo uso se valida aparte (RQ-05, pnpm test:integration).
import http from "k6/http";
import { check, sleep } from "k6";
import { Trend } from "k6/metrics";

const BASE_URL = __ENV.BASE_URL || "http://localhost:3000";
const PLATES = (__ENV.PLATES || "BBCL12").split(",");
// Token de prueba de Turnstile: lo acepta la clave secreta de prueba de Cloudflare.
const TURNSTILE_TEST_TOKEN = "XXXX.DUMMY.TOKEN.XXXX";
const serverTime = new Trend("server_timing_app", true);

export const options = {
  scenarios: {
    caseta: { executor: "constant-vus", vus: Number(__ENV.SESSIONS || 50), duration: __ENV.DURATION || "2m" },
  },
  thresholds: {
    http_req_failed: ["rate<0.01"],
    server_timing_app: ["p(95)<200"],
  },
};

let loggedIn = false;

function login() {
  const res = http.post(
    `${BASE_URL}/api/auth/login`,
    JSON.stringify({ email: __ENV.GUARD_EMAIL, password: __ENV.GUARD_PASSWORD, turnstileToken: TURNSTILE_TEST_TOKEN }),
    { headers: { "Content-Type": "application/json" } }
  );
  check(res, { "login": (r) => r.status === 200 });
  loggedIn = res.status === 200;
}

export default function guardAccess() {
  if (!loggedIn) login();
  const plate = PLATES[(__VU + __ITER) % PLATES.length];
  const direction = __ITER % 2 === 0 ? "IN" : "OUT";
  const res = http.post(`${BASE_URL}/api/access`, JSON.stringify({ method: "PLATE", plate, direction }), {
    headers: { "Content-Type": "application/json" },
  });
  check(res, { "registro": (r) => r.status === 201 || r.status === 409 });
  const m = /app;dur=([\d.]+)/.exec(res.headers["Server-Timing"] || "");
  if (m) serverTime.add(Number(m[1]));
  sleep(1);
}
