<!--
SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>

SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2
-->

# Caliber README-Noob (español latinoamericano)

*Translation of [README-Noob.md](README-Noob.md). The numbers on this page were re-measured 2026-12-25; where this page and the English guide disagree, the English guide is canonical.*

![Caliber cover](cover/svg/caliber-cover.svg)

*Lema: « El que tiene el timón no le teme a la tormenta. »*

**Para personas sin ningún conocimiento de SDK ni adaptadores.** Si
las palabras «SDK», «adaptador», «cadencia» o «congestión» no te dicen
nada, empieza aquí. En corto: **Caliber es un regulador del tráfico
de IA.** Cuando tus programas hablan con una IA, Caliber decide a qué
velocidad, en qué cantidad y en qué orden. Para que nunca te
rechacen, nunca pagues reintentos y nunca tengas que vigilar un
medidor.

> Reglas de fidelidad (valen en cada traducción): los **números**
> medidos quedan idénticos; los **comandos y el código** quedan
> idénticos byte por byte; las **advertencias** conservan su sentido
> exacto; el lema y las sorpresas pueden recrearse libremente.

## La visita guiada: de cero a regulado en diez minutos

Solo necesitas Bun (el lanzador de JavaScript), nada más. Cada paso de
abajo es un comando; cada uno imprime una línea que termina en `OK`
cuando sale bien.

**Paso 0. Entrar al controlador de usuario.**

```bash
cd collyrida/Caliber-User-SDK
```

**Paso 1. Probar que el motor funciona (sin claves, sin red).**

```bash
bun demo/live-collyrida.mjs
```

Esto lanza la batería de juguete: ocho facultades, cada una checada
contra una respuesta conocida de antemano. Espera `DUMMY-TOY-OK
faculties=8`. Nada sale de tu máquina. El «proveedor» es de mentiras.

**Paso 2. Correr todas las suites de pruebas (todavía sin conexión).**

```bash
bun test
```

Espera `810 pass / 0 fail`. Luego el controlador proveedor:

```bash
cd ../Caliber-Provider-SDK && bun test
```

Espera `128 pass / 0 fail`.

**Paso 3. Correr la batería de pruebas de trabajo (sin conexión).**

```bash
for p in pow-governor pow-laws pow-fleet pow-retry pow-mcp probe-tin; do bun demo/$p.mjs; done
```

Seis corridas, seis líneas `OK`. Cada una ejercita una facultad real
contra la versión publicada: el gobernador, las leyes, la flota, los
reintentos, MCP y las clases de tráfico. Los registros crudos de una
corrida verde viven en `collyrida/docs/pow/`, para comparar línea por
línea.

**Paso 4. Dar una vuelta real (necesita el carril `cpa-gui`).**

```bash
bun demo/live-collyrida.mjs
```

Con una clave live, esto pega dos vueltas reales tras los juguetes e
imprime `DUMMY-LIVE-OK turns=2`: la factura medida iguala la factura
mandada por el proveedor, dos veces.

**Paso 5. Visitar cada facultad una vez.** El resto de este archivo
es la visita: un triple por facultad: qué es, qué hace por ti y lo
primero que probar. Lee de arriba abajo, o salta a lo que se rompió.

## El motor, facultad por facultad

### E1 · El Gobernador: el guardián de la factura

- **Qué es:** la parte que cuenta tus tokens y decide cuánto espera
  cada petición antes de salir.
- **Qué hace por ti:** una factura por vuelta, igual a la cuenta del
  proveedor. Nunca doble, nunca más en silencio.
- **Prueba primero:** `bun demo/pow-governor.mjs`. Mira cómo
  `charged=604` iguala una factura conocida de 604, exactamente.

### E2 · YeahLaw: la ventana que respira

- **Qué es:** una regla que abre una «ventana» (cuánto puedes mandar)
  cuando el camino está libre y la cierra cuando se llena.
- **Qué hace por ti:** rápido si libre y lento si denso,
  automático, sin botón que aprender.
- **Prueba primero:** `bun demo/pow-laws.mjs`: `clean=16
  afterLoss=…` muestra la ventana que se cae ante el problema y
  aguanta sus límites.

### E3 · CoDel: el vigilante de la fila

- **Qué es:** un sensor que nota cuándo las peticiones empiezan a
  hacer fila y mete una esperita *antes* de que la fila se forme.
- **Qué hace por ti:** el proveedor nunca llega al punto de rechazo,
  porque frenaste un paso antes.
- **Prueba primero:** la misma corrida `pow-laws`: `clean=0ms
  busy=…ms` prueba que el tráfico libre no espera nada y el tráfico
  en fila espera justo.

### E4 · Welford: el medidor de dispersión

- **Qué es:** una medición continua de lo *variables* que son los
  tiempos de ida y vuelta, no solo de lo lentos en promedio.
- **Qué hace por ti:** separa una fila de verdad en formación de una
  muestra ruidosa sola, para que CoDel reaccione a la verdad, no al
  ruido.
- **Prueba primero:** la misma corrida `pow-laws`: `mean=50.5
  var=841.67` iguala la respuesta exacta de libro para los números
  del 1 al 100.

### E5 · CAKE: el divisor justo

- **Qué es:** la regla que reparte tu tasa permitida entre clases de
  tráfico: el primer plano recibe más, el fondo la mitad, las sondas
  de medición lo menos (100 / 50 / 12).
- **Qué hace por ti:** tu charla interactiva nunca se muere de hambre
  porque un trabajo de fondo anda hambriento.
- **Prueba primero:** la misma corrida `pow-laws`:
  `shares=37037/18518/4444`, el reparto exacto de 60 000 tokens entre
  tres.

### E6 · FlowQueue: las ventanas de salida

- **Qué es:** una fila donde cada flujo agarra su ventana, para que
  los pedidos cadenciados salgan espaciados en vez de en bola.
- **Qué hace por ti:** sin estampidas. Diez pedidos listos salen uno
  por uno, puntuales.
- **Prueba primero:** `bun demo/pow-governor.mjs`: `order 12, slot
  1020` muestra dos pedidos saliendo en orden, a 20 ms uno del otro.

### E7 · El Sobre: tu propio presupuesto

- **Qué es:** tu techo personal (cuántos tokens por minuto, cuánta
  ráfaga, cuánto esperar), anidado *dentro* del techo del proveedor.
  El tuyo solo puede ser menor, nunca mayor.
- **Qué hace por ti:** declaras «esto es todo lo que quiero gastar» y
  el motor te lo cobra. El total del proveedor sigue limitando la
  suma, pero adentro tu libertad es completa.
- **Prueba primero:** `bun demo/pow-governor.mjs`: `clamp
  10000/20000/500` muestra un pedido codicioso devuelto a tu cerca.

### E8 · El Clúster: un techo sobre muchas máquinas

- **Qué es:** un presupuesto único repartido entre muchos procesos o
  servidores, para que diez máquinas no gasten cada una la tasa
  completa (el error «N × presupuesto»).
- **Qué hace por ti:** opera una flota sin multiplicar tu factura por
  el número de cajas.
- **Prueba primero:** `bun demo/pow-fleet.mjs`:
  `skew=37037/18518/4444` reparte 60 000 entre tres miembros, sin
  sobrante.

### E9 · La Reserva: el desviador de relevo

- **Qué es:** una lista de servidores donde los fallidos salen por un
  descanso y luego vuelven, salvo el último sano, que nunca sale de
  servicio.
- **Qué hace por ti:** un servidor muerto deja de recibir tu tráfico
  en 3 fallos, y nunca te quedas sin destino.
- **Prueba primero:** la misma corrida `pow-fleet`: `2 holds, 3
  demotes, 4999 out, 5000 back` clava el umbral y el descanso exactos.

### E10 · El Informe: el tablero honesto

- **Qué es:** una foto de cada servidor más un muestreo Prometheus
  (el formato estándar que leen las herramientas de vigilancia).
- **Qué hace por ti:** los operadores ven lo que pasó. Y lo que no
  tiene datos se *omite*, nunca se muestra como un cero mentiroso.
- **Prueba primero:** la misma corrida `pow-fleet`: `fresh=0 rows`
  prueba que una reserva nueva no informa nada en vez de cifras
  falsas.

### E11 · Las Latas: tres clases de tráfico

- **Qué es:** cada petición lleva una de tres etiquetas: *interactive*
  (charla de primer plano, libre de cadencia por defecto), *bulk*
  (chamba de fondo, siempre cadenciada), *probe* (sonditas de
  medición, muchas y finas).
- **Qué hace por ti:** una palabra, la etiqueta, dispara toda la
  cadena: peso, parte, tasa, espera, ventana. Di lo que el tráfico
  *es* y el motor lo trata en consecuencia.
- **Prueba primero:** `bun demo/probe-tin.mjs` (controlador
  proveedor): `interactive=100/4 bulk=50/8 probe=12/16` nombra cada
  clase.

### E12 · El Adaptador de reintento: el amable segundo intento

- **Qué es:** una envoltura que reenvía un pedido fallido exactamente
  en las fallas que valen un reintento (429, 500, 503, 504, 529),
  esperando el doble cada vez y obedeciendo siempre la indicación
  «reintentar tras» del servidor.
- **Qué hace por ti:** los hipos pasajeros se curan solos; un `400`
  (tu error) jamás se reintenta, para fallar rápido.
- **Prueba primero:** `bun demo/pow-retry.mjs`: `3 calls, ok` muestra
  dos fallas que se vuelven una respuesta.

### E13 · Reintento de ciclo: segundas oportunidades completas

- **Qué es:** cuando un agente IA lleva una vuelta en varios pasos y
  un paso falla de forma reintentable, el ciclo repite la vuelta
  (hasta 3 intentos).
- **Qué hace por ti:** un 429 a media reflexión dura no tira la
  reflexión.
- **Prueba primero:** la misma corrida `pow-retry`: `recovered after
  2 calls, wall=…ms` prueba que una indicación del servidor de 3
  segundos se honró, no se ignoró.

### E14 · Reintento de costura: segundas oportunidades de envíos

- **Qué es:** la misma idea de reintento una capa más abajo: un envío
  solo que choca con 429/500/503/504/529 se recadencia y reenvía
  (hasta 2 reintentos), tras perdonar primero el presupuesto del
  intento fallido.
- **Qué hace por ti:** hasta quien llama sin ciclo tiene reintento de
  transporte. Y las capas son estrictas (el ciclo reintenta vueltas,
  la costura reintenta envíos), así que el peor caso son 3×3 envíos
  cadenciados, nunca un martillo.
- **Prueba primero:** la misma corrida `pow-retry`: `429-then-200
  answers in 2 attempts` contra un falso servidor local.

### E15 · Los Errores: fallas con nombre

- **Qué es:** cada falla lleva un nombre tipado (`429`, `tiempo
  agotado`, `conexión rechazada`…) en vez de una cadena misteriosa.
- **Qué hace por ti:** tu código distingue «intenta más tarde» de
  «arregla tu pedido» leyendo el nombre.
- **Prueba primero:** `bun test test/caliber-errors.test.ts`
  (controlador de usuario). El 100% del archivo de errores cubierto.

### E16 · El Servicio: la puerta del cuarto de máquinas

- **Qué es:** el único objeto del que cuelga todo lo demás, construido
  sobre la biblioteca Effect (promesas de lujo con superpoderes).
- **Qué hace por ti:** una puerta a la que tocar: cadencia,
  liquidación, perdón, estadísticas. Todo E1–E15 responde por ella.
- **Prueba primero:** cada sonda de arriba toca esta puerta; no hay
  paso separado, esa es la gracia.

## El adaptador: donde el motor toca la IA

### A1 · La costura: cada pedido, regulado

- **Qué es:** una envoltura de la función común de pedido web:
  cadencia primero, ventana de fila, envío, medición del viaje,
  conteo de cada rechazo.
- **Qué hace por ti:** ponla donde estaba la función pelada y cada
  pedido que la cruce sale moldeado. Nada más cambia.
- **Prueba primero:** la primera facultad de la batería de juguete:
  `bun demo/live-collyrida.mjs` muestra el control de costura antes
  de toda llamada live.

### A2 · El modelo gobernado: el vigilante de la factura

- **Qué es:** una envoltura de un objeto modelo IA que lee la propia
  cuenta de tokens del proveedor tras cada vuelta y liquida justo
  eso.
- **Qué hace por ti:** la promesa «una factura por vuelta» (E1) se
  cumple aunque la estimación del pedido fallara. El número del
  proveedor gana, siempre.
- **Prueba primero:** la figura de facturación. Abre
  `Caliber-User-SDK/eval/svg/13-two-ledgers.svg`: cobrado == debido,
  vuelta tras vuelta.

### A3 · Las fábricas: un cliente gobernado en una línea

- **Qué es:** `createCaliberProvider` y
  `createCaliberCompatibleProvider`: dales clave y dirección, recibe
  un cliente con todo el motor pegado.
- **Qué hace por ti:** el camino de diez segundos. Una importación,
  una llamada, gobernado.
- **Prueba primero:** `bun demo/pow-retry.mjs` arma uno contra un
  falso local. Lee esas 20 líneas. Es todo el tutorial.

### A4 · El adaptador Anthropic: un segundo dialecto

- **Qué es:** la misma costura, hablando la forma de mensajes
  Anthropic en vez de la forma OpenAI.
- **Qué hace por ti:** cambia de proveedor sin cambiar de regulador.
- **Prueba primero:** `bun demo/explore-5-fringe.mjs` (controlador de
  usuario). La prueba de humo lo arma y checa su forma. (Aún sin
  vueltas live: las llamadas directas a Anthropic esperan un visto
  bueno explícito.)

### A5 · Los lectores de flujo: lectores del cable

- **Qué es:** traductores que convierten los bytes transmitidos del
  proveedor (eventos mandados por el servidor) en piezas limpias de
  texto, piezas de pensamiento y motivos de fin para OpenAI,
  OpenAI-compatible y Anthropic.
- **Qué hace por ti:** la cadena de pensamiento llega entera y en
  orden (la ruta OpenAI pelada la pierde entera: 0 vueltas en 2
  en nuestras mediciones).
- **Prueba primero:** `bun test test/caliber-wire.test.ts`. El
  formato del cable, clavado pieza por pieza.

### A6 · El ciclo gobernado: un agente con cadencia propia

- **Qué es:** un ciclo de agente IA (pensar → actuar → observar,
  repetir) con el gobernador dentro: cada paso cadenciado, cada falla
  perdonada o reintentada.
- **Qué hace por ti:** largas corridas de agente que ni martillan al
  proveedor ni mueren al primer 429.
- **Prueba primero:** `bun demo/explore-R2-loop-reducer.mjs`. Siete
  eventos reales de ciclo doblándose en estado visible.

### A7 · El adaptador LLM gobernado: el contador del ciclo

- **Qué es:** la pieza dentro del ciclo que cadencia antes de cada
  paso, perdona los pasos fallidos y prueba el flujo para medir.
- **Qué hace por ti:** los pasos que nada compraron nada cuestan.
- **Prueba primero:** `bun test
  test/caliber-governed-llm-adapter.test.ts`. Cadencia, perdón,
  prueba, cada uno clavado.

### A8 · El reductor de charla: conversación en estado limpio

- **Qué es:** una maquinita de estados que dobla un flujo de eventos
  de charla (texto, pensamiento, llamadas, fin) en un solo objeto de
  conversación ordenado.
- **Qué hace por ti:** quien muestra la charla lee un objeto, no una
  tormenta de eventos. (Probado correcto en Lean, los 20 teoremas.)
- **Prueba primero:** la sonda R2 de arriba termina con texto
  presente, uso exactamente 10 entrados / 20 salidos, estado
  quieto-y-terminado.

### A9 · MCP por stdio: herramientas en tu máquina

- **Qué es:** un cliente del Protocolo de Contexto de Modelo que
  habla con servidores de herramientas por la entrada/salida estándar
  (la forma clásica en que los programas se hablan).
- **Qué hace por ti:** tu agente puede llamar herramientas locales.
  Y el cliente ignora las líneas basura, aunque sean 50 a media
  conversación.
- **Prueba primero:** `bun demo/pow-mcp.mjs`: `call(20,22)=42` a
  través de ruido a propósito.

### A10 · MCP por HTTP: herramientas en la red

- **Qué es:** el mismo protocolo en pedidos web, con sesiones: el
  servidor entrega un identificador de sesión, el cliente lo carga,
  las rotaciones se adoptan exactas.
- **Qué hace por ti:** herramientas remotas. Y si el servidor olvida
  tu sesión, el cliente reconecta una vez y repite una vez, luego
  responde o te lo dice honestamente. (Probado en Lean, 11 teoremas.)
- **Prueba primero:** la misma corrida `pow-mcp`: `404 once →
  recovered 39+3=42`.

### A11 · JSON-RPC: el sobre bajo MCP

- **Qué es:** el formato de mensajes en que MCP está escrito: cada
  mensaje trae identificador, método y parámetros; las respuestas
  casan por identificador.
- **Qué hace por ti:** nada directo. Es el papel en que las cartas
  están escritas. Se cubre aquí para que la visita quede completa.
- **Prueba primero:** `bun test test/caliber-mcp.test.ts`, la
  sección `JsonRpcClient`.

### A12 · El puente MCP: herramientas servidor como herramientas

- **Qué es:** la juntura de los dos mundos: descubre las herramientas
  de un servidor MCP y presenta cada una como simple herramienta de
  agente con nombre, descripción y botón `ejecutar`.
- **Qué hace por ti:** apunta a un servidor de herramientas, recibe
  herramientas usables. Sin código pegamento.
- **Prueba primero:** la misma corrida `pow-mcp`: `discovered
  toy_add, executed 40+2=42` de punta a punta.

## Los subsistemas: las trastiendas del motor

Estos diez hacen la chamba silenciosa. Cada uno está probado, varios
están probados en Lean, y ninguno necesita tu atención hasta que la
necesite.

### S1 · Config de agente y permisos: quién puede qué

- **Qué es:** identidades de agente más un sistema de permisos
  (coincidencias exactas y comodines) que decide qué agente puede
  llamar qué herramienta.
- **Qué hace por ti:** muchos agentes, un perchero de herramientas,
  ningún accidente.
- **Prueba primero:** `bun test test/caliber-agent.test.ts`.

### S2 · Contexto: hacer caber el pasado en la ventana

- **Qué es:** constructores, compactadores, estimadores y podadores
  que miden el texto de conversación y lo aprietan para que quepa en
  los límites del modelo.
- **Qué hace por ti:** las sesiones largas no truenan. El pasado se
  comprime por medida, no se pica por pánico.
- **Prueba primero:** `bun test test/caliber-estimator.test.ts`.

### S3 · Ganchos: hilos trampa en eventos

- **Qué es:** funcioncitas que disparan cuando pasan cosas (una
  herramienta llamada, una vuelta terminada) y pueden permitirlas,
  cambiarlas o pararlas.
- **Qué hace por ti:** pretiles que escribes una vez y olvidas.
- **Prueba primero:** `bun test test/caliber-hook.test.ts`.

### S4 · Flujo y tipos LLM: las formas de las respuestas

- **Qué es:** el vocabulario compartido de «cómo se ve una respuesta
  de IA» (piezas de texto, piezas de pensamiento, conteos de uso).
- **Qué hace por ti:** cada adaptador habla la misma lengua de
  respuesta, así que cambiar de proveedor jamás reescribe tu código.
- **Prueba primero:** corre dentro de cada evaluación transmitida.
  Nada separado que probar, esa es la gracia.

### S5 · Memoria: lo que el agente guarda

- **Qué es:** almacenes (archivos o Postgres) más búsqueda por
  relevancia, para que un agente archive recuerdos y halle el justo
  después.
- **Qué hace por ti:** el dato bien ganado ayer es la búsqueda de una
  línea de hoy.
- **Prueba primero:** `bun test test/caliber-memory.test.ts`.

### S6 · Esquema: la forma de las formas

- **Qué es:** puras definiciones de tipos. Ningún comportamiento, nada
  que correr.
- **Qué hace por ti:** el resto del código acuerda cómo se ve una
  cosa. Listado para que la visita nada omita.

### S7 · Talentos: saber qué don conviene

- **Qué es:** un detector que aparea una tarea con el talento justo, y
  un registro que guarda todos los talentos.
- **Qué hace por ti:** el agente elige el talento justo para la chamba
  en vez de un martillo para cada clavo.
- **Prueba primero:** `bun test test/caliber-skill.test.ts`.

### S8 · Almacenamiento: herramientas con memoria propia

- **Qué es:** herramientas de archivos y tareas sobre
  almacenamiento de verdad, más migración de recuerdos viejos a las
  formas nuevas.
- **Qué hace por ti:** los resultados de herramientas persisten y
  sobreviven actualizaciones.
- **Prueba primero:** `bun test test/caliber-storage.test.ts`.

### S9 · Herramientas: el perchero donde todo cuelga

- **Qué es:** el ejecutor que lanza herramientas, el registro que las
  lista, y los middleware (permisos, listas blancas) que las cuidan.
- **Qué hace por ti:** un perchero solo y seguro: registra una
  herramienta una vez, llámala desde donde sea, cuidada en todos
  lados.
- **Prueba primero:** `bun test test/caliber-tool.test.ts
  test/caliber-middleware.test.ts`.

### S10 · Las piezas del ciclo: pensar, actuar, checar

- **Qué es:** el ciclo de agente partido en fases nombradas: pensar,
  juntar, ejecutar, checar, más el estado que comparten.
- **Qué hace por ti:** cada fase probada por separado en Lean
  (núcleo, estado, pasos), así que todo el ciclo se sostiene en
  partes verificadas.
- **Prueba primero:** `bun test test/caliber-loop.test.ts`.

## Lo que este archivo no cubre (a propósito)

- **Las pruebas mismas**: 556 teoremas sobre 38 raíces, con recibo.
  Empieza en `Caliber-Provider-SDK/proofs/METHOD.md`, luego lee los
  archivos Lean que citan las filas del registro. Este Noob te dice
  lo que cada facultad *hace*; las pruebas te dicen que lo *debe*.
- **El argumento del dinero**: por qué el moldeado ahorra dinero de
  verdad. Esa es la historia del README principal (el marco del Banco
  Midas), y este archivo se niega a exprimirla en un párrafo.
- **El ajuste de producción**: los siete valores de configuración y
  sus derivaciones viven en `TUNING_DERIVATION` (`types.ts`) con una
  derivación por campo. No copies nada a ciegas.

## Sorpresas (las visitadas)

Esta traducción porta el juego compartido de figuras (13 + 7 SVG,
cada uno regenerable desde su comando impreso). Y en algún lugar de
este depósito un banco cuenta futuros que nunca firmaste. Las
sorpresas ocultas no se listan aquí. Buena cacería.

---
*Máster inglés · fidelidad: números congelados · código congelado ·
avisos exactos · lema y sorpresas libres · traducido una vez por habla
bajo estas reglas.*
