# Guía Detallada para Resumir `ciberseguridad_v5.pdf`

**Documento auditado:** `docs/ciberseguridad_v5.pdf` (93 páginas totales; 91 páginas de cuerpo en Capítulos 1–6; ~35 919 palabras)  
**Pauta de referencia:** `docs/estructura_ciberseguridad.pdf` (Departamento de Electrotecnia e Informática, Ingeniería en Informática — USM)  
**Objetivo:** Reducir el cuerpo del informe desde **91 páginas (~35 900 palabras)** hasta un rango académico sólido de **~36–44 páginas (~15 000–17 500 palabras)** —alineado con la extensión recomendada por la pauta USM— **eliminando únicamente redundancias, contexto ajeno a la ciberseguridad y micro-detalles de código que corresponden a los Anexos o al repositorio**, sin perder ningún requerimiento (`RT-01..09`, `RQ-01..10`), amenaza, métrica empírica ni estándar evaluado.

---

## 1. Diagnóstico Cuantitativo: `ciberseguridad_v5.pdf` vs. Pauta USM

La pauta institucional (`estructura_ciberseguridad.pdf`) sugiere un cuerpo total de **27 a 37 páginas** (Capítulos 1 a 6). Actualmente `ciberseguridad_v5.pdf` alcanza **91 páginas** (~2,5× a 3,4× lo recomendado), y el **Resumen excede el límite estricto de 200 palabras**.

| Sección / Capítulo | Pauta USM (recomendado) | Real en `v5` | Palabras aprox. (`v5`) | Exceso actual | Meta tras resumir | Reducción estimada |
|---|---:|---:|---:|---:|---:|---:|
| **Resumen** | **Máx. 200 pal.** (estricto) | **212 palabras** (p. 1) | 212 | **+12 palabras** | **180–195 pal.** | −15 a −30 pal. |
| **Cap. 1. Introducción** | 3–4 págs | **15 págs** (pp. 2–16) | 5 719 | +11 págs (3,8×) | **4–5 págs** (~1 700 pal.) | **−10 págs** |
| **Cap. 2. Marco teórico** | 3–5 págs | **11 págs** (pp. 17–27) | 5 136 | +6 págs (2,2×) | **4–5 págs** (~2 000 pal.) | **−6 págs** |
| **Cap. 3. Requerimientos y alcance** | 2–3 págs | **23,5 págs** (pp. 27–50) | 7 476 | **+20 págs (7,8×)** | **8–10 págs** (~3 100 pal.) | **−14 págs** |
| **Cap. 4. Diseño e implementación** | 12–15 págs *(núcleo)* | **24,5 págs** (pp. 50–74) | 10 080 | +10 págs (1,7×) | **12–15 págs** (~5 200 pal.) | **−10 a −12 págs** |
| **Cap. 5. Resultados** | 5–7 págs | **14 págs** (pp. 74–88) | 5 102 | +7 págs (2,0×) | **6–8 págs** (~2 700 pal.) | **−6 a −7 págs** |
| **Cap. 6. Conclusiones** | 2–3 págs | **4,5 págs** (pp. 88–92) | 2 406 | +2 págs (1,7×) | **2–3 págs** (~1 000 pal.) | **−2 págs** |
| **TOTAL cuerpo (Cap. 1–6)** | **27–37 págs** | **91 págs** (pp. 2–92) | **~35 919** | **+54 a +64 págs** | **36–46 págs** (~15 700 pal.) | **−48 a −51 págs (~55 %)** |

> **Nota sobre la meta realista (36–46 págs):** Dado que este trabajo cubre 9 requerimientos técnicos, 10 métricas de calidad, 11 activos críticos y resultados empíricos en laboratorio + despliegue real, un rango de **38–44 páginas de cuerpo** (más portada, referencias IEEE y Anexos) mantiene rigor de tesina de especialidad sin resultar artificialmente comprimido, pero elimina por completo la sensación de "copia y pega" repetitivo que hoy penaliza la lectura.

---

## 2. Las 4 Causas Raíz del Exceso de Extensión (Evidencia Medida)

1. **Explicar toda la implementación en todos los capítulos (repetición de 5× a 7×):**  
   El conteo automático sobre `v5` confirma cuántas veces se re-explican los mismos mecanismos técnicos con detalles de bajo nivel a lo largo de los 6 capítulos:
   - *Cloudflare Turnstile / limitador 4 capas sin IP tras NAT:* **38 menciones** (Cap. 1, 2, 3, 4 [25 veces], 5 y 6).
   - *Cifrado AES-256-GCM + índice ciego HMAC (`BLIND_INDEX_KEY`):* **33 menciones** repartidas en los 6 capítulos (18 solo en Cap. 4).
   - *`UsedNonce` / anti-replay QR:* **26 menciones** (16 solo en Cap. 4).
   - *`sigte_app` / `AUDIT_HMAC_KEY` / cadena `append-only`:* **40 menciones** combinadas en Cap. 2, 3, 4, 5 y 6.
   - *Política de retención `3 años / 1 año / al vencer`:* **12 explicaciones detalladas** (Cap. 1, 3, 4 [4 veces], 5 y 6).
   - *`Semgrep` / `gitleaks` / `pnpm audit`:* **50 menciones** en los 6 capítulos.
2. **Sobrecarga de contexto de negocio (no ciberseguridad) en Capítulo 1:**  
   La pauta USM indica explícitamente en §1.1: *"La redacción debe conducir hacia un problema técnico de seguridad, **no solo a una descripción general del sistema**"*. En `v5`, las páginas 2–8 (**6,5 páginas**) describen S.I.G.T.E. como si esta tesina fuera el desarrollo del software de estacionamientos (incluye objetivos propios del proyecto S.I.G.T.E., RF/RNF de negocio, Tabla 1 de congestión vial y Tabla 2 de experiencia de usuario).
3. **Exceso de micro-detalles de código irrelevantes en el cuerpo del informe:**  
   Se detectaron **137 rutas de archivo (`src/...`)** (125 solo en Cap. 4), **45 menciones a envoltorios internos** (`withTenant`, `withPlatform`, `withAccount`, `withLprDevice`), **36 menciones a nombres de archivos `.test.ts`**, constantes mágicas (`pg_advisory_xact_lock(727274)`, `CLOCK_MARGIN_MS`, `LPR_OFFLINE_AFTER_MS`), nombres de funciones auxiliares (`canonicalStringify()`, `archivedName()`, `plateWhere`, `rutIndexFor`, `sealPayload()`, `resolveActor()`) y listas repetidas de versiones exactas de paquetes. La pauta USM indica (pp. 7–8 y 10) que el detalle de código debe residir en **Anexos o repositorio**.
4. **Duplicaciones espejo dentro del mismo capítulo:**  
   - **Cap. 1:** §1.1.4 (4 ejes) repite exactamente **Tabla 3**; §1.2.1–1.2.5 repite §1.2.6 ("Incluido"), §1.3.2, §1.4 y §1.5.
   - **Cap. 2:** **§2.2.2–2.2.5** y **§2.3.1–2.3.6** explican exactamente los mismos 6 bloques técnicos uno tras otro; **§2.4.2** (6 viñetas) repite **Tabla 4**.
   - **Cap. 3:** **Tabla 8** y **Tabla 9** duplican los 11 activos; **Tabla 5**, **Tabla 6**, **Tabla 9** y **Tabla 10** repiten la misma especificación técnica 4 veces en 21 páginas.
   - **Cap. 4:** El mismo control aparece explicado en **§4.1.1**, **Tabla 11**, **§4.1.3**, **Tabla 12**, **Tabla 13**, **§4.2.4**, **§4.2.5**, **§4.3** y **§4.4** (hasta 7 veces dentro del mismo capítulo).
   - **Cap. 5 y 6:** **§5.1.1** copia textualmente los 4 criterios de §3.4.1; **§5.1.2** narra las pruebas que inmediatamente tabulan las Tablas 14–16; **§6.1** vuelve a enumerar casi todos los números del Cap. 5 y **§6.3** repite casi textualmente las limitaciones de **§5.4**.

---

## 3. Regla de Oro Editorial: "Mapa de Fuente Única de Verdad"

Antes de recortar, adopta esta regla para que **nada importante se pierda** pero **nada se explique dos veces**:

| Tema / Mecanismo | Dónde se explica EN DETALLE (Único hogar) | Qué poner en los demás capítulos (máx. 1 frase o referencia) |
|---|---|---|
| **Sistema base S.I.G.T.E. (LPR, QR, aforo, infracciones)** | **§1.1** (resumido en 1–1,5 págs) | No volver a describir el negocio ni la congestión vial. |
| **Estándares y Ley N.° 21.719 (concepto normativo)** | **§2.2** (una sola vez, conceptual) | Solo citar el estándar o artículo aplicable (`Ley N.° 21.719`, `OWASP API1/API5`). |
| **Patrones conceptuales (JWT/nonce, RBAC, AES-GCM+Blind Index, Hash Chaining, Rate Limit sin IP, DevSecOps)** | **§2.3** (cómo funciona el patrón en teoría, **sin** rutas `src/`, constantes ni parámetros numéricos propios del código) | Eliminar su explicación duplicada de §1.2 y §2.2.2–§2.2.5. |
| **Amenazas STRIDE y escala `P × I`** | **§2.4** (Tabla 4 + mini-tabla de escala) | En Cap. 3 y 5 solo referenciar la categoría STRIDE y el nivel (`Crítico`, `Alto`, etc.). |
| **Lista de requerimientos (`RT-01..09`, `RQ-01..10`) y criterios** | **§3.2 y §3.3** (Tablas 5 y 6 telegráficas) | En Tabla 9, Cap. 4 y Cap. 5 citar solo por ID (`RT-01`, `RQ-05`) sin reescribir la definición. |
| **Parámetros exactos y arquitectura implementada** (plazos `3a/1a/1d`, 4 capas Turnstile, `7` campos de caseta, `6` claves, `sigte_app`, `triggers`, `ci.yml`, `LPR 3,5 s + 1 s`) | **§4.1–§4.3** (cada parámetro se declara **una única vez** en su bloque correspondiente) | En Cap. 1, 2, 3, 4.4, 5 y 6 solo mencionar el concepto o remitir a `Sección 4.X`. |
| **Código, rutas exactas de 18 endpoints, catálogo de 15 eventos, scripts de prueba y salidas brutas** | **Capítulo 8 (Anexos A–K)** y repositorio Git | En el cuerpo del documento solo citar el **módulo principal** y `véase Anexo X`. |
| **Cifras empíricas de pruebas (`k6`, `Playwright`, `ZAP`, `SSL Labs`, `Vitest`, riesgo residual)** | **§5.2** (Tablas 14, 15, 16 y 17) | En §5.1 no adelantar números; en Cap. 6 solo interpretar las cifras decisivas sin repetir las tablas. |
| **Limitaciones y riesgos residuales** | **§5.4** (lista concisa de 6–7 puntos) | En §2.2/§3.6/§4.2.4 solo 1 frase breve si aclara diseño; en §6.3 un único párrafo de síntesis remitiendo a §5.4. |

---

## 4. Guía Detallada de Puntos a Resumir (Capítulo por Capítulo)

Cada punto (`RES-00` a `RES-27`) indica **ubicación exacta**, **qué sobra**, **qué conservar obligatoriamente** y **cómo reescribirlo o estructurarlo**.

---

### Preliminares (página 1)

#### `[RES-00]` Resumen (p. 1) — Excede el límite obligatorio de 200 palabras
- **Extensión actual:** **212 palabras** (la pauta USM exige *"Máximo 200 palabras"*).
- **Qué sobra:** Redundancia en *"Este trabajo que contempla diagnóstico... diseña, formaliza y evalúa..."* y el cierre extenso *"documentando aquellos que no son tratados en este trabajo, pero podrían ser abarcados en un trabajo futuro."*
- **Qué conservar:** Los 4 elementos obligatorios de la pauta: (1) contexto/problema, (2) tipo de trabajo y marco propuesto, (3) implementación y validación en laboratorio/despliegue con datos sintéticos, (4) resultados cuantitativos y reducción del riesgo.
- **Propuesta lista para pegar (184 palabras — cumple ≤ 200):**
  > La plataforma S.I.G.T.E. automatiza el control de acceso vehicular en la UTFSM mediante LPR, códigos QR y credencial institucional; sin embargo, su versión base centraliza patentes, RUT y accesos sin salvaguardas formales, exponiéndose a ataques *replay*, sobreexposición de datos personales en caseta, alteración de bitácoras, fallas de autorización e incumplimiento de la Ley N.° 21.719. Este trabajo —de diagnóstico, arquitectura segura, *hardening* e implementación de controles— diseña, implementa y valida un marco de ciberseguridad y privacidad por diseño alineado con ISO/IEC 27001/27701, NIST CSF 2.0 y OWASP API Top 10. A partir de un modelado STRIDE y PIA, se implementaron en Next.js 16 y PostgreSQL 16 códigos QR de un solo uso (JWT HS256), RBAC multi-organización, minimización en caseta, cifrado AES-256-GCM con índice ciego HMAC-SHA256, bitácoras encadenadas *append-only*, limitación de tasa sin IP, depuración automática y compuertas CI/CD. La validación en laboratorio controlado y despliegue de pruebas con datos sintéticos (pruebas automatizadas, k6, OWASP ZAP, SSL Labs y Playwright) confirmó 100 % de bloqueo ante *replay* y accesos indebidos, 0 % de exposición de PII en caseta, detección determinista de alteraciones, ciclo en barrera de 358 ms y eliminación de riesgos residuales críticos y altos.

---

### Capítulo 1 — Introducción (pp. 2–16: `15 págs / 5 719 pal.` → meta `4–5 págs / ~1 700 pal.`)

#### `[RES-01]` §1.1.1 y §1.1.2 — Exceso de descripción del software base S.I.G.T.E. (pp. 2–5, `1 198 pal.`)
- **Qué sobra (no es el foco de la tesina de ciberseguridad):**
  - El apartado **"Objetivo general del proyecto"** y los **5 "Objetivos específicos del proyecto"** (p. 3): además de alargar innecesariamente §1.1, **confunden al lector/evaluador** porque el trabajo tiene sus *propios* objetivos de ciberseguridad en §1.3.
  - **Tabla 1** (*Matriz de problemas y soluciones propuestas por S.I.G.T.E.*, pp. 3–4): repite textualmente las 4 viñetas de §1.1.1 (congestión, tránsito ciego, bitácoras en papel, carga del guardia).
  - La lista detallada de **RF-01 a RF-05** y **RNF-01 a RNF-05** (pp. 4–5) y la **Tabla 2** (*Matriz de alineación: Interesados y Requerimientos*, p. 5): son artefactos de ingeniería de software del proyecto base, no de la tesina de ciberseguridad.
- **Qué conservar obligatoriamente:**
  - El contexto institucional: sede Viña del Mar de la UTFSM, 3 accesos vehiculares, reemplazo de control manual (20–90 s por vehículo) por la plataforma S.I.G.T.E. (LPR, QR, credencial, monitoreo de aforo e infracciones).
  - La restricción operativa clave **`RNF-01` (veredicto en portería ≤ 2 segundos)**, ya que condiciona todas las decisiones criptográficas y de rendimiento posteriores.
  - Los 4 actores/roles del ecosistema (`USER`, `GUARD`, `ADMIN`, `SUPER_ADMIN`).
- **Acción:** **Fusionar §1.1.1 y §1.1.2** en una única subsección `1.1.1 Contexto operacional y plataforma S.I.G.T.E.` de **2 a 3 párrafos (~220 palabras)**. Eliminar Tablas 1 y 2, los objetivos del software base y el listado RF/RNF (o, si el profesor guía pidiera conservar algún contexto funcional, mover Tablas 1 y 2 a un Anexo contextual, aunque no es necesario).
- **Ahorro estimado:** **~3,5 páginas (~950 palabras)**.

#### `[RES-02]` §1.1.3 — Arquitectura base y detalle técnico prematuro (pp. 5–8, `689 pal.`)
- **Qué sobra:**
  - Las 3 viñetas de **"Innovación propuesta por el proyecto"** (p. 6): vuelven a describir LPR, aforo por estacionamiento e infracciones (ya dichos en §1.1.1–1.1.2).
  - Micro-detalles de la solución **ya endurecida** mezclados como si fueran la arquitectura base: `src/proxy.ts`, `next build --webpack`, `postgres:16-alpine`, prefijo `__Host-`, vigencias `12 h / 7 d`, lista de los 5 checks obligatorios de GitHub Actions (`Semgrep`, `pnpm audit`, `gitleaks`) y políticas de membresía. Todo eso corresponde al **Capítulo 4**, no a §1.1.3!
- **Qué conservar obligatoriamente:**
  - 1 párrafo con las 4 capas del sistema (nodos LPR, PWA/Next.js full-stack en Vercel, PostgreSQL en Neon con Prisma ORM, arquitectura multi-organización).
  - **Figura 1** (actualizada según `hallazgos_v4.md` `CRÍT-01`, mostrando el despliegue real de S.I.G.T.E.).
- **Acción:** Reducir §1.1.3 a **1 párrafo + lista corta de 4 componentes (~180 palabras) + Figura 1**.
- **Ahorro estimado:** **~1,5 páginas (~500 palabras)**.

#### `[RES-03]` §1.1.4 — Definición del problema duplicada entre viñetas y Tabla 3 (pp. 8–10, `641 pal.`)
- **Qué sobra:** Las **4 viñetas narrativas largas** (pp. 8–9) y la **Tabla 3** (*Matriz de brechas de seguridad y vectores de riesgo*, pp. 9–10) dicen exactamente lo mismo (QR reutilizable 5 min, exposición de nombre/correo/credencial/rol/infracciones en caseta, bitácoras mutables con borrado en cascada, falta de cifrado/rate limiting/retención).
- **Qué conservar obligatoriamente:** Las 6 brechas concretas de la versión preliminar y sus vectores de amenaza (base directa del problema técnico exigido por la pauta §1.1).
- **Acción:** Dejar **1 párrafo introductorio (5–6 líneas) + Tabla 3 compacta** (eliminando las 4 viñetas narrativas previas que repiten fila por fila la Tabla 3).
- **Ahorro estimado:** **~1 página (~350 palabras)**.

#### `[RES-04]` §1.2 — Propuesta de solución y alcance con 6 subsecciones repetitivas (pp. 10–14, `1 670 pal.`)
- **Qué sobra:**
  - **`§1.2.1` a `§1.2.5`** (pp. 10–12, `935 pal.`) explican la propuesta con **detalle excesivo de implementación** que pertenece al Cap. 4: nombres de envoltorios (`withTenant`, `withPlatform`, `withAccount`), plazos exactos de retención (`3 años`, `1 año`, `nonces`, `contadores`, `tokens de restablecimiento`), `CSP_ENFORCE=true`, y la enumeración completa de los 7 campos de caseta.
  - **`§1.2.6` ("Incluido en el alcance", pp. 12–13)** repite **los mismos 7 bloques de controles** que se acaban de explicar en `§1.2.1–§1.2.5` una página antes!
  - En **"Excluido del alcance"** (pp. 13–14), cada viñeta es un párrafo de 4–5 líneas que se vuelve a repetir en §5.4 y §6.3.
- **Qué conservar obligatoriamente:**
  - La articulación de la propuesta (Security by Design + Privacy by Design, marcos de referencia y 5 ejes de solución).
  - La separación explícita entre lo que **se incluye** y lo que **queda fuera del alcance** (requisito explícito de la pauta §1.2: sin entorno productivo real, sin pentesting ofensivo externo, sin auditoría de hardware LPR, sin SOC 24/7 ni SIEM, sin certificación legal formal, sin SSO Microsoft y respaldos delegados a Neon).
- **Acción:**
  1. **Eliminar las 6 subsecciones `1.2.1` a `1.2.6` como títulos separados.**
  2. Dejar `1.2 Propuesta de solución y alcance` con:
     - **1 párrafo introductorio + 5 viñetas breves (1–2 líneas cada una)** resumiendo los cinco núcleos técnicos (sin nombres de funciones ni listas de plazos).
     - **1 tabla compacta de 2 columnas (`Incluido en el alcance` | `Excluido del alcance`)** con frases breves de 1 línea por ítem (evitando repetir los párrafos anteriores).
- **Ahorro estimado:** **~2,8 páginas (~1 150 palabras)**.

#### `[RES-05]` §1.3 Objetivos, §1.4 Justificación, §1.5 Metodología y §1.6 Organización (pp. 14–16, `1 268 pal.`)
- **Qué sobra:**
  - **§1.3.2 (p. 14, `266 pal.`):** cada uno de los 5 objetivos específicos repite la lista completa de tecnologías (`LPR, códigos QR y credencial institucional`, `JWT autenticados con HMAC-SHA256`, `conductores, guardias, administradores`, `AES-256-GCM, con claves fuera de la base`).
  - **§1.4 (pp. 14–15, `282 pal.`):** las 4 viñetas (Legal, Técnico, Ético, Operativo) vuelven a repetir la fecha `1 de diciembre de 2026`, `HMAC/JWT`, `SAST/SCA`, los campos del guardia y la latencia en milisegundos. Además, la pauta USM sugiere justificar con impacto en Confidencialidad, Integridad, Disponibilidad, Trazabilidad y Mantenibilidad (p. 3).
  - **§1.5 (pp. 15–16, `313 pal.`):** usa 4 subsecciones numeradas (`1.5.1` a `1.5.4`) de apenas 4 líneas cada una que repiten por cuarta vez en el Cap. 1 el listado de controles y herramientas (`Semgrep`, `pnpm audit`, `gitleaks`, `ZAP`, `k6`, `Server-Timing`).
  - **§1.6 (pp. 16–17, `323 pal.`):** cada viñeta de guía de lectura tiene 4–5 líneas (demasiado larga para un índice narrativo).
- **Qué conservar obligatoriamente:** El objetivo general, los 5 objetivos específicos en infinitivo y verificables, la justificación en sus dimensiones clave, las 4 fases de la metodología aplicada al proyecto y la guía de lectura de los capítulos.
- **Acción:**
  - Acortar cada objetivo específico de §1.3.2 a **2 líneas nítidas** (~140 pal. en total).
  - Compactar §1.4 a **~160 palabras** enfocadas en el impacto concreto (riesgo legal, técnico, ético y operativo) sin repetir listas de algoritmos.
  - Reemplazar `1.5.1`–`1.5.4` por **1 párrafo introductorio + 4 viñetas de 2 líneas** (~150 pal.).
  - Reducir §1.6 a **6 viñetas de 1 sola línea** (~120 pal.).
- **Ahorro estimado:** **~1,5 páginas (~650 palabras)**.

---

### Capítulo 2 — Marco teórico (pp. 17–27: `11 págs / 5 136 pal.` → meta `4–5 págs / ~2 000 pal.`)

> La pauta USM advierte en Cap. 2 (p. 3): *"Extensión recomendada: 3–5 páginas. Incluir solo conceptos que se usan directamente en el diseño, implementación o validación."*

#### `[RES-06]` §2.1 Rol de la ciberseguridad en el sistema (p. 17, `334 pal.`)
- **Qué sobra:** Adelanta detalles técnicos que se explican inmediatamente en §2.3 y Cap. 4 (TLS, cifrado de columna con índice ciego, cotejo visual de marca/modelo/color, referencia adelantada al Cap. 5 sobre clonación física de patentes).
- **Qué conservar obligatoriamente:** El vínculo entre la digitalización de S.I.G.T.E. y los 4 pilares de seguridad (confidencialidad de identidad/movilidad, integridad/no repudio probatorio, autenticidad en puntos de control y disponibilidad dentro de `RNF-01`).
- **Acción:** Reducir de 334 a **~150 palabras** (1 párrafo breve + 4 viñetas conceptuales de 2 líneas).
- **Ahorro estimado:** **~0,5 páginas (~180 palabras)**.

#### `[RES-07]` Fusión mayor de §2.2.2–§2.2.5 y §2.3.1–§2.3.6 (pp. 18–24, `3 065 pal.`) — **Mayor redundancia del Cap. 2**
- **Qué sobra (duplicación 1 a 1 dentro del mismo capítulo):**
  El lector lee exactamente los mismos temas **dos o tres veces en 6 páginas consecutivas**:

  | Concepto | Explicado 1.ª vez | Explicado 2.ª vez (y 3.ª) | Problema adicional |
  |---|---|---|---|
  | **JWT / HMAC / TTL / Nonce anti-replay** | §2.2.3 (pp. 19–20) | §2.2.5 (p. 21) y §2.3.1 (pp. 21–22) | Mezcla teoría con claims reales (`typ`, `org`, `uid`, `UsedNonce`). |
  | **RBAC y roles del sistema** | §2.2.2 (p. 19) | §2.3.2 (p. 22) | Repite los 4 roles + `proxy.ts` (propio de Cap. 4). |
  | **Minimización, Seudonimización, AES-GCM e Índice Ciego** | §2.2.2 (pp. 18–19) y §2.2.3 (pp. 19–20) | §2.3.3 (p. 22) | Repite los 7 campos del guardia, UUID v4, AAD y el espacio `~10 millones`. |
  | **Bitácoras *Tamper-Proof* (`K_audit`, `append-only`)** | §2.2.3 (p. 20) | §2.3.4 (pp. 22–23) | Ya incluye reglas de triggers de 4 tablas y truncamiento de cola (propio de Cap. 4/5). |
  | **SAST / SCA (`Semgrep`, `gitleaks`, `pnpm audit`)** | §2.2.3 (p. 20) | §2.3.6 (pp. 23–24) | Repite comandos y herramientas concretas de CI. |
  | **Gestión de sesiones, LPR, Turnstile y 6 claves** | §2.2.3 y §2.2.5 (pp. 19–21) | §2.3.5 (p. 23) | Incluye `JWT_SECRET..ANON_COOKIE_KEY`, `assertKeys`, `bcrypt coste 10`, `heartbeat 2 s / 3,5 s`, `__Host-`, `12 h / 7 d`, `30 fallos en 60 s / 10 min`: **todo eso es diseño e implementación del Cap. 4**, no Marco Teórico! |

- **Qué conservar obligatoriamente:**
  - En **§2.2 (*Marcos, estándares y normativa aplicable*):** ISO/IEC 27001 y 27701, NIST CSF 2.0 (sus 6 funciones aplicadas brevemente), OWASP API Security Top 10 (API1, API2, API3, API4, API5 y API8), paradigmas *Privacy by Design* / *Security by Design* / PIA, y **Ley N.° 21.719** (vigencia 1 de diciembre de 2026, distinción entre dato personal vs. dato sensible, y alcance de derechos de los titulares).
  - En **§2.3 (*Arquitectura, controles y patrones relevantes*):** Explicación **una sola vez y a nivel conceptual** de los 6 mecanismos defensivos: (1) JWT/HMAC + TTL + nonce anti-replay, (2) RBAC con validación en servidor (anti-BOLA/BFLA), (3) Minimización vs. Seudonimización/Enmascaramiento + AES-256-GCM con AAD e índice ciego (mencionando la propiedad clave de dependencia del secreto ante bajo espacio de patentes), (4) Encadenamiento criptográfico con clave externa + *append-only*, (5) TLS 1.2+/1.3 + limitación de tasa sin IP ante NAT compartido + validación de esquemas, y (6) DevSecOps (SAST, SCA y detección de secretos).
- **Acción:**
  1. **Eliminar §2.2.3 y §2.2.5 por completo** (sus conceptos puros se absorben en §2.3 y sus parámetros concretos ya existen en Cap. 4).
  2. **Recortar §2.2.2** dejando solo los paradigmas de gobernanza (`PbD`, `SbD`, `PIA`) y moviendo Minimización/Seudonimización/RBAC a su único lugar en §2.3.
  3. **Limpiar §2.3.1–§2.3.6** de detalles de implementación de código (sacar `proxy.ts`, `UsedNonce`, `heartbeat 2 s / 3,5 s`, `30 fallos en 60 s`, `10 min`, `assertKeys`, nombres de 6 env vars, comandos `pnpm audit`, detalle de triggers sobre 4 tablas), dejando cada patrón en **1 párrafo conceptual de 5–7 líneas (~120–150 palabras por subsección)**.
- **Ahorro estimado:** **~3,8 a 4,2 páginas (~1 850 palabras)**.

#### `[RES-08]` §2.4 Amenazas y modelo de riesgo — Duplicación §2.4.2 vs. Tabla 4 y criterios extensos (pp. 24–27, `1 539 pal.`)
- **Qué sobra:**
  - **§2.4.2 (pp. 24–25, 6 viñetas largas de ~380 palabras)** y **Tabla 4 (pp. 25–26, 12 filas)** describen **las mismas amenazas STRIDE una inmediatamente después de la otra**.
  - **§2.4.3 (pp. 26–27, `439 pal.`)** dedica casi 1,5 páginas a 8 párrafos largos para definir una escala `3 × 5` simple, cerrando con un párrafo que repite qué vectores son Críticos/Altos (algo que ya aparece en Tabla 8/9 en el Cap. 3).
  - **§2.4.1 (p. 24)** lista 5 fronteras de confianza mientras §4.1 (p. 51) lista 4.
- **Qué conservar obligatoriamente:**
  - Las fronteras de confianza alineadas con §4.1 (4 fronteras claras: Borde perimetral/PWA+LPR, Interceptor de navegación, Capa de aplicación/aislamiento multi-tenant y Persistencia PostgreSQL).
  - **Tabla 4** (resumen estructurado de las 6 categorías STRIDE y sus vectores sobre S.I.G.T.E.).
  - La fórmula `Riesgo = Probabilidad × Impacto` y los rangos (`Bajo: 1–3`, `Medio: 4–7`, `Alto: 8–11`, `Crítico: 12–15`).
- **Acción:**
  1. Condensar **§2.4.1** a 4 viñetas de 1–2 líneas (~110 pal.).
  2. En **§2.4.2**, **eliminar las 6 viñetas narrativas** y dejar únicamente **1 párrafo introductorio de 3 líneas + Tabla 4** (compactando filas de la misma categoría STRIDE cuando corresponda, por ejemplo agrupando los 3 vectores de *Spoofing* en 1 fila o dejando viñetas breves dentro de 6 filas — una por letra de STRIDE — para que la tabla entre en **1 sola página**).
  3. En **§2.4.3**, reemplazar los 8 párrafos de Probabilidad e Impacto por una **mini-tabla compacta de 2 columnas** (1 línea por nivel) + la fórmula y rangos en 2 líneas (~150 pal.).
- **Ahorro estimado:** **~2 páginas (~850 palabras)**.

---

### Capítulo 3 — Requerimientos de seguridad y alcance técnico (pp. 27–50: `23,5 págs / 7 476 pal.` → meta `8–10 págs / ~3 100 pal.`)

> Este capítulo es el que más excede la pauta USM (**23,5 páginas vs. 2–3 recomendadas**). La causa no es la cantidad de requerimientos, sino que **cada tabla redacta ensayos completos de diseño** y repite el contenido de las tablas adyacentes.

#### `[RES-09]` §3.1 Activos, procesos o sistemas bajo análisis (pp. 28–29, `699 pal.`)
- **Qué sobra:** 23 viñetas extensas que mezclan la identificación del activo con reglas de implementación (`llevan la patente y el correo enmascarados. Se depuran al año`, `se guardan como hash y se depuran al vencer`, `claves de 256 bits... pueden rotarse o revocarse`, lista de 6 claves remitiendo a §2.2.3, descripción de `sigte_app`, etc.).
- **Qué conservar obligatoriamente:** El inventario completo y delimitado de los 11 activos críticos de información, los procesos operativos clave y los componentes de infraestructura (base directa de la matriz de riesgos).
- **Acción:** Reemplazar las 23 viñetas por **1 tabla compacta de 3 filas/bloques** (*Categoría* | *Elementos incluidos en el alcance* | *Límite / criticidad*) en **~0,7 páginas (~260 palabras)**, sacando las reglas de retención/cifrado que pertenecen a §3.2 y Cap. 4.
- **Ahorro estimado:** **~1,3 páginas (~440 palabras)**.

#### `[RES-10]` §3.2 Requerimientos técnicos — Tabla 5 `RT-01..RT-09` (pp. 29–35, `1 509 pal.`)
- **Qué sobra:**
  - Tabla 5 ocupa **6 páginas** porque cada celda es un mini-capítulo de implementación:
    - `RT-01` (55 líneas): detalla la consulta `GET /api/access/lookup`, los códigos exactos `QR_INVALID`/`QR_EXPIRED`, la alerta al 5.° replay en 5 min y el número `20` de envíos concurrentes (que se repiten igual en `RQ-05`, Tabla 9 y Cap. 4!).
    - `RT-05` (65 líneas): enumera entidad por entidad la tabla completa de plazos (`3 años`, `1 año`, `1 día`, `dryRun`, `DATA_PRUNING`), que luego se repite íntegra en `RQ-10`, Tabla 11, §4.1.3 y §4.4.3!
    - `RT-06` y `RT-07` (~110 líneas entre ambos): explican toda la arquitectura de triggers, privilegios, 4 capas de rate limiting y pruebas paso a paso.
  - Las 3 viñetas genéricas **"Criterios de Especificación Técnica"** al final de p. 35 (`105 pal.`): relleno metodológico innecesario.
- **Qué conservar obligatoriamente:** Los 9 IDs (`RT-01` a `RT-09`), el objetivo de seguridad de cada uno, el control principal, el riesgo STRIDE/OWASP mitigado y el criterio de verificación (1–2 líneas).
- **Ejemplo de compresión segura (antes vs. después):**
  - *`RT-05` actual (~180 palabras):* lista detallada de las 10 entidades, `Vercel Cron`, `CRON_SECRET`, `DATA_PRUNING`, `dryRun`, justificación de `SecurityAuditLog`.
  - *`RT-05` resumido (~45 palabras):*  
    **Control:** Depuración automática diaria (*Vercel Cron*, protegida con `CRON_SECRET`) por plazos de retención: 3 años (accesos, infracciones cerradas, auditoría admin y archivados sin referencias), 1 año (eventos de seguridad y notificaciones) y al vencer (nonces, contadores y tokens), registrando el corte en `SecurityAuditLog` (sin depurar la cadena).  
    **Verificación:** Ejecución sobre registros simulados vencidos y simulación `dryRun` confirmando eliminación selectiva e integridad de cadena.
- **Acción:** Reducir cada fila de Tabla 5 a **≤ 45–60 palabras totales** (máx. 2–3 líneas por celda) y eliminar las 3 viñetas finales de p. 35.
- **Ahorro estimado:** **~3,8 páginas (~900 palabras)**.

#### `[RES-11]` §3.3 Requerimientos de calidad — Tabla 6 `RQ-01..RQ-10` (pp. 35–39, `1 259 pal.`)
- **Qué sobra:**
  - Tiene 5 columnas donde *"Requisito Operacional"* y *"Métrica / Criterio Verificable"* dicen casi lo mismo en prosa larga.
  - Repite definiciones que ya están en Tabla 5 (`RQ-07` enumera uno por uno los 15 eventos y todos sus campos; `RQ-10` repite íntegra la política de 3 años/1 año/al vencer de `RT-05`; `RQ-01` explica la cuota `60/min` de `RT-07`; `RQ-08` repite dos veces la medición de conmutación `≤ 5 s`).
- **Qué conservar obligatoriamente:** Los 10 IDs (`RQ-01` a `RQ-10`), todas las **metas cuantitativas exactas** (`P95 ≤ 200 ms`, `≤ 2 s`, `0 % PII`, `100 % detección`, `100 % bloqueo replay`, `100 % RBAC/multi-tenant`, `≥ 95 % cobertura`, `≤ 5 s conmutación / ≥ 95 % disponibilidad`, `0 CVEs Críticas/Altas y 0 secretos`, `100 % cumplimiento Ley 21.719`) y la herramienta de validación.
- **Acción:** Fusionar *"Requisito Operacional"* + *"Métrica / Criterio Verificable"* en una sola columna **`Criterio / Meta verificable`** (4 columnas en total: `ID | Dimensión | Criterio / Meta verificable | Método de validación`), dejando 2–3 líneas limpias por fila y evitando repetir las listas internas de `RT-05` y `RT-07`.
- **Ahorro estimado:** **~2,7 páginas (~700 palabras)**.

#### `[RES-12]` §3.4 Criterios de evaluación (Tabla 7) y §3.4.1 Criterios de aceptación (pp. 39–41, `624 pal.`)
- **Qué sobra:**
  - En **Tabla 7**, la columna *"Criterio de Evaluación"* repite descripciones de NIST CSF 2.0, Ley N.° 21.719 y `RNF-01` ya dichas en §2.2.1 y Tabla 6.
  - **§3.4.1** (4 viñetas de `255 pal.`) repite porcentajes y reglas de `RQ-01..RQ-09` (y luego se vuelve a copiar casi igual en §5.1.1!).
- **Qué conservar obligatoriamente:** El vínculo explícito entre cada marco citado (STRIDE, OWASP API Top 10, NIST CSF 2.0, ISO 27001/27701, Ley N.° 21.719, `RNF-01`) y su función concreta en la evaluación (exigido por la pauta §3.4, p. 7), más los 4 criterios globales de aceptación en versión sintética.
- **Acción:** Compactar cada fila de Tabla 7 a **1–2 líneas** (~0,7 págs) y reducir §3.4.1 a **4 viñetas de 1–2 líneas** (~110 pal.) que luego **solo se referencian** (no se copian) en §5.1.1.
- **Ahorro estimado:** **~1 página (~300 palabras)**.

#### `[RES-13]` §3.5 Matriz de riesgos y amenazas — Fusión de Tabla 8 y Tabla 9 (pp. 41–46, `1 465 pal.`)
- **Qué sobra:**
  - **Tabla 8** (pp. 41–42) lista los 11 activos con `Probabilidad`, `Impacto` y `Nivel de Riesgo`, e inmediatamente después **Tabla 9** (pp. 42–46) vuelve a listar los mismos 11 activos con `Nivel de Riesgo`!
  - En **Tabla 9**, las columnas *"Control Técnico Propuesto"* y *"Evidencia de Validación"* vuelven a describir con total detalle lo mismo que **Tabla 5 (`RT-01..09`)** y **Tabla 6 (`RQ-01..10`)** (p. ej. las filas de *Identidades*, *API Endpoints* y *Credenciales LPR* ocupan media página cada una!).
- **Qué conservar obligatoriamente:** Los 11 activos, su `P × I` y nivel inicial (base numérica del recálculo de riesgo residual en Tabla 17 Cap. 5!), amenaza STRIDE, vulnerabilidad, control asignado y evidencia esperada.
- **Acción:**
  1. **Eliminar Tabla 8 como tabla aparte** e integrar el puntaje `P × I` directamente en la columna de riesgo de **Tabla 9** (ej. `Crítico (3×5=15)`, `Alto (2×4=8)`).
  2. En **Tabla 9**, referenciar los requerimientos por ID (`RT-01 / RQ-05`) + resumen en **1–2 líneas** por columna (*Control* y *Evidencia*).
- **Ahorro estimado:** **~3,5 páginas (~850 palabras)**.

#### `[RES-14]` §3.6 Tabla comparativa de alternativas técnicas — Tabla 10 (pp. 47–50, `1 288 pal.`)
- **Qué sobra:** 10 filas donde *"Criterios de Decisión y Análisis Técnico"* y *"Elección Justificada"* repiten argumentos extensos ya expuestos en §2.3 y Tabla 5 (p. ej. la falta de memoria compartida en serverless se explica dos veces —en *Limitación de tasa* y en *Nonces*—; el truncamiento de cola se vuelve a explicar en *Integridad de bitácoras*; los 6 endpoints de Turnstile se re-enumeran de nuevo).
- **Qué conservar obligatoriamente:** Las 10 decisiones arquitectónicas (QR, Rate limit, Turnstile, RBAC, Sesión, LPR, Datos en reposo, Bitácoras, CI/CD, Nonces), las alternativas descartadas y la razón técnica diferencial por la que se eligió cada solución (exigido por la pauta §3.6, p. 7).
- **Acción:** Reducir cada celda de análisis y elección a **2–3 líneas telegráficas** centradas exclusivamente en el *trade-off* (descarte de alternativas vs. ventaja elegida), eliminando las explicaciones de parámetros internos.
- **Ahorro estimado:** **~2 páginas (~650 palabras)**.

---

### Capítulo 4 — Diseño e implementación (pp. 50–74: `24,5 págs / 10 080 pal.` → meta `12–15 págs / ~5 200 pal.`)

> La pauta USM asigna **12–15 páginas** al Cap. 4 como núcleo del trabajo. Hoy tiene **24,5 páginas** porque **cada control se explica entre 4 y 7 veces dentro del mismo capítulo** y el texto está saturado de **125 rutas de archivo y nombres internos de funciones**.

#### Mapa de repetición interna detectada dentro del Capítulo 4 (para entender exactamente dónde cortar)

| Mecanismo | Lugares donde se repite DENTRO del Cap. 4 | Dónde dejar la explicación completa |
|---|---|---|
| **Limitación de tasa 4 capas + Turnstile** | §4.1.1 (p. 52), Tabla 11 (p. 56), §4.1.3 (p. 58), Tabla 12 (p. 60), Tabla 13 (p. 64), §4.2.4 (pp. 65–66), §4.3.5 (p. 72) — **7 veces** | **§4.2.4** (lógica) + **Tabla 11** (resumen 2 líneas) + **§4.3.5** (solo integración externa Cloudflare) |
| **Depuración `runRetention` + Vercel Cron** | §4.1.1 (p. 53), Tabla 11 (p. 56), §4.1.3 (p. 60), Tabla 12 (p. 62), Tabla 13 (p. 64), §4.3.5 (p. 72), §4.4.3 (p. 74) — **7 veces** | **§4.1.3** (flujo de integración) + **Tabla 11** (resumen 2 líneas). Eliminar repeticiones en §4.1.1, §4.3.5 y §4.4.3. |
| **Cadena `SecurityAuditLog` + triggers + `sigte_app`** | §4.1.1 (p. 53), Tabla 11 (p. 56), §4.1.3 (p. 59), Tabla 13 (p. 64), §4.2.4 (pp. 67–68), §4.2.5 (p. 68) — **6 veces** | **§4.2.4** (lógica criptográfica) + **§4.2.5** (roles/privilegios BD) + **Tabla 11** (resumen 2 líneas). |
| **Cifrado AES-256-GCM + AAD + Índice ciego** | §4.1.1 (p. 53), Tabla 11 (pp. 55–56), §4.1.3 (p. 58), Tabla 13 (p. 64), §4.2.4 (pp. 66–67), §4.4.2 (p. 73) — **6 veces** | **§4.2.4** (lógica criptográfica) + **Tabla 11** (resumen 2 líneas). Eliminar repetición en §4.4.2. |
| **LPR M2M + `heartbeat` + conmutación `≤ 4,5 s`** | §4.1.1 (p. 51), Tabla 11 (p. 57), §4.1.3 (p. 59), Tabla 12 (p. 61), Tabla 13 (p. 64), §4.3.3 (pp. 70–71) — **6 veces** | **§4.3.3** (integración LPR) + **Tabla 11** (resumen 2 líneas). |
| **CI/CD (`Semgrep`, `pnpm audit`, `gitleaks`, `integration`)** | §4.1.1 (p. 53), Tabla 11 (p. 57), §4.2.2 (p. 65), §4.3.1 (pp. 69–70) — **4 veces** | **§4.3.1** (detalle del pipeline). En §4.1.1, Tabla 11 y §4.2.2 solo 1 línea. |

#### `[RES-15]` §4.1 y §4.1.1 — Arquitectura y componentes sobrecargados con código (pp. 50–54, `1 314 pal.`)
- **Qué sobra:**
  - En §4.1.1 (pp. 51–53), cada sub-viñeta baja a micro-detalles que se vuelven a escribir en §4.1.3 y §4.2.4: nombres de funciones (`resolveActor()`, `resolveAccount()`, `parseJson`, `validate`, `authGate()`), objetos literales (`algorithms: ["HS256"]`, `{ alg: "HS256", typ: "sigte-qr+jwt" }`, `0 7 * * *`, `HTTP 503`), rutas de múltiples archivos y la explicación entera de `prisma/sql/roles.sql`, `archivedAt` y `onDelete: Restrict`.
- **Qué conservar obligatoriamente:**
  - La distinción formal entre **autenticación y autorización** y los **4 puntos de control / fronteras de confianza** (§4.1).
  - La descripción arquitectónica de las 4 capas (Borde PWA/LPR, Servicios/API Next.js, Persistencia PostgreSQL 16 y Servicios externos Vercel/Turnstile/Resend/GitHub) conectada directamente a la **Figura 2**.
- **Acción:** Recortar §4.1.1 de `1 055` a **~450 palabras** (manteniendo las 4 capas en formato claro de 1 párrafo corto por capa, sin nombres internos de funciones ni rutas múltiples de archivos).
- **Ahorro estimado:** **~1,5 páginas (~600 palabras)**.

#### `[RES-16]` §4.1.2 — Tabla 11 Controles implementados (pp. 54–57, `1 279 pal.`)
- **Qué sobra:**
  - La columna *"Descripción Técnica"* vuelve a explicar en párrafos largos cada detalle de código (`DATA_ENCRYPTION_KEY_ID`, `pg_advisory_xact_lock(727274)`, lotes de `5000`, `80 % de 60 s`, lista de todas las cabeceras HTTP, todas las reglas de `pnpm-workspace.yaml`).
  - La columna *"Mecanismo de Validación"* adelanta el Cap. 5 listando nombres de archivos `.test.ts` (`qr.test.ts`, `rbac-matrix.test.ts`, `crypto.test.ts`, `audit-chain.test.ts`, etc.).
- **Qué conservar obligatoriamente:** Los 10 controles implementados (`RT-01` a `RT-09` + `RQ-08`), su archivo principal de ubicación, su mecanismo esencial en 2 líneas y el riesgo que mitiga (tal como exige la tabla modelo de la pauta USM §4.1.2, pp. 7–8).
- **Acción:** Simplificar Tabla 11 a **4 columnas limpias** (`Control (ID) | Módulo principal | Mecanismo implementado (≤ 2 líneas) | Riesgo mitigado`) —o mantener la 5.ª columna de validación en 1 frase breve sin nombres `.test.ts`— reduciéndola de **3 páginas a ~1,5 páginas**.
- **Ahorro estimado:** **~1,5 páginas (~600 palabras)**.

#### `[RES-17]` §4.1.3 — Integración con el sistema general y Tabla 12 (pp. 57–62, `1 991 pal.`)
- **Qué sobra:**
  - Los **5 bloques narrativos** (pp. 57–60, `~1 150 palabras`) son casi una copia anticipada de §4.2.4 y §4.3:
    - *Acoplamiento con Persistencia* (pp. 58–59) repite el cifrado AES-GCM + índice ciego y el consumo atómico de QR que vuelven a explicarse enteros en §4.2.4 (pp. 66–68).
    - *Integración de Auditoría Inmutable* (p. 59) repite la fórmula HMAC, `canonicalStringify()`, `pg_advisory_xact_lock(727274)`, `rowDigest` y triggers que vuelven a explicarse en §4.2.4 (pp. 67–68).
    - *Integración con Nodos LPR* (p. 59) repite casi textualmente §4.3.3 (pp. 70–71).
  - **Tabla 12** (*Matriz de integración de endpoints*, pp. 60–62, 18 filas / 2,5 páginas) desglosa endpoint por endpoint incluso las claves JSON literales (`{ ok, vehicle: { id, plate }, from, to }`, `{ events, types }`, `{ ok: true }`).
- **Qué conservar obligatoriamente:**
  - Cómo se acoplan transversalmente las 5 capas en el flujo real de una petición (interceptor → envoltorios RBAC → persistencia/borrado lógico → cadena de auditoría → cron de retención).
  - La **matriz de endpoints y reglas de seguridad** (la pauta USM §4.1.3 sugiere incluir una tabla de endpoints/reglas, pero concisa).
- **Acción:**
  1. Reducir los 5 bloques narrativos de §4.1.3 a **5 párrafos breves de 4–5 líneas cada uno** (~400 pal. en total), dejando la explicación algorítmica detallada **solo** en §4.2.4 (para cifrado/QR/auditoría/rate-limit) y §4.3.3 (para LPR). Conservar aquí la explicación única de **borrado lógico (`archivedAt` + `onDelete: Restrict`)** y **retención (`runRetention`)** para no repetirlas después.
  2. **Agrupar Tabla 12 en 8 familias de endpoints** (Autenticación pública, Cuenta personal, Emisión QR, Operación de caseta, Nodos LPR, Gestión LPR, Gobernanza `SUPER_ADMIN`, Cron de depuración) con 1–2 líneas por fila (**~1 página** en vez de 2,5), **sin** objetos JSON literales (que van en el Anexo K / repositorio). Si se desea mantener el desglose completo de los 18 endpoints, mover la tabla extendida a Anexos.
- **Ahorro estimado:** **~2,8 a 3 páginas (~1 150 palabras)**.

#### `[RES-18]` §4.2.1 Tabla 13, §4.2.2 Control de versiones y §4.2.3 Secretos (pp. 62–65, `805 pal.`)
- **Qué sobra:**
  - **Tabla 13** (*Inventario de módulos críticos*, pp. 63–64, 1,5 páginas): duplica casi línea por línea la columna *"Componente / Ubicación real"* de **Tabla 11** y el árbol de la **Figura 3** que está justo encima!
  - **§4.2.2** (pp. 64–65): la segunda viñeta repite el detalle completo de los 5 jobs del CI (`tsc`, `eslint`, `599 pruebas en 63 archivos`, `140 RBAC`, `22 de integración en 5 suites`, `Semgrep 1.95.0`, `pnpm audit`, `gitleaks v8.21.2`) que se vuelve a explicar en **§4.3.1**.
  - **§4.2.3** (p. 65): repite `LprDevice` (ya dicho en §4.1.1 y §4.3.3) y detalles internos de implementación (`key()`, carga diferida para `next build`, `dataKeyFor(keyId)`).
- **Qué conservar obligatoriamente:**
  - **Figura 3** (estructura de directorios limpia) con 1 párrafo introductorio.
  - Estrategia de ramas (`feat/seguridad` por fases `sec-0..sec-13`, integración por *merge commit* trazable y protección de `main` mediante PR + 5 checks obligatorios, remitiendo a §4.3.1).
  - Segregación de las 6 claves por propósito, variables *Sensitive* en Vercel y validación temprana *fail-fast* al arranque (`src/instrumentation.ts`: presencia, ≥ 32 bytes, unicidad y `sslmode=require`), remitiendo al Anexo F.
- **Acción:**
  1. **Eliminar Tabla 13** (o moverla al Anexo F/repositorio), ya que Tabla 11 + Figura 3 cubren el inventario de módulos sin duplicarlo.
  2. Acortar **§4.2.2** a ~110 palabras y **§4.2.3** a ~130 palabras.
- **Ahorro estimado:** **~1,8 páginas (~450 palabras)**.

#### `[RES-19]` §4.2.4 — Implementación técnica de los módulos críticos (pp. 65–68, `1 401 pal.`)
- **Qué sobra:**
  - Los 5 bloques son **muy importantes** porque enlazan con los **Anexos A–E**, pero actualmente funcionan como prosa de código línea por línea con exceso de identificadores internos: `sessionRefFrom()`, `captchaRequired()`, `authFailure()`, `CAPTCHA_AFTER = 2`, `GLOBAL_CAPTCHA_THRESHOLD = 30`, `normalizePlate`, `normalizeRut`, `plateWhere`, `rutIndexFor`, `maskName()`, `canonicalStringify()`, `appendChainBatch()`, `pg_advisory_xact_lock(727274)`, `DIGEST_FIELDS`, `sealPayload()`, `runIntegrityCheck()`, `P2002`, y nombres repetidos de los 6 endpoints de `/api/auth/*`.
  - Además, el bloque 4 vuelve a explicar la limitación del truncamiento de cola (ya dicha en §2.2.3, §3.6 y §5.4).
- **Qué conservar obligatoriamente:**
  - Los **5 bloques temáticos** con su vínculo explícito a **Anexos A, B, C, D y E**.
  - Las **decisiones técnicas de seguridad** que justifican cada módulo: (A) cookie firmada en servidor + 4 capas en PostgreSQL sin IP + Turnstile *fail-closed* sin bloqueo de cuenta; (B) AES-256-GCM con etiqueta de 16 B y AAD por fila/campo + índice ciego HMAC con ámbito por organización; (C) poda en servidor mediante lista permitida `GUARD_VERDICT_KEYS` + auditoría `PII_VIEW` + enmascaramiento en registros secundarios; (D) cadena HMAC con `AUDIT_HMAC_KEY` externa, bloqueo transaccional, serialización canónica y digests versionados de filas compatibles con `DATA_PRUNING`; (E) JWT HS256 estricto (`typ`/`aud`/`org`, `TTL ≤ 5 min`) + consumo atómico en `UsedNonce` (409 vs. 422).
- **Acción:** Condensar cada uno de los 5 bloques a **1 párrafo técnico limpio de 7–9 líneas (~120–140 palabras por bloque, ~650 palabras totales)**, reemplazando nombres de funciones auxiliares y constantes mágicas por su función arquitectónica y remitiendo al Anexo correspondiente para ver el código.
- **Ahorro estimado:** **~1,7 páginas (~750 palabras)**.

#### `[RES-20]` §4.2.5 Despliegue/dependencias y §4.3 Integración con herramientas (pp. 68–72, `1 715 pal.`)
- **Qué sobra:**
  - **Versiones exactas de librerías repetidas** (`next 16.4.3`, `react 19.2.8`, `@prisma/client 6.19.3`, `zod 4.6.7`, `jose 6.2.4`, `bcryptjs 3.0.3` ya mencionadas en §4.2 y `H-01`).
  - **§4.3.1** (pp. 69–70): repite detalles que se analizan en Cap. 5 (`H-02` `gcm-no-tag-length` y `H-08` `qa-quality-gate.yml --suppress-exit-code` con Newman).
  - **§4.3.2** (p. 70): repite casi entero el primer punto de **§4.2.5** (`postgres:16-alpine`, Neon, `sslmode=require`, `prisma migrate deploy`, `DIRECT_URL`) y detalla el guarda `src/integration/setup.ts` (que se vuelve a repetir en §4.4.1 y §5.1!).
  - **§4.3.3** (pp. 70–71): vuelve a explicar toda la autenticación LPR que ya se explicó en §4.1.1, Tabla 11 y §4.1.3, incluyendo el formato literal `sigte_lpr_<prefijo8>_<secreto43>` y los 3 nombres de constantes `LPR_HEARTBEAT_MS`, `LPR_STATUS_POLL_MS`, `LPR_OFFLINE_AFTER_MS`.
  - **§4.3.4** (pp. 71–72): enumera en texto corrido las **15 constantes en mayúsculas** de `SecurityEventType` (ese listado literal va mejor en el Anexo K; en el cuerpo basta agruparlas en 4 familias: autenticación/rate-limit, QR, RBAC/multi-tenant y LPR/PII).
  - **§4.3.5** (p. 72): vuelve a repetir Vercel Cron (`0 7 * * *`, `CRON_SECRET`), Cloudflare Turnstile (`siteverify`, `3 s`, `503`) y Resend (ya explicados en §4.1.1, §4.1.3 y §4.2.4!).
- **Qué conservar obligatoriamente:**
  - Separación `sigte_app` vs. propietario + endurecimiento de cadena de suministro `pnpm` (`minimumReleaseAge`, `trustPolicy`, `Dependabot`) + cabeceras HTTP/CSP con nonce (§4.2.5).
  - Los 5 jobs obligatorios de `.github/workflows/ci.yml` con *actions* fijadas por SHA (§4.3.1).
  - Integración LPR (clave 256 bits como hash, heartbeat cada 2 s persistido en BD y conmutación en ≤ 4,5 s) — **solo aquí**, eliminando su repetición de §4.1.3 (§4.3.3).
  - Telemetría `SecurityEvent` *best-effort* con referencias HMAC sin PII/IP en claro y sellado de `HIGH/CRITICAL` (§4.3.4).
  - Servicios cloud externos en síntesis (§4.3.5).
- **Acción:**
  - Compactar **§4.2.5** a ~220 palabras (eliminando listas de versiones de librerías y uniendo aquí el detalle de Docker/Neon para poder reducir §4.3.2 a 4 líneas o fusionarlo).
  - Compactar **§4.3.1** a una mini-tabla de 5 filas (los 5 jobs de `ci.yml`, ~150 pal.).
  - Compactar **§4.3.3** a ~130 palabras y **§4.3.4** a ~120 palabras (sin las 15 constantes literales en texto corrido).
  - Convertir **§4.3.5** en una **mini-tabla de 3 filas** (*Vercel | Cloudflare Turnstile | Resend*, ~80 pal.).
- **Ahorro estimado:** **~2,2 páginas (~950 palabras)**.

#### `[RES-21]` §4.4 Consideraciones éticas y de autorización (pp. 72–74, `886 pal.`)
- **Qué sobra:**
  - **§4.4.2** (p. 73) vuelve a explicar `UUID v4`, `AES-256-GCM con AAD`, `blindIndex`, `pseudonymRef`, `masking.ts`, el barrido `retention.int.test.ts` y la explicación de que las patentes chilenas tienen `≈ 10^7` combinaciones (ya explicada en §2.3.3!).
  - **§4.4.3** (pp. 73–74) vuelve a explicar íntegramente el `Focus Mode` de caseta (los 7 campos + justificación de patente completa) y la política completa de `runRetention()` (`3 años`, `1 año`, `1 día`, `SecurityAuditLog`, `1 de diciembre de 2026`). Nada de eso corresponde a "consideraciones éticas y autorización de pruebas", porque son controles de diseño ya descritos en §4.1–§4.2!
- **Qué conservar obligatoriamente (según pauta USM §4.4, p. 8):**
  1. Todas las pruebas se ejecutaron en entornos propios y autorizados (laboratorio local contenerizado con guarda anti-BD remota + despliegue dedicado de pruebas), sin intervenir infraestructura productiva ni hardware físico de la UTFSM.
  2. Se empleó exclusivamente población sintética (`prisma/seed.ts`, 2 organizaciones ficticias), sin identidades ni tránsitos reales de personas.
  3. Ningún anexo ni captura expone claves reales, tokens activos ni datos personales reales; el diseño respeta la proporcionalidad operativa (sin vigilancia indebida).
- **Acción:** Eliminar las 3 subsecciones `4.4.1–4.4.3` y consolidar **§4.4 en 3 párrafos directos (~230 palabras / 0,5 páginas)**.
- **Ahorro estimado:** **~1,5 páginas (~650 palabras)**.

---

### Capítulo 5 — Resultados (pp. 74–88: `14 págs / 5 102 pal.` → meta `6–8 págs / ~2 700 pal.`)

> La pauta USM recomienda **5–7 páginas** para Resultados. El valor de este capítulo está en sus **tablas cuantitativas (Tablas 14–18)**; la mayor parte del exceso está en la prosa introductoria de §5.1 y en detalles secundarios de §5.3 y §5.4.

#### `[RES-22]` §5.1 Estrategia de pruebas y validación (§5.1 a §5.1.3, pp. 74–77, `1 356 pal.`)
- **Qué sobra:**
  - **§5.1 (pp. 74–75, `320 pal.`):** vuelve a detallar todo el stack (`Node.js 22, TypeScript 5.9.3, Next.js 16.4.3`, `25 migraciones`, `DIRECT_URL`, `DATABASE_URL`, `prisma/sql/roles.sql`, `src/integration/setup.ts`) y lista dos veces el conjunto de herramientas (`Semgrep`, `pnpm audit`, `gitleaks`, `k6`, `ZAP`, `Playwright`).
  - **§5.1.1 (p. 75, `302 pal.`):** **copia casi palabra por palabra** los 4 criterios de aceptación de la **Subsección 3.4.1** (pp. 40–41)!
  - **§5.1.2 (p. 76, `408 pal.`):** describe en 4 párrafos muy largos los mismos casos de prueba que se vuelven a listar con sus resultados exactos en **Tablas 14, 15 y 16** apenas una página después (ej. vuelve a explicar las 20 peticiones concurrentes, `alg: none`, `140 casos`, `Semgrep 1.95.0`, `p/typescript`, `p/owasp-top-ten`, `p/secrets`, `t::text ILIKE`).
  - **§5.1.3 (pp. 76–77, `326 pal.`):** las 3 calibraciones son **valiosas y deben quedarse**, pero están redactadas de forma muy extensa (8–10 líneas cada una).
- **Qué conservar obligatoriamente:**
  - Los dos entornos de prueba (laboratorio local `postgres:16-alpine` con `sigte_app` + despliegue `https://sigte-web-app.vercel.app` con Neon) y población sintética (`prisma/seed.ts`).
  - Referencia directa a los 4 criterios de aceptación de §3.4.1 (sin copiarlos).
  - Resumen conciso de los 4 ejes de prueba (comportamiento esperado, abuso controlado, escaneo/rendimiento y trazabilidad forense — exigidos por pauta USM pp. 8–9).
  - Las 3 calibraciones metodológicas (`RQ-01`, `RQ-08`, `RT-08`) en formato breve.
- **Acción:**
  - §5.1: **2 viñetas de 3–4 líneas** (Entorno local vs. Entorno desplegado) + 1 frase de población sintética y referencia a §3.4.1 (**eliminando las 4 viñetas copiadas de §5.1.1**).
  - §5.1.2: **4 viñetas de 2 líneas** (~130 pal. en vez de 408).
  - §5.1.3: **3 viñetas de 3 líneas** (~150 pal. en vez de 326).
- **Ahorro estimado:** **~2 páginas (~850 palabras)**.

#### `[RES-23]` §5.2 Métricas y resultados — Tablas 14, 15, 16 y 17 (pp. 77–85, `1 797 pal.`)
- **Qué sobra:**
  - **Tabla 14 (`RQ-01..RQ-10`, pp. 77–80):** es excelente y debe conservarse, pero la fila `RQ-01` repite las 3 sub-viñetas con medias, medianas y P95 que aparecen **exactamente igual 1 página después en la Tabla 15**! Lo mismo ocurre parcialmente en `RQ-02` y `RQ-08`.
  - **Párrafo interpretativo de p. 82 (`125 pal.`):** repite varias cifras ya visibles en la Tabla 15; dejar solo la interpretación clave (~60 pal.: costo sub-milisegundo en BD y explicación del pico `4,65 s` en estrés por serialización del candado transaccional).
  - **Tabla 17 (`Riesgo residual`, pp. 83–85, 2 págs):** la columna *"Justificación técnica"* tiene 4–6 líneas por fila repitiendo nombres de controles ya detallados.
- **Qué conservar obligatoriamente:**
  - Todas las cifras empíricas (`599/599` unitarias, `22/22` integración, `140/140` RBAC + `20/20` en vivo, `1×201 / 19×409`, `0 % PII`, `1 130/1 130` eslabones, `15/15` eventos, `31,5 ms / 82,94 ms / 134,77 ms / 358 ms`, `3,79–4,09 s`, `Qualys A+/A`, `ZAP 0 FAIL / 63 PASS`, `Semgrep 0`, `gitleaks 0`, `SCA 26→0`, `PR test/ci-gate bloqueado`, y los 11 activos con riesgo residual sin niveles Crítico ni Alto).
- **Acción:**
  1. En **Tabla 14**: en `RQ-01`, `RQ-02` y `RQ-08`, escribir el resultado sintético (`P95 = 31,5–134,8 ms, 0 % fallos [Tabla 15]`; `P95 = 358 ms, máx. 366 ms [Tabla 15]`; `máx. 4,09 s ≤ 4,5 s, 100 % continuidad [Tabla 15]`), evitando duplicar el bloque de Tabla 15.
  2. Mantener **Tabla 15** y **Tabla 16** (¡corrigiendo el título duplicado de Tabla 16 — ver Sección 6!).
  3. Compactar la última columna de **Tabla 17** a 1–2 líneas por fila para que las 11 filas quepan en **1 página**.
- **Ahorro estimado:** **~2 páginas (~500 palabras)**.

#### `[RES-24]` §5.3 Resolución de hallazgos, bugs y optimización — Tabla 18 (pp. 85–87, `837 pal.`)
- **Qué sobra:**
  - **`H-12` (cookie jar en `qa-tests/k6/access.js`):** es un detalle menor del propio script de carga QA, no una vulnerabilidad ni un defecto de arquitectura de S.I.G.T.E. Puede eliminarse de la tabla principal (y comentarse brevemente en el Anexo J si se desea).
  - Redacción extensa en celdas que vuelven a explicar mecanismos ya detallados (`H-03`, `H-04`, `H-07`, `H-08`, `H-11`).
  - **`H-09` y `H-11`** (ambos son configuraciones de cabeceras HTTP/CSP) pueden compactarse o fusionarse en 1 sola fila (`Hardening de cabeceras HTTP y CSP bloqueante`).
- **Qué conservar obligatoriamente:** Los hallazgos con valor técnico/académico real que demuestran iteración y rigor: `H-01` (26→0 CVEs SCA), `H-02` (Semgrep GCM tag 16 B), `H-03` (`QR_SECRET` vacío y bypass de `vehicleId`), `H-04` (borrado en cascada vs. triggers *append-only*), `H-05` (cobertura `14/15 → 15/15`), `H-06` (calibración LPR `7 s → 4,5 s`), `H-07` (margen de reloj 1 h en retención), `H-08` (reemplazo de QA simulado heredado y actions por SHA), `H-09/H-11` (CSP nonce en `next-themes` y avisos menores ZAP), `H-10` (decisión ética/operativa de patente completa en caseta) y `H-13` (CVE tardía `effect` demostrando eficacia del SCA continuo).
- **Acción:** Eliminar `H-12`, agrupar `H-09 + H-11` (dejando **11 filas** concisas) y reducir cada celda a **2–3 líneas directas** (quitando nombres internos de helpers y parámetros ya citados en Cap. 4).
- **Ahorro estimado:** **~1 página (~350 palabras)**.

#### `[RES-25]` §5.4 Limitaciones de la validación (pp. 87–88, `546 pal.`)
- **Qué sobra:** Cada una de las 7 viñetas vuelve a explicar cómo funcionan los controles que ya fueron descritos varias veces (`prisma/seed.ts`, `X-LPR-API-Key`, explicación completa de `AUDIT_HMAC_KEY`, `POST /api/platform/audit/verify`, cotejo de `marca, modelo y color`, las `10 entidades principales` y plazos `3 años / 1 año / vencimiento`).
- **Qué conservar obligatoriamente:** Las 7 limitaciones reales y riesgos residuales aceptados (sin tráfico/hardware productivo, truncamiento de cola en `SecurityAuditLog`, verificación bajo demanda sin SOC/SIEM 24/7, clonación física de patentes ante LPR, credencial institucional estática opcional, tablas auxiliares `Invitation`/`Membership REJECTED` fuera del cron, y ausencia de pentesting ofensivo externo / SLA cloud / certificación legal formal).
- **Acción:** Reducir cada viñeta a **2 líneas precisas** declarando directamente la limitación y su mitigación operativa o remisión al trabajo futuro (~240 pal. totales, **0,6 páginas**).
- **Ahorro estimado:** **~0,8 páginas (~300 palabras)**.

---

### Capítulo 6 — Conclusiones (pp. 88–92: `4,5 págs / 2 406 pal.` → meta `2–3 págs / ~1 000 pal.`)

> La pauta USM indica explícitamente en Cap. 6 (p. 9): *"Extensión recomendada: 2–3 páginas. [...] **Deben evitar repetir tablas completas de resultados**; lo correcto es interpretar qué significan esos resultados para el sistema y para la reducción del riesgo."*

#### `[RES-26]` §6.1 Cumplimiento de objetivos específicos (pp. 88–90, `898 pal.`)
- **Qué sobra:** Las 5 viñetas son mini-resúmenes de 150 a 220 palabras cada una que **repiten casi todos los mecanismos del Cap. 4 y los resultados del Cap. 5** (las 5 fronteras, los 9 RT, 10 RQ, `UsedNonce`, `CVE-2025-29927`, `140 casos + 20 en vivo`, las 6 claves, `PII_VIEW`, `UUID v4`, `AES-256-GCM`, `HMAC-SHA256`, `TLS 1.3 A+/A`, `HSTS preload`, `__Host-`, `CSP nonce`, `Turnstile`, `sigte_app`, `26 a 0`, `358 ms`, `4,1 s`, etc.).
- **Qué conservar obligatoriamente:** Declaración explícita de cumplimiento de cada uno de los 5 objetivos específicos del Cap. 1, sustentada en **1–2 evidencias clave e interpretación del impacto**.
- **Propuesta de longitud:** **5 viñetas de 3–4 líneas cada una (~55–65 palabras por objetivo; ~320 palabras totales)**.
- **Ahorro estimado:** **~1,2 páginas (~580 palabras)**.

#### `[RES-27]` §6.2 Aporte técnico, §6.3 Limitaciones y §6.4 Trabajo futuro (pp. 90–92, `1 186 pal.`)
- **Qué sobra:**
  - **§6.3 Limitaciones del estudio (p. 91, `350 pal.`):** ¡Es una **repetición casi textual de §5.4** (pp. 87–88) apenas 3 páginas más abajo! (vuelve a listar exactamente las mismas 4 agrupaciones de limitaciones).
  - **§6.2 (pp. 90–91, `417 pal.`):** las 3 viñetas vuelven a explicar cómo operan el índice ciego, el limitador en 4 capas y `DATA_PRUNING`.
  - **§6.4 (p. 92, `419 pal.`):** 6 viñetas de 5–7 líneas que incluyen micro-detalles de implementación (`poweredByHeader: false`, `pg_advisory_xact_lock`, `DATA_ENCRYPTION_KEY_<ID>`, `runRetention()`).
- **Qué conservar obligatoriamente (pauta USM pp. 9–10):**
  - Principal aporte técnico e impacto institucional (eliminación de riesgos residuales Crítico y Alto en 10/11 activos y preparación ante la Ley N.° 21.719).
  - Reconocimiento sintético de limitaciones sin debilitar el trabajo.
  - Líneas prioritarias de trabajo futuro (MFA/SSO, monitoreo SIEM/alertas, WAF + anclaje externo HMAC, pentesting/DAST en CI, despliegue productivo/VLAN LPR y autoservicio ARCO+).
- **Acción:**
  1. Reducir **§6.2** a ~220 palabras (3 viñetas concisas de 2–3 líneas + 1 párrafo corto de impacto en riesgo).
  2. Reducir **§6.3** a **1 solo párrafo de 5–6 líneas (~100 palabras)** que sintetice las fronteras del alcance remitiendo explícitamente a la **Sección 5.4** (*sin volver a abrir una lista de 4 viñetas espejo*).
  3. Reducir **§6.4** a **6 viñetas de 2 líneas (~180 palabras)** sin nombres de constantes ni funciones de código.
- **Ahorro estimado:** **~1,3 páginas (~680 palabras)**.

---

## 5. Catálogo de Detalle Técnico Irrelevante en el Cuerpo (Qué Quitar vs. Dónde Dejarlo)

Usa esta lista de verificación rápida al editar Word para limpiar el texto de "ruido de código" que fatiga a lectores no familiarizados con el repositorio y que la pauta USM pide reservar para Anexos:

| Tipo de detalle hoy en el cuerpo | Ejemplos exactos encontrados en `v5` | Acción recomendada |
|---|---|---|
| **Constantes internas y números mágicos de código** | `pg_advisory_xact_lock(727274)`, `CLOCK_MARGIN_MS`, `LPR_OFFLINE_AFTER_MS = 3500`, `LPR_STATUS_POLL_MS = 1000`, `LPR_HEARTBEAT_MS = 2000`, `LPR_MIN_CONFIDENCE`, `CAPTCHA_AFTER = 2`, `GLOBAL_CAPTCHA_THRESHOLD = 30`, `P2002`, `5000 filas`, `80 % de 60 s` | **Eliminar los identificadores en mayúsculas y el número `727274`** del texto principal; expresar la regla en español claro (ej. *"candado transaccional en PostgreSQL"*, *"margen de reloj de 1 h"*, *"umbral de inactividad de 3,5 s con sondeo cada 1 s"*). Dejar los literales solo en **Anexos A–E**. |
| **Nombres de funciones auxiliares internas (*helpers*)** | `canonicalStringify()`, `archivedName()`, `vehicleCreateData()`, `rutData()`, `plateWhere`, `rutIndexFor`, `parseJson`, `validate`, `key()`, `dataKeyFor(keyId)`, `resolveActor()`, `resolveAccount()`, `isCronRequest`, `retentionCutoffs()`, `DIGEST_FIELDS`, `sealPayload()`, `runIntegrityCheck()`, `sessionRefFrom()`, `captchaRequired()`, `authFailure()`, `maskName()`, `appendChainBatch()` | **Eliminar del cuerpo principal** (salvo 2–3 funciones arquitectónicas centrales en §4.2.4 si ayudan a leer el Anexo correspondiente). Todo el resto pertenece exclusivamente a los **Anexos A–E** y al repositorio. |
| **Rutas de archivo repetidas (`137` ocurrencias `src/...`)** | Repetir `src/lib/crypto.ts`, `src/lib/pii.ts`, `src/lib/audit-chain.ts`, `src/lib/retention.ts`, `src/lib/rate-limit.ts`, `src/integration/setup.ts`, `migración 20261114020000_cadena_auditoria` en Cap. 1, 3, 4.1.1, 4.1.2, 4.1.3, 4.2.1, 4.2.4, 4.3, 4.4 y 5.1 | **Citar la ruta del módulo una sola vez** (en Tabla 11 o en el subtítulo de §4.2.4). Nunca repetir nombres de migraciones con timestamp (`20261114020000_...`) ni nombres de scripts de setup en prosa narrativa. |
| **Nombres de archivos de test (`36` menciones `*.test.ts`)** | `qr.test.ts`, `qr.int.test.ts`, `guard-allowlist.test.ts`, `rbac-matrix.test.ts`, `audit-chain.test.ts`, `chain.int.test.ts`, `retention.int.test.ts`, `rate-limit.int.test.ts`, `security-events.test.ts`, `lpr.int.test.ts`, `csp.test.ts`, `env.test.ts`, `ids.test.ts` | **Sacarlos completamente del Cap. 3 y del Cap. 4** (en especial de Tabla 11). En Cap. 5 conservarlos solo de forma compacta en la columna *Evidencia* de Tabla 14 y detallarlos en el **Anexo I**. |
| **Formatos literales de serialización y objetos JSON** | `v1:<DATA_ENCRYPTION_KEY_ID>:<iv>:<ct>:<tag>`, `sigte_lpr_<prefijo8>_<secreto43>`, `{ ok, vehicle: { id, plate }, from, to }`, `{ events, types }`, `{ dryRun, partial, cutoff, cutoffs, purged }` | **Mover a Anexos B, F y K.** En el cuerpo basta explicar la propiedad de seguridad (ej. *"prefijo de versión e ID de clave para rotación"*, *"prefijo indexado + hash SHA-256"*). |
| **Versiones exactas de librerías repetidas en varios capítulos** | Repetir `Next.js 16.4.3`, `React 19.2.8`, `TypeScript 5.9.3`, `Prisma ORM 6.19.3`, `zod 4.6.7`, `jose 6.2.4`, `bcryptjs 3.0.3` en §4.1.1, §4.2, §4.2.5, §5.1 y `H-01` | **Declarar las versiones exactas una sola vez** al inicio de **§4.2** (y en `H-01` para las actualizadas); en el resto del informe usar solo el nombre mayor (`Next.js 16`, `PostgreSQL 16`, `Prisma`). |
| **Listado literal de los 15 tipos de `SecurityEventType` en texto corrido** | `AUTH_FAILURE, CAPTCHA_REQUIRED, CAPTCHA_FAILED, ... PII_VIEW` (p. 71 y parcialmente en p. 37) | **Agrupar en 4 categorías funcionales** en §4.3.4 y listar los 15 códigos exactos en el **Anexo K**. |
| **Bug menor del propio script QA (`H-12`)** | Reinicio del *cookie jar* en `qa-tests/k6/access.js` (p. 87) | **Eliminar de Tabla 18** (no es hallazgo del sistema; si se desea documentar, incluir como nota técnica en **Anexo J**). |
| **Objetivos y tablas del software base S.I.G.T.E.** | Objetivo general y 5 específicos de S.I.G.T.E., RF-01..05, RNF-02..05, Tabla 1 y Tabla 2 (pp. 3–5) | **Eliminar del Cap. 1** y condensar el contexto funcional en 2–3 párrafos (manteniendo `RNF-01 ≤ 2 s`). |

---

## 6. Errores Puntuales Detectados en `ciberseguridad_v5.pdf` (Corregir Mientras Resumes)

Al auditar `v5` completa se detectaron estos detalles pendientes que conviene corregir en la misma pasada de edición para dejar `v6` impecable:

1. **Resumen sobre el tope (p. 1):** tiene **212 palabras** (el máximo obligatorio de la pauta USM es **200 palabras**). Usar la propuesta de `[RES-00]` (184 palabras).
2. **Título duplicado en Tabla 16 (p. 82):** dice *"Tabla 16. Métricas de rendimiento bajo distintos escenarios"* (copiado de la Tabla 15!). **Debe decir:** *"Tabla 16. Resultados de endurecimiento perimetral, comunicaciones y limitación de tasa (RT-07 y RT-08)"*.
3. **Errata tipográfica en Tabla 14, `RQ-04` (p. 79):** dice **`en vsiivo`** → debe decir **`en vivo`**.
4. **Superíndice roto en §4.4.2 (p. 73):** dice **`(≈107)`** → debe decir **`(≈ 10⁷)`** (o eliminarse si se aplica `[RES-21]`, ya que el dato ya aparece en §2.3.3).
5. **Erratas menores en Tabla 18 (p. 86):** en `H-05` dice `93,3 < 95 %` (falta `%`: **`93,3 % < 95 %`**); en `H-06` dice `meta 5s` (debe decir **`meta ≤ 5 s`**).
6. **"Capítulo 9" huérfano en p. 93:** `9. Matriz mínima de trazabilidad sugerida` aparece vacío después de `8. Anexos`. En `estructura_ciberseguridad.pdf`, el punto 9 era una **recomendación de la pauta**, no un noveno capítulo del informe. **Ubicar la Matriz Mínima de Trazabilidad como Subsección `5.5`** al cierre del Capítulo 5 (ya está redactada lista para pegar en `docs/capitulo_resultados.md`, líneas 239–253) y eliminar el encabezado `9.` de p. 93.
7. **Secciones aún vacías por completar:** `Agradecimientos` (p. 1, ≤ 10 líneas), `7. Referencias` (p. 92, formato IEEE) y `8. Anexos` (p. 93, siguiendo los Anexos A–K especificados en `docs/hallazgos_v4.md`, Sección 4).
8. **Pie de fuente (`Fuente: elaboración propia.`):** sigue faltando al pie de todas las tablas y figuras (exigido por pauta USM §11, p. 11). Al reducir y renumerar las tablas tras aplicar esta guía, agregar **`Fuente: elaboración propia.`** debajo de cada tabla y figura restante.

---

## 7. Orden Recomendado de Trabajo en Word (Para No Romper Numeraciones)

Ejecuta los recortes en este orden exacto para avanzar rápido y sin inconsistencias en referencias cruzadas:

1. **Paso 1 — Limpiar redundancias estructurales grandes (ahorra ~32 páginas de inmediato):**
   - Cap. 1: aplicar `[RES-01]` (eliminar Tablas 1 y 2 + objetivos/RF del software base), `[RES-03]` (quitar viñetas duplicadas de §1.1.4) y `[RES-04]` (fusionar §1.2.1–§1.2.6).
   - Cap. 2: aplicar `[RES-07]` (eliminar §2.2.3 y §2.2.5 fusionando en §2.3) y `[RES-08]` (quitar viñetas duplicadas de §2.4.2 dejando solo Tabla 4).
   - Cap. 3: aplicar `[RES-13]` (fusionar Tabla 8 dentro de Tabla 9).
   - Cap. 4: aplicar `[RES-18]` (eliminar Tabla 13) y `[RES-21]` (condensar §4.4 a 3 párrafos).
   - Cap. 5 y 6: eliminar la copia de criterios en §5.1.1 (`[RES-22]`) y la copia de limitaciones en §6.3 (`[RES-27]`).
2. **Paso 2 — Comprimir tablas largas (ahorra ~14 páginas adicionales):**
   - Acortar celdas de **Tabla 5 (`RT`)**, **Tabla 6 (`RQ`)**, **Tabla 9 (Riesgos)**, **Tabla 10 (Alternativas)**, **Tabla 11 (Controles)**, **Tabla 12 (Endpoints agrupados)**, **Tabla 17 (Riesgo residual)** y **Tabla 18 (Hallazgos sin `H-12`)**.
3. **Paso 3 — Limpiar prosa de micro-detalles técnicos (ahorra ~5 páginas y mejora mucho la lectura):**
   - Aplicar el catálogo de la **Sección 5** sobre §4.1.1, §4.1.3, §4.2.4, §4.3, §5.1 y §6.1.
4. **Paso 4 — Renumerar tablas, corregir erratas de la Sección 6 y cerrar preliminares/finales:**
   - Ajustar Resumen a ≤ 200 palabras (`[RES-00]`), completar Agradecimientos, agregar **§5.5 Matriz Mínima de Trazabilidad** (eliminando el `9.` de p. 93), corregir título de Tabla 16 y errata `vsiivo`, actualizar numeración correlativa de tablas y agregar `Fuente: elaboración propia.` a cada tabla y figura, y completar Cap. 7 (Referencias IEEE) y Cap. 8 (Anexos A–K).
