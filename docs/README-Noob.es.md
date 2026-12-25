<!--
SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>

SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2
-->

# Caliber README-Noob (español)

*Translation of [README-Noob.md](README-Noob.md). The numbers on this page were re-measured 2026-12-25; where this page and the English guide disagree, the English guide is canonical.*

![Caliber cover](cover/svg/caliber-cover.svg)

*Lema: « Quien lleva el timón no paga la tormenta. »*

**Para personas sin ningún conocimiento de SDK ni adaptadores.** Si
las palabras «SDK», «adaptador», «cadencia» o «congestión» no le dicen
nada, empiece aquí. En breve: **Caliber es un regulador del tráfico
de IA.** Cuando sus programas hablan con una IA, Caliber decide a qué
velocidad, en qué cantidad y en qué orden. Para no ser jamás
rechazado, no pagar jamás reintentos y no vigilar jamás un contador.

> Reglas de fidelidad (valen en cada traducción): los **números**
> medidos quedan idénticos; los **comandos y el código** quedan
> idénticos al byte; las **advertencias** conservan su sentido exacto;
> el lema y las sorpresas pueden recrearse libremente.

## La visita guiada: de cero a regulado en diez minutos

Solo necesita Bun (el lanzador de JavaScript), nada más. Cada paso de
abajo es un comando; cada uno imprime una línea que termina en `OK`
cuando tiene éxito.

**Paso 0. Entrar en el controlador de usuario.**

```bash
cd collyrida/Caliber-User-SDK
```

**Paso 1. Probar que el motor funciona (ni claves, ni red).**

```bash
bun demo/live-collyrida.mjs
```

Esto lanza la batería de juguete: ocho facultades, cada una
comprobada contra una respuesta conocida de antemano. Espere
`DUMMY-TOY-OK faculties=8`. Nada sale de su máquina. El «proveedor»
no es real.

**Paso 2. Lanzar todas las suites de pruebas (aún sin conexión).**

```bash
bun test
```

Espere `810 pass / 0 fail`. Luego el controlador proveedor:

```bash
cd ../Caliber-Provider-SDK && bun test
```

Espere `128 pass / 0 fail`.

**Paso 3. Lanzar la batería de pruebas de trabajo (sin conexión).**

```bash
for p in pow-governor pow-laws pow-fleet pow-retry pow-mcp probe-tin; do bun demo/$p.mjs; done
```

Seis lanzamientos, seis líneas `OK`. Cada uno ejercita una facultad
real contra la versión publicada: el gobernador, las leyes, la flota,
los reintentos, MCP y las clases de tráfico. Los registros brutos de
un lanzamiento verde viven en `collyrida/docs/pow/`, para comparar
línea por línea.

**Paso 4. Dar una vuelta real (necesita el carril `cpa-gui`).**

```bash
bun demo/live-collyrida.mjs
```

Con una clave live, esto añade dos vueltas reales tras los juguetes e
imprime `DUMMY-LIVE-OK turns=2`: la factura medida iguala la factura
enviada por el proveedor, dos veces.

**Paso 5. Visitar cada facultad una vez.** El resto de este archivo
es la visita: un triple por facultad: qué es, qué hace por usted y
lo primero que probar. Lea de arriba abajo, o salte a lo que se
rompió.

## El motor, facultad por facultad

### E1 · El Gobernador: el guardián de la factura

- **Qué es:** la parte que cuenta sus tokens y decide cuánto espera
  cada petición antes de salir.
- **Qué hace por usted:** una factura por vuelta, igual a la cuenta
  del proveedor. Nunca doble, nunca más en silencio.
- **Pruebe primero:** `bun demo/pow-governor.mjs`. Mire cómo
  `charged=604` iguala una factura conocida de 604, exactamente.

### E2 · YeahLaw: la ventana que respira

- **Qué es:** una regla que abre una «ventana» (cuánto puede enviar)
  cuando el camino está libre y la estrecha cuando se llena.
- **Qué hace por usted:** rápido si libre y lento si denso,
  automáticamente, sin botón que aprender.
- **Pruebe primero:** `bun demo/pow-laws.mjs`: `clean=16
  afterLoss=…` muestra la ventana que colapsa con el problema y
  mantiene sus límites.

### E3 · CoDel: el vigilante de la cola

- **Qué es:** un sensor que nota cuándo las peticiones empiezan a
  hacer cola e inserta una pequeña espera *antes* de que la cola se
  forme.
- **Qué hace por usted:** el proveedor nunca llega al punto de
  rechazo, porque usted frenó un paso antes.
- **Pruebe primero:** el mismo lanzamiento `pow-laws`: `clean=0ms
  busy=…ms` prueba que el tráfico libre no espera nada y el tráfico
  en cola espera con justicia.

### E4 · Welford: el medidor de dispersión

- **Qué es:** una medición continua de lo *variable* que son los
  tiempos de ida y vuelta, no solo de lo lentos en promedio.
- **Qué hace por usted:** distingue una cola real en formación de una
  sola muestra ruidosa, para que CoDel reaccione a la verdad, no al
  ruido.
- **Pruebe primero:** el mismo lanzamiento `pow-laws`: `mean=50.5
  var=841.67` iguala la respuesta exacta de manual para los números
  del 1 al 100.

### E5 · CAKE: el divisor justo

- **Qué es:** la regla que reparte su tasa permitida entre clases de
  tráfico: el primer plano recibe más, el fondo la mitad, las sondas
  de medición lo menos (100 / 50 / 12).
- **Qué hace por usted:** su charla interactiva nunca muere de hambre
  porque un trabajo de fondo está hambriento.
- **Pruebe primero:** el mismo lanzamiento `pow-laws`:
  `shares=37037/18518/4444`, el reparto exacto de 60 000 tokens entre
  tres.

### E6 · FlowQueue: las ventanas de salida

- **Qué es:** una cola donde cada flujo recibe su ventana, para que
  las peticiones cadenciadas salgan espaciadas en vez de en manada.
- **Qué hace por usted:** sin estampidas. Diez peticiones listas
  salen una por una, puntuales.
- **Pruebe primero:** `bun demo/pow-governor.mjs`: `order 12, slot
  1020` muestra dos peticiones saliendo en orden, a 20 ms una de
  otra.

### E7 · El Sobre: su propio presupuesto

- **Qué es:** su techo personal (cuántos tokens por minuto, cuánta
  ráfaga, cuánto esperar), anidado *dentro* del techo del proveedor.
  El suyo solo puede ser menor, nunca mayor.
- **Qué hace por usted:** usted declara «esto es todo lo que quiero
  gastar» y el motor le sujeta a ello. El total del proveedor sigue
  limitando la suma, pero dentro su libertad es completa.
- **Pruebe primero:** `bun demo/pow-governor.mjs`: `clamp
  10000/20000/500` muestra una petición codiciosa devuelta a su
  valla.

### E8 · El Clúster: un techo sobre muchas máquinas

- **Qué es:** un presupuesto único compartido por muchos procesos o
  servidores, para que diez máquinas no gasten cada una la tasa
  completa (el error «N × presupuesto»).
- **Qué hace por usted:** explote una flota sin multiplicar su factura
  por el número de cajas.
- **Pruebe primero:** `bun demo/pow-fleet.mjs`:
  `skew=37037/18518/4444` reparte 60 000 entre tres miembros, sin
  resto.

### E9 · El Depósito: el encaminador de relevo

- **Qué es:** una lista de servidores donde los fallidos son
  apartados por una pausa y luego readmitidos, salvo el último sano,
  que nunca sale de servicio.
- **Qué hace por usted:** un servidor muerto deja de recibir su
  tráfico en 3 fallos, y usted nunca se queda sin destino.
- **Pruebe primero:** el mismo lanzamiento `pow-fleet`: `2 holds, 3
  demotes, 4999 out, 5000 back` fija el umbral y la pausa exactos.

### E10 · El Informe: el tablero honesto

- **Qué es:** una instantánea de cada servidor más un muestreo
  Prometheus (el formato estándar que leen las herramientas de
  vigilancia).
- **Qué hace por usted:** los operadores ven lo que pasó. Y lo que
  no tiene datos se *omite*, nunca se muestra como un cero mentiroso.
- **Pruebe primero:** el mismo lanzamiento `pow-fleet`: `fresh=0
  rows` prueba que un depósito nuevo no informa nada en vez de cifras
  falsas.

### E11 · Las Latas: tres clases de tráfico

- **Qué es:** cada petición lleva una de tres etiquetas: *interactive*
  (charla de primer plano, libre de cadencia por defecto), *bulk*
  (trabajo de fondo, siempre cadenciado), *probe* (minúsculas sondas
  de medición, muchas y finas).
- **Qué hace por usted:** una palabra, la etiqueta, dispara toda la
  cadena: peso, parte, tasa, espera, ventana. Diga lo que el tráfico
  *es* y el motor lo trata en consecuencia.
- **Pruebe primero:** `bun demo/probe-tin.mjs` (controlador
  proveedor): `interactive=100/4 bulk=50/8 probe=12/16` nombra cada
  clase.

### E12 · El Adaptador de reintento: el educado segundo intento

- **Qué es:** una envoltura que reenvía una petición fallida
  exactamente en los fallos que valen un reintento (429, 500, 503,
  504, 529), esperando el doble cada vez y obedeciendo siempre la
  indicación «reintentar tras» del servidor.
- **Qué hace por usted:** los hipos pasajeros se curan solos; un `400`
  (su error) jamás se reintenta, para fallar rápido.
- **Pruebe primero:** `bun demo/pow-retry.mjs`: `3 calls, ok`
  muestra dos fallos que se vuelven una respuesta.

### E13 · Reintento de bucle: segundas oportunidades de vueltas

- **Qué es:** cuando un agente IA lleva una vuelta en varios pasos y
  un paso falla de forma reintentable, el bucle repite la vuelta
  (hasta 3 intentos).
- **Qué hace por usted:** un 429 en medio de una dura reflexión no
  tira la reflexión.
- **Pruebe primero:** el mismo lanzamiento `pow-retry`: `recovered
  after 2 calls, wall=…ms` prueba que una indicación del servidor de
  3 segundos fue honrada, no ignorada.

### E14 · Reintento de costura: segundas oportunidades de envíos

- **Qué es:** la misma idea de reintento una capa más abajo: un envío
  único que choca con 429/500/503/504/529 se recadencia y reenvía
  (hasta 2 reintentos), tras perdonar primero el presupuesto del
  intento fallido.
- **Qué hace por usted:** hasta los llamadores sin bucle tienen
  reintento de transporte. Y las capas son estrictas (el bucle
  reintenta vueltas, la costura reintenta envíos), así que el peor
  caso son 3×3 envíos cadenciados, nunca un martillo.
- **Pruebe primero:** el mismo lanzamiento `pow-retry`:
  `429-then-200 answers in 2 attempts` contra un falso servidor
  local.

### E15 · Los Errores: fallos con nombre

- **Qué es:** cada fallo lleva un nombre tipado (`429`, `tiempo
  agotado`, `conexión rechazada`…) en vez de una cadena misteriosa.
- **Qué hace por usted:** su código distingue «intente más tarde» de
  «corrija su petición» leyendo el nombre.
- **Pruebe primero:** `bun test test/caliber-errors.test.ts`
  (controlador de usuario). El 100 % del archivo de errores está
  cubierto.

### E16 · El Servicio: la puerta de la sala de máquinas

- **Qué es:** el único objeto del que cuelga todo lo demás, construido
  sobre la biblioteca Effect (promesas de lujo con superpoderes).
- **Qué hace por usted:** una puerta a la que llamar: cadencia,
  liquidación, perdón, estadísticas. Todo E1–E15 responde por ella.
- **Pruebe primero:** cada sonda de arriba llama a esta puerta; no hay
  paso separado, esa es la gracia.

## El adaptador: donde el motor toca la IA

### A1 · La costura: cada petición, regulada

- **Qué es:** una envoltura de la función ordinaria de petición web:
  cadencia primero, ventana de cola, envío, medición del viaje,
  conteo de cada rechazo.
- **Qué hace por usted:** póngala donde estaba la función desnuda y
  cada petición que la cruce queda moldeada. Nada más cambia.
- **Pruebe primero:** la primera facultad de la batería de juguete:
  `bun demo/live-collyrida.mjs` muestra el control de costura antes
  de toda llamada live.

### A2 · El modelo gobernado: el vigilante de la factura

- **Qué es:** una envoltura de un objeto modelo IA que lee la propia
  cuenta de tokens del proveedor tras cada vuelta y liquida justo
  eso.
- **Qué hace por usted:** la promesa «una factura por vuelta» (E1)
  se cumple aunque la estimación de la petición fallara. El número
  del proveedor gana, siempre.
- **Pruebe primero:** la figura de facturación. Abra
  `Caliber-User-SDK/eval/svg/13-two-ledgers.svg`: cargado == debido,
  vuelta tras vuelta.

### A3 · Las fábricas: un cliente gobernado en una línea

- **Qué es:** `createCaliberProvider` y
  `createCaliberCompatibleProvider`: deles clave y dirección, reciba
  un cliente con todo el motor unido.
- **Qué hace por usted:** el camino de diez segundos. Una
  importación, una llamada, gobernado.
- **Pruebe primero:** `bun demo/pow-retry.mjs` construye uno contra
  un falso local. Lea esas 20 líneas. Es todo el tutorial.

### A4 · El adaptador Anthropic: un segundo dialecto

- **Qué es:** la misma costura, hablando la forma de mensajes
  Anthropic en vez de la forma OpenAI.
- **Qué hace por usted:** cambie de proveedor sin cambiar de
  regulador.
- **Pruebe primero:** `bun demo/explore-5-fringe.mjs` (controlador de
  usuario). La prueba de humo lo construye y verifica su forma.
  (Aún sin vueltas live: las llamadas directas a Anthropic esperan
  un visto bueno explícito.)

### A5 · Los lectores de flujo: lectores del cable

- **Qué es:** traductores que convierten los bytes difundidos del
  proveedor (eventos enviados por el servidor) en piezas limpias de
  texto, piezas de pensamiento y motivos de fin para OpenAI,
  OpenAI-compatible y Anthropic.
- **Qué hace por usted:** la cadena de pensamiento llega entera y en
  orden (el camino OpenAI desnudo la pierde entera: 0 de 2 vueltas
  en nuestras mediciones).
- **Pruebe primero:** `bun test test/caliber-wire.test.ts`. El
  formato del cable, fijado pieza por pieza.

### A6 · El bucle gobernado: un agente con cadencia propia

- **Qué es:** un bucle de agente IA (pensar → actuar → observar,
  repetir) con el gobernador dentro: cada paso cadenciado, cada fallo
  perdonado o reintentado.
- **Qué hace por usted:** largas corridas de agente que ni martillan
  al proveedor ni mueren al primer 429.
- **Pruebe primero:** `bun demo/explore-R2-loop-reducer.mjs`. Siete
  eventos reales de bucle plegándose en estado visible.

### A7 · El adaptador LLM gobernado: el contable del bucle

- **Qué es:** la pieza dentro del bucle que cadencia antes de cada
  paso, perdona los pasos fallidos y muestrea el flujo para medir.
- **Qué hace por usted:** los pasos que nada compraron nada cuestan.
- **Pruebe primero:** `bun test
  test/caliber-governed-llm-adapter.test.ts`. Cadencia, perdón,
  muestreo, cada uno fijado.

### A8 · El reductor de charla: conversación en estado limpio

- **Qué es:** una minúscula máquina de estados que pliega un flujo de
  eventos de charla (texto, pensamiento, llamadas, fin) en un solo
  objeto de conversación ordenado.
- **Qué hace por usted:** quien muestra la charla lee un objeto, no
  una tormenta de eventos. (Probado correcto en Lean, los 20
  teoremas.)
- **Pruebe primero:** la sonda R2 de arriba termina con texto
  presente, uso exactamente 10 entrados / 20 salidos, estado
  inactivo-y-terminado.

### A9 · MCP por stdio: herramientas en su máquina

- **Qué es:** un cliente del Protocolo de Contexto de Modelo que
  habla con servidores de herramientas por la entrada/salida
  estándar (la forma clásica en que los programas se hablan).
- **Qué hace por usted:** su agente puede llamar herramientas locales. Y el cliente ignora las líneas basura, aunque sean 50 en mitad
  de una conversación.
- **Pruebe primero:** `bun demo/pow-mcp.mjs`: `call(20,22)=42` a
  través de ruido deliberado.

### A10 · MCP por HTTP: herramientas en la red

- **Qué es:** el mismo protocolo en peticiones web, con sesiones: el
  servidor entrega un identificador de sesión, el cliente lo porta,
  las rotaciones se adoptan exactas.
- **Qué hace por usted:** herramientas remotas. Y si el servidor
  olvida su sesión, el cliente reconecta una vez y repite una vez,
  luego responde o se lo dice honestamente. (Probado en Lean, 11
  teoremas.)
- **Pruebe primero:** el mismo lanzamiento `pow-mcp`: `404 once →
  recovered 39+3=42`.

### A11 · JSON-RPC: el sobre bajo MCP

- **Qué es:** el formato de mensajes en que MCP está escrito: cada
  mensaje tiene identificador, método y parámetros; las respuestas
  casan por identificador.
- **Qué hace por usted:** nada directo. Es el papel en que las
  cartas están escritas. Se cubre aquí para que la visita esté
  completa.
- **Pruebe primero:** `bun test test/caliber-mcp.test.ts`, la
  sección `JsonRpcClient`.

### A12 · El puente MCP: herramientas servidor como herramientas

- **Qué es:** la juntura de los dos mundos: descubre las herramientas
  de un servidor MCP y presenta cada una como simple herramienta de
  agente con nombre, descripción y botón `ejecutar`.
- **Qué hace por usted:** apunte a un servidor de herramientas,
  reciba herramientas usables. Sin código pegamento.
- **Pruebe primero:** el mismo lanzamiento `pow-mcp`: `discovered
  toy_add, executed 40+2=42` de punta a punta.

## Los subsistemas: las trastiendas del motor

Estos diez hacen el trabajo silencioso. Cada uno está probado,
varios están probados en Lean, y ninguno necesita su atención hasta
que la necesite.

### S1 · Configuración de agente y permisos: quién puede qué

- **Qué es:** identidades de agente más un sistema de permisos
  (coincidencias exactas y comodines) que decide qué agente puede
  llamar qué herramienta.
- **Qué hace por usted:** muchos agentes, un perchero de
  herramientas, ningún accidente.
- **Pruebe primero:** `bun test test/caliber-agent.test.ts`.

### S2 · Contexto: hacer caber el pasado en la ventana

- **Qué es:** constructores, compactadores, estimadores y podadores
  que miden el texto de conversación y lo prensan para que quepa en
  los límites del modelo.
- **Qué hace por usted:** las sesiones largas no explotan. El pasado
  se comprime por medida, no se pica por pánico.
- **Pruebe primero:** `bun test test/caliber-estimator.test.ts`.

### S3 · Ganchos: hilos trampa en eventos

- **Qué es:** pequeñas funciones que disparan cuando pasan cosas
  (una herramienta llamada, una vuelta terminada) y pueden
  permitirlas, modificarlas o detenerlas.
- **Qué hace por usted:** pretiles que escribe una vez y olvida.
- **Pruebe primero:** `bun test test/caliber-hook.test.ts`.

### S4 · Flujo y tipos LLM: las formas de las respuestas

- **Qué es:** el vocabulario compartido de «cómo se ve una respuesta
  de IA» (piezas de texto, piezas de pensamiento, conteos de uso).
- **Qué hace por usted:** cada adaptador habla la misma lengua de
  respuesta, así que cambiar de proveedor jamás reescribe su código.
- **Pruebe primero:** corre dentro de cada evaluación difundida.
  Nada separado que probar, esa es la gracia.

### S5 · Memoria: lo que el agente retiene

- **Qué es:** almacenes (archivos o Postgres) más búsqueda por
  relevancia, para que un agente archive recuerdos y halle el justo
  después.
- **Qué hace por usted:** el dato duramente ganado ayer es la
  búsqueda de una línea de hoy.
- **Pruebe primero:** `bun test test/caliber-memory.test.ts`.

### S6 · Esquema: la forma de las formas

- **Qué es:** solo definiciones de tipos. Ningún comportamiento, nada
  que lanzar.
- **Qué hace por usted:** el resto del código acuerda cómo se ve una
  cosa. Listado para que la visita nada omita.

### S7 · Talentos: saber qué don conviene

- **Qué es:** un detector que aparea una tarea con el talento justo,
  y un registro que guarda todos los talentos.
- **Qué hace por usted:** el agente elige el talento justo para el
  trabajo en vez de un martillo para cada clavo.
- **Pruebe primero:** `bun test test/caliber-skill.test.ts`.

### S8 · Almacenamiento: herramientas con memoria propia

- **Qué es:** herramientas de archivos y tareas sobre
  almacenamiento real, más migración de recuerdos viejos a las
  formas nuevas.
- **Qué hace por usted:** los resultados de herramientas persisten y
  sobreviven actualizaciones.
- **Pruebe primero:** `bun test test/caliber-storage.test.ts`.

### S9 · Herramientas: el perchero donde todo cuelga

- **Qué es:** el ejecutor que lanza herramientas, el registro que las
  lista, y los middleware (permisos, listas blancas) que las
  guardan.
- **Qué hace por usted:** un solo perchero seguro: registre una
  herramienta una vez, llámela desde donde sea, guardada en todos
  lados.
- **Pruebe primero:** `bun test test/caliber-tool.test.ts
  test/caliber-middleware.test.ts`.

### S10 · Las piezas del bucle: pensar, actuar, verificar

- **Qué es:** el bucle de agente partido en fases nombradas: pensar,
  reunir, ejecutar, verificar, más el estado que comparten.
- **Qué hace por usted:** cada fase probada por separado en Lean
  (núcleo, estado, pasos), así que todo el bucle se sostiene en
  partes verificadas.
- **Pruebe primero:** `bun test test/caliber-loop.test.ts`.

## Lo que este archivo no cubre (a propósito)

- **Las pruebas mismas**: 556 teoremas sobre 38 raíces, con recibo.
  Empiece en `Caliber-Provider-SDK/proofs/METHOD.md`, luego lea los
  archivos Lean que citan las filas del registro. Este Noob le dice
  lo que cada facultad *hace*; las pruebas le dicen que lo *debe*.
- **El argumento del dinero**: por qué el moldeado ahorra dinero de
  verdad. Esa es la historia del README principal (el marco del Banco
  Midas), y este archivo se niega a comprimirla en un párrafo.
- **El ajuste de producción**: los siete valores de configuración y
  sus derivaciones viven en `TUNING_DERIVATION` (`types.ts`) con una
  derivación por campo. No copie nada a ciegas.

## Sorpresas (las visitadas)

Esta traducción porta el juego compartido de figuras (13 + 7 SVG,
cada uno regenerable desde su comando impreso). Y en algún lugar de
este depósito un banco cuenta futuros que usted nunca firmó. Las
sorpresas ocultas no se listan aquí. Feliz cacería.

---
*Máster inglés · fidelidad: números congelados · código congelado ·
advertencias exactas · lema y sorpresas libres · traducido una vez
por habla bajo estas reglas.*
