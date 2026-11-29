# Presentación de Avance — Versión Simple y Sin Tecnicismos (S.I.G.T.E.)

> **Enfoque:** Pensada para presentar a una audiencia **no técnica** (sin jerga informática ni siglas complicadas). Explica **qué problema resuelve cada medida, qué se probó en la práctica, qué fallos se arreglaron, qué riesgos siguen existiendo y qué falta para cerrar la tesina**.
> *(Si necesitas el respaldo técnico exacto con nombres de algoritmos, archivos y códigos HTTP, sigue disponible en `docs/presentacion_avances.md`).*

---

# PARTE 1: QUÉ DEBE DECIR CADA SLIDE (RESUMIDO Y VISUAL)

---

## Slide 1 — Portada
**Título:** Seguridad y Protección de Datos en S.I.G.T.E.
**Subtítulo:** Avance de Implementación, Pruebas Reales y Resultados
- Ismael Abdón Galindo Acuña
- Profesor Guía: Ricardo Cahe
- UTFSM — Sede Viña del Mar

---

## Slide 2 — ¿Cuál era el problema y cómo evolucionó la propuesta?
**Título:** De la idea inicial a un sistema real y honesto
**En pantalla:**
- **El riesgo central:** digitalizar la portería concentra **patentes, RUT y horarios de entrada/salida**; sin protección, cualquiera podría rastrear rutinas de estudiantes y funcionarios (incumpliendo la nueva Ley de Protección de Datos).
- **Qué cambió desde la versión anterior del informe (`v2 → v3`):**
  - Se sacaron promesas que no forman parte del sistema real (fotos de infracciones, personas de confianza, lectura de carnet de identidad).
  - Se ajustó el lenguaje legal: diferenciamos datos personales de datos sensibles, e infracciones internas de multas legales.
  - Se incorporó el funcionamiento real con **varias sedes separadas** (ej. Viña del Mar y Valparaíso).

> **Captura sugerida:** Diagrama simple de cómo funciona S.I.G.T.E. (Conductor / Guardia / Cámara → Sistema Web → Base de Datos protegida).

---

## Slide 3 — Qué mejoró en el sistema real (vs. el borrador anterior)
**Título:** Mejoras reales hechas sobre el sistema
**En pantalla (antes vs. ahora en simple):**
- **Protección contra robots:** antes era una suma matemática fácil de engañar; ahora usa un verificador profesional (*Cloudflare*) que no bloquea al resto de la universidad.
- **Control de permisos:** antes solo se revisaba al entrar a la página; ahora se verifica en el servidor en **cada acción**.
- **Pantalla del guardia:** antes se tapaba la patente; ahora se muestra **completa** para que el guardia la compare con el auto real, ocultando todo lo demás (RUT, correo, historial).
- **Datos guardados:** antes se podían borrar historiales por accidente al eliminar un auto; ahora todo queda respaldado, cifrado y con limpieza automática por antigüedad.

> **Captura sugerida:** Comparación visual simple o esquema de los 4 tipos de usuario (Conductor, Guardia, Administrador de sede, Administrador general).

---

## Slide 4 — Controles Aplicados I: Accesos sin Suplantación ni Abusos
**Título:** Que entre solo quien corresponde, y que cada rol vea solo lo suyo
**En pantalla:**
- **QR de un solo uso (como una entrada de cine):**
  - Dura máximo 5 minutos y se quema al instante de usarse.
  - Si alguien saca un pantallazo y lo manda por WhatsApp, el sistema lo rechaza de inmediato.
  - Si detecta 5 intentos repetidos en 5 minutos, avisa automáticamente a la administración.
- **Permisos separados por cargo y por sede:**
  - Un conductor no puede abrir funciones de guardia ni de administración.
  - Un administrador de Valparaíso nunca puede ver ni tocar datos de Viña del Mar.
  - Si le quitan el permiso a alguien, pierde acceso al instante.

> **Captura sugerida:** Pantalla del QR temporal del conductor + mensaje de rechazo al intentar reutilizarlo.

---

## Slide 5 — Controles Aplicados II: Cuidando la Privacidad de las Personas
**Título:** Privacidad por Diseño (Ley N.° 21.719)
**En pantalla:**
- **En portería, solo lo estrictamente necesario:**
  - El guardia ve únicamente: **¿Puede pasar? (Sí/No)**, **primer nombre + inicial (`Juan G.`)** y **los datos del auto** (patente, marca, modelo, color).
  - **Cero exposición** de RUT, correo, carrera, número de credencial o infracciones pasadas.
- **Datos guardados bajo llave:**
  - Si alguien robara la base de datos completa, las patentes y RUT aparecerían como texto ilegible (sin la llave secreta guardada aparte, no sirven de nada).
- **No guardamos tu historial para siempre:**
  - Una tarea automática diaria borra los registros antiguos al cumplir **3 años** (y avisos/eventos de seguridad al **1 año**).

> **Captura sugerida:** Pantalla del guardia (`/guard`) mostrando un auto autorizado con la información mínima.

---

## Slide 6 — Controles Aplicados III: Registros Imborrables y Continuidad en Portería
**Título:** Que nadie altere pruebas y que no se formen tacos
**En pantalla:**
- **Bitácoras selladas (como un libro de actas encadenado):**
  - Cada ingreso, salida o infracción queda sellado con el registro anterior.
  - Nadie desde el sistema puede editar ni borrar registros recientes.
  - Si alguien alterara un dato directo en la base, el verificador avisa **exactamente qué registro fue tocado**.
- **Defensa contra intentos de adivinar claves sin castigar al campus:**
  - Si alguien falla 2 veces su contraseña, se le pide verificar que es humano — sin bloquear su cuenta ni afectar a otros usuarios conectados al mismo Wi-Fi universitario.
- **Respaldo automático si falla la cámara de patentes:**
  - Si la cámara deja de dar señales, en **menos de 5 segundos** la pantalla del guardia cambia sola a lector de QR o credencial.

> **Captura sugerida:** Pantalla de auditoría (`/platform/audit`) mostrando el estado verde de cadena verificada + registro de eventos de seguridad.

---

## Slide 7 — Controles Aplicados IV: Conexión Segura y Revisiones Automáticas
**Título:** Protección en el viaje de datos y control de calidad automático
**En pantalla:**
- **Viaje cifrado de punta a punta entre el usuario y el servidor:**
  - Toda conexión usa candado seguro actualizado (`HTTPS`), impidiendo que alguien en una red Wi-Fi abierta espíe contraseñas o lecturas.
  - Las llaves secretas del sistema están separadas por función y guardadas fuera del código.
- **Inspector automático antes de publicar cualquier cambio:**
  - Cada vez que se actualiza el código, un proceso automático revisa:
    1. Que funcionen más de **600 pruebas**.
    2. Que no haya piezas de software antiguas con fallas de seguridad conocidas.
    3. Que nadie haya dejado por error una contraseña escrita en el código.
  - Si algo falla, **el cambio queda bloqueado** y no puede llegar al sistema real.

> **Captura sugerida:** Tus capturas de GitHub mostrando la protección de la rama principal y el bloqueo automático cuando se intentó subir un fallo de prueba.

---

## Slide 8 — Resultados de las Pruebas de Seguridad
**Título:** ¿Funcionaron los controles al ponerlos a prueba?
**En pantalla (resumen visual de resultados reales):**
- **Intentos de reutilizar un QR (20 intentos al mismo tiempo):** pasó **1**, los otros **19 fueron bloqueados** y se avisó a administración.
- **Intentos de entrar sin permiso o ver otra sede (160 pruebas):** **100 % bloqueados**.
- **Privacidad en pantalla del guardia:** **0 %** de datos personales innecesarios visibles (ni en pantalla ni ocultos en la red).
- **Simulación de alteración de registros históricos:** **100 % detectada** indicando el registro exacto alterado.
- **Revisión automática de seguridad web y código:**
  - **0** fallas críticas o altas en el escaneo web.
  - **0** contraseñas filtradas en todo el historial del proyecto (65 versiones revisadas).
  - **0** patentes o RUT legibles en toda la base de datos.

> **Captura sugerida:** Captura del resultado en verde de las pruebas y del reporte del escáner de seguridad web (OWASP ZAP / SSL Labs).

---

## Slide 9 — Resultados de Velocidad: Seguridad sin Hacer Esperar
**Título:** ¿La seguridad vuelve lento el ingreso al campus? **No.**
**En pantalla (números grandes y comparación simple):**
- **Meta para evitar tacos en la entrada:** máximo **2 segundos** por vehículo.
- **Lo que midió el sistema real (probado con 20 guardias a la vez = más de 10 veces la hora punta real):**
  - Tiempo de procesamiento interno del sistema: **0,08 segundos** *(meta: máximo 0,20 s)*.
  - Tiempo real en la pantalla del guardia (30 pruebas seguidas en navegador): **0,36 segundos** *(más de 5 veces más rápido que el límite de 2 segundos)*.
  - Búsqueda de una patente cifrada: **0,002 segundos** *(casi instantáneo)*.
- **Conclusión:** agregar cifrado, verificación de QR y sellado de registros **no genera demoras perceptibles** para conductores ni guardias.

> **Captura sugerida:** Captura de la prueba de carga (`k6`) mostrando `0 %` de errores y tiempo de respuesta `< 0,1 s`.

---

## Slide 10 — Problemas Encontrados y Cómo se Corrigieron
**Título:** Qué fallas descubrimos durante las pruebas y ya están resueltas
**En pantalla:**
- **Piezas de software desactualizadas:** al partir detectamos **26 componentes con fallas conocidas**; se actualizaron todos hasta llegar a **0** *(y el detector automático incluso alertó esta semana de 1 nueva falla recién publicada en una herramienta de desarrollo, probando que el control vigila continuamente)*.
- **Fallos en la versión inicial del proyecto:**
  - El QR no se invalidaba después de usarse → ahora se quema al instante.
  - Al borrar un vehículo se perdía su historial → ahora solo se archiva y conserva evidencia.
  - Había pruebas antiguas "de mentira" que siempre decían aprobado → se reemplazaron por pruebas reales.
- **Ajustes detectados en nuestras propias pruebas finales:**
  - Faltaba registrar cuándo un administrador consulta datos completos → agregado (**100 % de eventos cubiertos**).
  - La detección de caída de cámara podía demorar hasta 7 segundos → se ajustó para garantizar **menos de 4,5 segundos**.

> **Captura sugerida:** Antes y después de la auditoría de seguridad o del bloqueo en GitHub.

---

## Slide 11 — Riesgos que Permanecen y Limitaciones (Transparencia)
**Título:** Lo que se redujo y lo que sigue siendo un riesgo o límite
**En pantalla:**
- **Riesgo reducido:** pasamos de **8 riesgos Críticos/Altos a 0** (todos bajaron a nivel Medio o Bajo).
- **Riesgos que la tecnología por sí sola no puede eliminar al 100 %:**
  1. **Patente física clonada:** una cámara no distingue una placa metálica falsificada; depende de que el guardia mire si coincide la marca, modelo y color del auto.
  2. **Credencial física copiada o QR prestado:** si alguien presta su tarjeta o su QR recién generado, el control final también depende del chequeo visual del guardia.
  3. **Dueño absoluto de la base de datos:** alguien con la llave maestra total del servidor de base de datos podría borrar los últimos registros recientes sin dejar huella (por no tener aún copia externa diaria).
- **Límites de estas pruebas:**
  - Todo se probó con **datos ficticios** y en un **entorno de pruebas** (sin intervenir las porterías reales ni las cámaras físicas de la sede).
  - No incluye monitoreo humano 24/7 ni certificación legal oficial.

---

## Slide 12 — Qué Falta para Terminar la Tesina
**Título:** Últimos pasos para el cierre
**En pantalla:**
- **Ajustes técnicos finales (muy cortos):**
  - Subir a la web de pruebas los últimos retoques hechos esta semana y activar el modo estricto de protección del navegador (ya comprobamos que no rompe nada).
  - Borrar dos archivos antiguos de pruebas simuladas que ya no se usan.
- **Cierre del informe escrito:**
  - Actualizar el **Capítulo 4** del documento para que coincida 100 % con el sistema actual (y actualizar el diagrama principal).
  - Pasar en limpio el **Capítulo 5 (Resultados)** — ya documentado con todas las mediciones reales.
  - Redactar **Conclusiones, Resumen, Referencias y Anexos** con las capturas limpias (sin contraseñas visibles).
- **Ideas para el futuro (fuera de esta entrega):** respaldo diario externo del sello de auditoría, doble verificación al iniciar sesión para administradores y conexión con el correo institucional oficial.

---
---

# PARTE 2: QUÉ DEBES ESTUDIAR Y CÓMO EXPLICAR CADA SLIDE (SIN TECNICISMOS)

Esta sección te prepara para **hablar con seguridad y claridad** frente a alguien que no es experto en informática, con analogías simples y respuestas listas para preguntas comunes.

---

### Slide 1 y 2 — El problema y los cambios de `v2` a `v3`
- **Idea central que debes transmitir:** S.I.G.T.E. nació para agilizar la entrada de autos a la sede, pero al digitalizarlo apareció un riesgo nuevo: **saber a qué hora llega y se va cada persona todos los días**. Con la nueva **Ley de Protección de Datos en Chile (Ley 21.719, vigente desde diciembre de 2026)**, la universidad tiene responsabilidad legal por cuidar esa información.
- **Qué destacar de los cambios `v2 → v3`:** Antes el informe mencionaba cosas que en realidad no existen en el proyecto (como sacar fotos a infracciones, leer el carnet de identidad o guardar ubicación GPS). Se limpió todo eso para que el documento sea **100 % honesto y fiel** a lo que realmente construimos.
- **Si te preguntan:** *«¿Por qué importa tanto proteger una patente si cualquiera la ve en la calle?»*
  - **Respuesta simple:** Una patente suelta en la calle no dice quién eres ni tus horarios. Pero dentro del sistema, la patente está conectada a tu nombre, tu RUT y el registro diario de a qué hora entras y sales de la sede. Si eso se filtra, cualquiera puede saber tu rutina completa.

---

### Slide 3 — Qué cambió en el sistema real (vs. el borrador del Capítulo 4)
- **Idea central:** El borrador del Capítulo 4 describía una versión temprana pensada para un solo lugar y con protecciones muy básicas. El sistema real que construimos hoy sirve para **varias sedes a la vez** (como Viña y Valparaíso), usa herramientas profesionales contra robots y verifica los permisos en cada paso.
- **Por qué explicarlo aquí:** Para que quede claro que el **código ya está más avanzado que el Capítulo 4 escrito**, y por eso uno de los pendientes finales es simplemente actualizar esas páginas del informe.

---

### Slide 4 — QR de un solo uso y Permisos por rol y sede
- **Analogía clave para el QR:** *«Es exactamente igual que una entrada digital de concierto o de cine: tiene una vigencia corta de 5 minutos y apenas la escanean una vez, queda quemada. Si alguien le saca pantallazo y se la manda a un amigo, la máquina le dice que ya fue usada.»*
- **Analogía clave para permisos:** *«Es como un edificio donde cada persona tiene una llave diferente: el conductor solo abre su propio casillero, el guardia solo abre la caseta, el administrador maneja solo su sede y nadie de Valparaíso puede abrir puertas en Viña.»*
- **Si te preguntan:** *«¿Y si despiden a un guardia o le quitan el permiso a un usuario?»*
  - **Respuesta simple:** Aunque tenga su sesión abierta en el celular, el sistema revisa su permiso en cada acción; apenas administración lo desactiva, queda bloqueado en ese mismo segundo.

---

### Slide 5 — Privacidad por Diseño (Caseta, Cifrado y Limpieza)
- **Analogía clave para el guardia:** *«Al guardia le mostramos lo justo para hacer su trabajo: si el auto puede entrar o no, un nombre abreviado (`Juan G.`) y la descripción del auto (patente, marca, modelo y color) para mirar por la ventana y comprobar que es el mismo vehículo. No necesita ver el RUT ni el correo ni cuántas faltas tuvo el mes pasado.»*
- **Analogía clave para el cifrado:** *«Es como guardar los RUT y patentes dentro de una caja fuerte cuya llave está en otro edificio. Si un ladrón se roba el archivador completo (la base de datos), solo ve códigos sin sentido.»*
- **Si te preguntan:** *«¿Por qué antes ocultaban parte de la patente al guardia y ahora la muestran entera?»*
  - **Respuesta simple:** Porque el guardia igual está viendo la placa metálica del auto frente a él; taparla en la pantalla no protegía nada, pero sí impedía darse cuenta si alguien prestó su QR a otro auto con patente parecida. Donde sí sigue oculta (ej. `AA**12`) es en los mensajes y registros de texto.
- **Si te preguntan:** *«¿Por qué borran los registros a los 3 años en vez de guardarlos para siempre?»*
  - **Respuesta simple:** Porque la Ley de Protección de Datos exige guardar la información solo el tiempo necesario para el fin con que se pidió. Guardar rutinas de hace 5 o 10 años es ilegal e innecesario.

---

### Slide 6 — Registros Imborrables, Protección sin Bloquear el Campus y Cámaras
- **Analogía clave para la bitácora sellada:** *«Imagina un libro de actas foliado donde cada página lleva impreso un sello que depende de la página anterior. Si alguien arranca o modifica una página del medio, los números de todas las páginas siguientes dejan de calzar y salta la alarma de inmediato.»*
- **Por qué no bloqueamos por IP ni bloqueamos la cuenta:**
  - *«En la universidad, cientos de personas salen a internet por la misma conexión. Si bloqueáramos esa dirección porque un estudiante se equivocó de clave, dejaríamos fuera a toda la sede. Y si bloqueáramos la cuenta, cualquiera podría poner mal la clave de un guardia a propósito para dejarlo sin trabajar. En vez de bloquear, tras 2 errores simplemente pedimos comprobar que eres humano.»*
- **Si te preguntan:** *«¿Y si se cae la cámara de patentes se arma un taco en la portería?»*
  - **Respuesta simple:** No. La cámara avisa cada 2 segundos que funciona bien. Si deja de responder, en menos de 5 segundos la pantalla del guardia le avisa sola y cambia al modo de escaneo de QR o credencial para seguir atendiendo sin parar.

---

### Slide 7 — Conexión segura e Inspector automático
- **Analogía clave para CI/CD:** *«Antes de que cualquier mejora nueva se publique en la página real, pasa por un inspector automático con 5 filtros: corre todas las pruebas, busca errores de seguridad, revisa que no usemos piezas viejas con fallas conocidas y revisa que nadie haya olvidado una contraseña en el código. Si falla uno solo, no se puede publicar.»*

---

### Slide 8 y 9 — Cómo explicar los Resultados (Seguridad y Velocidad)
- **Idea central:** No decimos *«quedó seguro porque sí»*; mostramos pruebas reales hechas sobre la aplicación real publicada en internet:
  - Disparamos **20 intentos simultáneos** con el mismo QR → solo dejó pasar **1** y frenó los otros **19**.
  - Hicimos **160 intentos** de entrar sin permiso o ver otra sede → **todos bloqueados**.
  - Simulamos **20 guardias registrando autos al mismo tiempo** (más de 10 veces la cantidad de autos que realmente entran a la sede en hora punta) → el sistema respondió en **menos de medio segundo** (`0,36 s` en pantalla vs. el límite de `2 s`) y con **cero errores**.
- **Frase potente para remarcar:** *«Comprobamos que cuidar la privacidad y la seguridad no vuelve lento el sistema ni entorpece el tránsito en portería.»*

---

### Slide 10 — Hallazgos y Correcciones
- **Idea central:** Contar los errores que encontramos y corregimos **da mucha credibilidad**, porque demuestra que realmente auditamos el sistema y no solo "confiamos" en que funcionaba.
- **Los 3 ejemplos más fáciles de entender para alguien no técnico:**
  1. Al principio encontramos **26 piezas externas desactualizadas con fallas conocidas** y las actualizamos todas a cero.
  2. Encontramos pruebas viejas heredadas que estaban mal hechas (siempre decían "aprobado" sin probar el sistema real) y las reemplazamos por pruebas reales.
  3. Esta misma semana, al medir los tiempos reales, vimos que la caída de la cámara podía tardar hasta 7 segundos en avisar, y lo ajustamos para que siempre tarde **menos de 4,5 segundos**.

---

### Slide 11 — Riesgos que Permanecen y Limitaciones
- **Regla de oro en ciberseguridad:** Nunca decir *"el sistema es 100 % invulnerable"*. Decir *"bajamos todos los riesgos graves a niveles controlados, pero reconocemos con claridad dónde termina la tecnología y empieza el factor humano"*.
- **Si te preguntan:** *«¿Entonces igual alguien podría engañar al sistema?»*
  - **Respuesta honesta y sólida:** Digitalmente bloqueamos el 100 % de los abusos probados (pantallazos de QR, entrar sin permiso, ver datos de otra sede o robar patentes legibles). Lo que la tecnología por sí sola no puede evitar es el engaño físico —por ejemplo, poner una placa patente falsa de metal en otro auto o prestarle un QR recién sacado a otra persona—; por eso el guardia ve la marca, modelo y color del auto para confirmar con sus propios ojos, y al dueño real le llega un aviso inmediato al celular.
- **Sobre el límite del entorno de pruebas:** Aclarar que todas las pruebas se hicieron con personas y autos ficticios en un entorno de prueba, justamente por ética y seguridad, para no afectar nunca la operación real de la sede ni exponer datos de personas reales.

---

### Slide 12 — Pendientes para Finalizar
- **Mensaje final de cierre:** La parte técnica y las pruebas experimentales ya están prácticamente listas (**~95 % completado**). Lo que queda es trabajo de cierre ordenado:
  1. Subir los últimos retoques pequeños a la web y encender el modo estricto del navegador.
  2. Actualizar el Capítulo 4 del documento escrito para que coincida exactamente con lo que hoy está funcionando.
  3. Integrar el Capítulo 5 (resultados ya medidos), escribir las conclusiones finales y adjuntar las capturas limpias en los anexos.
