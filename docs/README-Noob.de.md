<!--
SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>

SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2
-->

# Caliber README-Noob (Deutsch)

*Translation of [README-Noob.md](README-Noob.md). The numbers on this page were re-measured 2026-12-25; where this page and the English guide disagree, the English guide is canonical.*

![Caliber cover](cover/svg/caliber-cover.svg)

*Leitspruch: « Wer das Steuer hält, zahlt den Sturm nicht. »*

**Für Menschen ganz ohne SDK- oder Adapterwissen.** Wenn Ihnen die
Wörter „SDK", „Adapter", „Taktung" oder „Überlast" nichts sagen,
beginnen Sie hier. Kurz gesagt: **Caliber ist ein Regler für
KI-Verkehr.** Wenn Ihre Programme mit einer KI sprechen, entscheidet
Caliber, wie schnell, wie viel und in welcher Reihenfolge. Damit Sie
nie abgewiesen werden, nie für Wiederholungen zahlen und nie eine Uhr
beobachten müssen.

> Treueregeln (gelten in jeder Übersetzung): Gemessene **Zahlen**
> bleiben identisch; **Befehle und Code** bleiben byte-identisch;
> **Warnungen** behalten exakt ihre Bedeutung; Leitspruch und
> Überraschungen dürfen frei neu geschaffen werden.

## Die Führung: in zehn Minuten von null zu geregelt

Sie brauchen Bun (den JavaScript-Starter), sonst nichts. Jeder Schritt
unten ist ein Befehl; jeder gibt eine Zeile aus, die bei Erfolg auf
`OK` endet.

**Schritt 0. In den Benutzertreiber wechseln.**

```bash
cd collyrida/Caliber-User-SDK
```

**Schritt 1. Beweisen, dass die Maschine läuft (keine Schlüssel, kein
Netz).**

```bash
bun demo/live-collyrida.mjs
```

Dies startet die Spielzeugbatterie: acht Fähigkeiten, jede gegen eine
vorher bekannte Antwort geprüft. Erwarten Sie `DUMMY-TOY-OK
faculties=8`. Nichts verlässt Ihre Maschine. Der „Anbieter" ist
nicht echt.

**Schritt 2. Alle Testsuiten starten (weiter offline).**

```bash
bun test
```

Erwarten Sie `810 pass / 0 fail`. Dann der Anbietertreiber:

```bash
cd ../Caliber-Provider-SDK && bun test
```

Erwarten Sie `128 pass / 0 fail`.

**Schritt 3. Die Anbieter-Arbeitsnachweis-Batterie starten (offline).**

```bash
for p in pow-governor pow-laws pow-fleet pow-retry pow-mcp probe-tin; do bun demo/$p.mjs; done
```

Sechs Läufe, sechs `OK`-Zeilen. Jeder übt eine echte Fähigkeit gegen
die ausgelieferte Bauform: den Gouverneur, die Gesetze, die Flotte,
Wiederholungen, MCP und die Verkehrsklassen. Rohprotokolle eines
grünen Laufs liegen in `collyrida/docs/pow/`, zum Vergleich Zeile für
Zeile.

**Schritt 4. Eine echte Runde drehen (braucht die `cpa-gui`-Spur).**

```bash
bun demo/live-collyrida.mjs
```

Mit einem Live-Schlüssel hängt dies zwei echte Runden an die
Spielzeuge an und gibt `DUMMY-LIVE-OK turns=2` aus: Die gemessene
Rechnung gleicht der vom Anbieter gesendeten, zweimal.

**Schritt 5. Jede Fähigkeit einmal besuchen.** Der Rest dieser Datei
ist die Führung: ein Tripel pro Fähigkeit: was es ist, was es für Sie
tut und das Erste zum Ausprobieren. Lesen Sie von oben nach unten,
oder springen Sie zu dem, was kaputtging.

## Die Maschine, Fähigkeit für Fähigkeit

### E1 · Der Gouverneur: der Hüter der Rechnung

- **Was es ist:** Der Teil, der Ihre Token zählt und entscheidet, wie
  lange jede Anfrage wartet, bevor sie losgeht.
- **Was es für Sie tut:** Sie erhalten eine Rechnung pro Runde, die
  der Zählung des Anbieters gleicht. Nie doppelt, nie heimlich mehr.
- **Probieren Sie zuerst:** `bun demo/pow-governor.mjs`. Sehen Sie,
  wie `charged=604` einer bekannten Rechnung von 604 exakt gleicht.

### E2 · YeahLaw: das Fenster, das atmet

- **Was es ist:** Eine Regel, die ein „Fenster" (wie viel Sie senden
  dürfen) öffnet, wenn die Straße frei ist, und verengt, wenn sie
  voll wird.
- **Was es für Sie tut:** Schnell wenn frei und langsam wenn dicht,
  automatisch, ohne einen Knopf zu lernen.
- **Probieren Sie zuerst:** `bun demo/pow-laws.mjs`: `clean=16
  afterLoss=…` zeigt das Fenster, das bei Ärger zusammenfällt und
  seine Grenzen hält.

### E3 · CoDel: der Schlangenwächter

- **Was es ist:** Ein Fühler, der merkt, wenn Anfragen Schlange
  stehen, und eine kleine Wartezeit einfügt, *bevor* sich die Schlange
  bildet.
- **Was es für Sie tut:** Der Anbieter erreicht nie den Punkt der
  Abweisung, weil Sie einen Schritt früher langsamer wurden.
- **Probieren Sie zuerst:** Derselbe `pow-laws`-Lauf: `clean=0ms
  busy=…ms` beweist: freier Verkehr wartet nichts, Schlangenverkehr
  wartet fair.

### E4 · Welford: der Streuungsmesser

- **Was es ist:** Eine laufende Messung, wie *schwankend* die
  Umlaufzeiten sind, nicht nur wie langsam im Schnitt.
- **Was es für Sie tut:** Unterscheidet eine echte Schlange im Aufbau
  von einer einzigen verrauschten Probe, damit CoDel auf Wahrheit
  reagiert, nicht auf Rauschen.
- **Probieren Sie zuerst:** Derselbe `pow-laws`-Lauf: `mean=50.5
  var=841.67` gleicht der exakten Lehrbuchantwort für die Zahlen 1
  bis 100.

### E5 · CAKE: der gerechte Teiler

- **Was es ist:** Die Regel, die Ihre erlaubte Rate auf
  Verkehrsklassen teilt: Vordergrund bekommt am meisten, Hintergrund
  die Hälfte, Messsonden am wenigsten (100 / 50 / 12).
- **Was es für Sie tut:** Ihr interaktiver Chat verhungert nie, weil
  eine Hintergrundarbeit hungrig ist.
- **Probieren Sie zuerst:** Derselbe `pow-laws`-Lauf:
  `shares=37037/18518/4444`, die exakte Teilung von 60 000 Token zu
  dritt.

### E6 · FlowQueue: die Startfenster

- **Was es ist:** Eine Warteschlange, in der jeder Fluss sein Fenster
  erhält, damit getaktete Anfragen verteilt losgehen statt im Rudel.
- **Was es für Sie tut:** Keine donnernde Herde. Zehn bereite
  Anfragen gehen eine nach der anderen, pünktlich.
- **Probieren Sie zuerst:** `bun demo/pow-governor.mjs`: `order 12,
  slot 1020` zeigt zwei Anfragen, die in Ordnung losgehen, 20 ms
  auseinander.

### E7 · Der Umschlag: Ihr eigenes Budget

- **Was es ist:** Ihre persönliche Obergrenze (wie viele Token pro
  Minute, wie viel Spitze, wie lange Sie warten), eingebettet *in*
  die Obergrenze des Anbieters. Ihre kann nur kleiner sein, nie
  größer.
- **Was es für Sie tut:** Sie erklären „das ist alles, was ich
  ausgeben will", und die Maschine hält Sie daran. Die Summe des
  Anbieters begrenzt weiter alles, aber darin ist Ihre Freiheit
  vollständig.
- **Probieren Sie zuerst:** `bun demo/pow-governor.mjs`: `clamp
  10000/20000/500` zeigt eine gierige Anfrage, die in ihren Zaun
  zurückgeholt wird.

### E8 · Das Cluster: eine Decke über vielen Maschinen

- **Was es ist:** Ein Budget, das sich viele Prozesse oder Server
  teilen, damit zehn Maschinen nicht jede die volle Rate ausgeben
  (der „N × Budget"-Fehler).
- **Was es für Sie tut:** Betreiben Sie eine Flotte, ohne Ihre
  Rechnung mit der Zahl der Kisten zu vervielfachen.
- **Probieren Sie zuerst:** `bun demo/pow-fleet.mjs`:
  `skew=37037/18518/4444` teilt 60 000 auf drei Mitglieder, ohne Rest.

### E9 · Der Pool: der Ausweichverteiler

- **Was es ist:** Eine Liste von Servern, in der ausfallende für eine
  Pause abgewählt und dann wieder zugelassen werden, außer dem
  letzten gesunden, der nie außer Dienst geht.
- **Was es für Sie tut:** Ein toter Server erhält nach 3 Fehlern
  keinen Verkehr mehr, und Sie stehen nie ohne Ziel da.
- **Probieren Sie zuerst:** Derselbe `pow-fleet`-Lauf: `2 holds, 3
  demotes, 4999 out, 5000 back` nagelt Schwelle und Pause exakt fest.

### E10 · Der Bericht: das ehrliche Armaturenbrett

- **Was es ist:** Eine Momentaufnahme jedes Servers plus ein
  Prometheus-Abgriff (das Standardformat, das Überwachungswerkzeuge
  lesen).
- **Was es für Sie tut:** Betreiber sehen, was geschah. Und was keine
  Daten hat, wird *ausgelassen*, nie als lügende Null gezeigt.
- **Probieren Sie zuerst:** Derselbe `pow-fleet`-Lauf: `fresh=0
  rows` beweist, dass ein frischer Pool nichts meldet statt falscher
  Zahlen.

### E11 · Die Zinnklassen: drei Verkehrsarten

- **Was es ist:** Jede Anfrage trägt eines von drei Etiketten:
  *interactive* (Vordergrund-Chat, Vorgabe taktungsfrei), *bulk*
  (Hintergrundarbeit, immer getaktet), *probe* (winzige Messpings,
  viele und dünn).
- **Was es für Sie tut:** Ein Wort, das Etikett, löst die ganze
  Kette aus: Gewicht, Anteil, Rate, Wartezeit, Fenster. Sagen Sie, was
  der Verkehr *ist*, und die Maschine behandelt ihn danach.
- **Probieren Sie zuerst:** `bun demo/probe-tin.mjs`
  (Anbietertreiber): `interactive=100/4 bulk=50/8 probe=12/16` nennt
  jede Klasse.

### E12 · Der Wiederholungsadapter: der höfliche zweite Versuch

- **Was es ist:** Eine Hülle, die eine gescheiterte Anfrage genau bei
  den Fehlern erneut sendet, die sich lohnen (429, 500, 503, 504,
  529), jedes Mal doppelt so lange wartend, und stets den
  „Wiederholen-nach"-Hinweis des Servers befolgend.
- **Was es für Sie tut:** Vorübergehende Schluckaufs heilen sich
  selbst; ein `400` (Ihr Fehler) wird nie wiederholt, damit falsche
  Anfragen schnell scheitern.
- **Probieren Sie zuerst:** `bun demo/pow-retry.mjs`: `3 calls, ok`
  zeigt zwei Fehler, die zu einer Antwort werden.

### E13 · Schleifenwiederholung: zweite Chancen für ganze Runden

- **Was es ist:** Wenn ein KI-Agent eine Runde in mehreren Schritten
  fährt und ein Schritt fehlschlägt, wo Wiederholen lohnt, spielt
  die Schleife die Runde neu (bis zu 3 Versuche).
- **Was es für Sie tut:** Ein 429 mitten im schweren Nachdenken wirft
  das Nachdenken nicht weg.
- **Probieren Sie zuerst:** Derselbe `pow-retry`-Lauf: `recovered
  after 2 calls, wall=…ms` beweist, dass ein Serverhinweis von 3
  Sekunden geehrt, nicht ignoriert wurde.

### E14 · Nahtwiederholung: zweite Chancen für einzelne Sendungen

- **Was es ist:** Dieselbe Wiederholungsidee eine Schicht tiefer: Eine
  einzelne Sendung, die auf 429/500/503/504/529 trifft, wird neu
  getaktet und gesendet (bis zu 2 Wiederholungen), nachdem sie das
  Budget des Fehlversuchs zuerst erlassen bekam.
- **Was es für Sie tut:** Selbst Aufrufer ohne Schleife erhalten
  Transportwiederholung. Und die Schichtung ist streng (Schleife
  wiederholt Runden, Naht wiederholt Sendungen), also sind schlimmsten-
  falls 3×3 getaktete Sendungen drin, nie ein Hammer.
- **Probieren Sie zuerst:** Derselbe `pow-retry`-Lauf:
  `429-then-200 answers in 2 attempts` gegen einen örtlichen
  Scheinserver.

### E15 · Die Fehler: Scheitern mit Namen

- **Was es ist:** Jeder Fehler trägt einen getypten Namen (`429`,
  `Zeit abgelaufen`, `Verbindung verweigert`…) statt einer
  rätselhaften Zeichenkette.
- **Was es für Sie tut:** Ihr Code unterscheidet „später erneut
  versuchen" von „Anfrage reparieren", indem er den Namen liest.
- **Probieren Sie zuerst:** `bun test test/caliber-errors.test.ts`
  (Benutzertreiber). 100 % der Fehlerdatei ist durch Tests gedeckt.

### E16 · Der Dienst: die Tür zum Maschinenraum

- **Was es ist:** Das eine Objekt, an dem alles Übrige hängt, gebaut
  auf der Effect-Bibliothek (Luxusversprechen mit Superkräften).
- **Was es für Sie tut:** Eine Tür zum Klopfen: Takten, Abrechnen,
  Erlassen, Statistik. Alles aus E1–E15 antwortet durch sie.
- **Probieren Sie zuerst:** Jede Sonde oben klopft an diese Tür; es
  gibt keinen eigenen Schritt, genau das ist der Witz.

## Der Adapter: wo die Maschine die KI trifft

### A1 · Die Naht: jede Anfrage, geregelt

- **Was es ist:** Eine Hülle um die gewöhnliche Web-Anfragefunktion:
  erst takten, Fenster beanspruchen, senden, Umlauf messen, jede
  Abweisung zählen.
- **Was es für Sie tut:** Setzen Sie sie ein, wo die nackte Funktion
  war, und jede Anfrage hindurch ist geformt. Sonst ändert sich
  nichts.
- **Probieren Sie zuerst:** Die erste Fähigkeit der Spielzeugbatterie:
  `bun demo/live-collyrida.mjs` zeigt die Nahtprüfung vor jedem
  Live-Aufruf.

### A2 · Das gobernierte Modell: der Rechnungswächter

- **Was es ist:** Eine Hülle um ein KI-Modellobjekt, die nach jeder
  Runde die eigene Tokenzählung des Anbieters liest und genau die
  abrechnet.
- **Was es für Sie tut:** Das Versprechen „eine Rechnung pro Runde"
  (E1) hält, selbst wenn die Anfrageschätzung falsch war. Die Zahl
  des Anbieters gewinnt, immer.
- **Probieren Sie zuerst:** Die Abrechnungsfigur. Öffnen Sie
  `Caliber-User-SDK/eval/svg/13-two-ledgers.svg`: belastet == fällig,
  Runde um Runde.

### A3 · Die Fabriken: ein gobernierter Klient in einer Zeile

- **Was es ist:** `createCaliberProvider` und
  `createCaliberCompatibleProvider`: Geben Sie ihnen Schlüssel und
  Adresse, erhalten Sie einen Klienten mit der ganzen Maschine daran.
- **Was es für Sie tut:** Der Zehn-Sekunden-Weg. Ein Import, ein
  Aufruf, goberniert.
- **Probieren Sie zuerst:** `bun demo/pow-retry.mjs` baut einen gegen
  einen örtlichen Schein. Lesen Sie diese 20 Zeilen. Das ist das
  ganze Lehrstück.

### A4 · Der Anthropic-Adapter: ein zweiter Dialekt

- **Was es ist:** Dieselbe Naht, die die Anthropic-Nachrichtenform
  statt der OpenAI-Form spricht.
- **Was es für Sie tut:** Anbieter wechseln, ohne den Regler zu
  wechseln.
- **Probieren Sie zuerst:** `bun demo/explore-5-fringe.mjs`
  (Benutzertreiber). Der Rauchtest baut ihn und prüft seine Form.
  (Noch keine Live-Runden: Direkte Anthropic-Aufrufe warten auf ein
  ausdrückliches Go.)

### A5 · Die Stromleser: Leser des Drahts

- **Was es ist:** Übersetzer, die die gestreamten Bytes des Anbieters
  (Server-gesendete Ereignisse) in saubere Textstücke, Denkstücke und
  Endgründe für OpenAI, OpenAI-kompatibel und Anthropic verwandeln.
- **Was es für Sie tut:** Die Denkkette kommt ganz und in Ordnung an
  (der nackte OpenAI-Pfad verliert sie vollständig: 0 von 2 Runden
  in unseren Messungen).
- **Probieren Sie zuerst:** `bun test test/caliber-wire.test.ts`. Das
  Drahtformat, Stück für Stück festgenagelt.

### A6 · Die gobernierte Schleife: ein Agent, der sich selbst taktet

- **Was es ist:** Eine KI-Agentenschleife (denken → handeln →
  beobachten, wiederholen) mit dem Gouverneur darin: jeder Schritt
  getaktet, jeder Fehler erlassen oder wiederholt.
- **Was es für Sie tut:** Lange Agentenläufe, die den Anbieter weder
  hämmern noch am ersten 429 sterben.
- **Probieren Sie zuerst:** `bun demo/explore-R2-loop-reducer.mjs`.
  Sieben echte Schleifenereignisse, die sich zu sichtbarem Zustand
  falten.

### A7 · Der gobernierte LLM-Adapter: der Buchhalter der Schleife

- **Was es ist:** Das Stück in der Schleife, das vor jedem Schritt
  taktet, Fehlschritte erlässt und den Strom zur Messung anzapft.
- **Was es für Sie tut:** Schritte, die nichts kauften, kosten nichts.
- **Probieren Sie zuerst:** `bun test
  test/caliber-governed-llm-adapter.test.ts`. Takten, Erlassen,
  Anzapfen, jedes festgenagelt.

### A8 · Der Chatfalter: Gespräch als sauberer Zustand

- **Was es ist:** Eine winzige Zustandsmaschine, die einen Strom von
  Chatereignissen (Text, Denken, Werkzeugrufe, Ende) in ein einziges
  aufgeräumtes Gesprächsobjekt faltet.
- **Was es für Sie tut:** Wer den Chat zeigt, liest ein Objekt, keinen
  Ereignissturm. (In Lean als korrekt bewiesen, alle 20 Sätze.)
- **Probieren Sie zuerst:** Die R2-Sonde oben endet so: Text da,
  Nutzung exakt 10 rein / 20 raus, Zustand untätig-und-fertig.

### A9 · MCP über stdio: Werkzeuge auf Ihrer Maschine

- **Was es ist:** Ein Klient für das Modellkontextprotokoll, der mit
  Werkzeugservern über Standardein-/ausgabe spricht (die klassische
  Art, wie Programme miteinander reden).
- **Was es für Sie tut:** Ihr Agent kann örtliche Werkzeuge rufen.
  Und der Klient schüttelt Müllzeilen ab, selbst 50 mitten im
  Gespräch.
- **Probieren Sie zuerst:** `bun demo/pow-mcp.mjs`:
  `call(20,22)=42` durch absichtlichen Lärm.

### A10 · MCP über HTTP: Werkzeuge im Netz

- **Was es ist:** Dasselbe Protokoll über Webanfragen, mit Sitzungen:
  Der Server vergibt eine Sitzungskennung, der Klient trägt sie,
  Wechsel werden exakt übernommen.
- **Was es für Sie tut:** Ferne Werkzeuge. Und vergisst der Server
  Ihre Sitzung, verbindet der Klient einmal neu und spielt einmal
  nach, dann antwortet er oder sagt es ehrlich. (In Lean bewiesen, 11
  Sätze.)
- **Probieren Sie zuerst:** Derselbe `pow-mcp`-Lauf: `404 once →
  recovered 39+3=42`.

### A11 · JSON-RPC: der Umschlag unter MCP

- **Was es ist:** Das Nachrichtenformat, in dem MCP geschrieben ist:
  Jede Nachricht hat Kennung, Methode und Parameter; Antworten passen
  per Kennung.
- **Was es für Sie tut:** Nichts direkt. Es ist das Papier, auf dem
  die Briefe stehen. Es ist hier abgedeckt, damit die Führung
  vollständig ist.
- **Probieren Sie zuerst:** `bun test test/caliber-mcp.test.ts`, der
  Abschnitt `JsonRpcClient`.

### A12 · Die MCP-Brücke: Serverwerkzeuge als Agentenwerkzeuge

- **Was es ist:** Die Verbindung beider Welten: Sie entdeckt die Werkzeuge
  eines MCP-Servers und zeigt jedes als schlichtes Agentenwerkzeug mit
  Namen, Beschreibung und `Ausführen`-Knopf.
- **Was es für Sie tut:** Zeigen Sie auf einen Werkzeugserver,
  erhalten Sie brauchbare Werkzeuge. Kein Klebecode.
- **Probieren Sie zuerst:** Derselbe `pow-mcp`-Lauf: `discovered
  toy_add, executed 40+2=42` von Anfang bis Ende.

## Die Teilsysteme: die Hinterzimmer der Maschine

Diese zehn leisten die stille Arbeit. Jedes ist getestet, mehrere sind
in Lean bewiesen, und keines braucht Ihre Aufmerksamkeit, bis es sie
braucht.

### S1 · Agentenkonfiguration und Rechte: wer was darf

- **Was es ist:** Agentenkennungen plus ein Rechtesystem (exakte und
  Platzhaltertreffer), das entscheidet, welcher Agent welches Werkzeug
  rufen darf.
- **Was es für Sie tut:** Viele Agenten, ein Werkzeugständer, keine
  Unfälle.
- **Probieren Sie zuerst:** `bun test test/caliber-agent.test.ts`.

### S2 · Kontext: die Vergangenheit ins Fenster pressen

- **Was es ist:** Builder, Verdichter, Schätzer und Pruner, die
  Gesprächstext messen und pressen, damit er in die Grenzen des
  Modells passt.
- **Was es für Sie tut:** Lange Sitzungen explodieren nicht. Die
  Vergangenheit wird nach Maß verdichtet, nicht in Panik gehackt.
- **Probieren Sie zuerst:** `bun test test/caliber-estimator.test.ts`.

### S3 · Haken: Stolperdrähte an Ereignissen

- **Was es ist:** Kleine Funktionen, die feuern, wenn Dinge geschehen
  (ein Werkzeug gerufen, eine Runde fertig), und sie erlauben, ändern
  oder stoppen können.
- **Was es für Sie tut:** Leitplanken, die Sie einmal schreiben und
  vergessen.
- **Probieren Sie zuerst:** `bun test test/caliber-hook.test.ts`.

### S4 · LLM-Strom und -Typen: die Formen der Antworten

- **Was es ist:** Das geteilte Vokabular für „wie eine KI-Antwort
  aussieht" (Textstücke, Denkstücke, Nutzungszählungen).
- **Was es für Sie tut:** Jeder Adapter spricht dieselbe
  Antwortsprache, also schreibt Anbieterwechsel nie Ihren Code um.
- **Probieren Sie zuerst:** Es läuft in jeder gestreamten Messung.
  Nichts Eigenes zu probieren, genau das ist der Witz.

### S5 · Gedächtnis: was der Agent behält

- **Was es ist:** Speicher (Dateien oder Postgres) plus
  Relevanzsuche, damit ein Agent Erinnerungen ablegen und die rechte
  später finden kann.
- **Was es für Sie tut:** Die gestern hart gewonnene Tatsache ist die
  Einzeilensuche von heute.
- **Probieren Sie zuerst:** `bun test test/caliber-memory.test.ts`.

### S6 · Schema: die Form der Formen

- **Was es ist:** Nur Typdefinitionen. Kein Verhalten, nichts zu
  starten.
- **Was es für Sie tut:** Der Rest des Codes einigt sich darauf, wie
  ein Ding aussieht. Aufgelistet, damit die Führung nichts auslässt.

### S7 · Talente: wissen, welche Gabe passt

- **Was es ist:** Ein Detektor, der eine Aufgabe dem rechten Talent
  zuordnet und ein Register, das alle Talente hält.
- **Was es für Sie tut:** Der Agent wählt das rechte Talent für die
  Arbeit statt einem Hammer für jeden Nagel.
- **Probieren Sie zuerst:** `bun test test/caliber-skill.test.ts`.

### S8 · Ablage: Werkzeuge mit eigenem Gedächtnis

- **Was es ist:** Datei- und Aufgabenwerkzeuge auf echter Ablage, plus
  Wanderung alter Erinnerungen in die neuen Formen.
- **Was es für Sie tut:** Werkzeugergebnisse bleiben bestehen und
  überleben Updates.
- **Probieren Sie zuerst:** `bun test test/caliber-storage.test.ts`.

### S9 · Werkzeuge: der Ständer, an dem alles hängt

- **Was es ist:** Der Vollstrecker, der Werkzeuge startet, das
  Register, das sie listet, und Mittelwaren (Rechte, weiße Listen),
  die sie bewachen.
- **Was es für Sie tut:** Ein sicherer Ständer: ein Werkzeug einmal
  anmelden, von überall rufen, überall bewacht.
- **Probieren Sie zuerst:** `bun test test/caliber-tool.test.ts
  test/caliber-middleware.test.ts`.

### S10 · Die Schleifenteile: denken, handeln, prüfen

- **Was es ist:** Die Agentenschleife, zerlegt in benannte Phasen:
  denken, sammeln, ausführen, prüfen, plus der Zustand, den sie
  teilen.
- **Was es für Sie tut:** Jede Phase einzeln in Lean bewiesen (Kern,
  Zustand, Schritte), also steht die ganze Schleife auf geprüften
  Teilen.
- **Probieren Sie zuerst:** `bun test test/caliber-loop.test.ts`.

## Was diese Datei nicht abdeckt (mit Absicht)

- **Die Beweise selbst**: 556 Sätze über 38 Wurzeln, quittiert.
  Beginnen Sie bei `Caliber-Provider-SDK/proofs/METHOD.md`, dann
  lesen Sie die Lean-Dateien, die die Registerzeilen nennen. Dieser
  Noob sagt Ihnen, was jede Fähigkeit *tut*; die Beweise sagen Ihnen,
  dass sie es *muss*.
- **Das Geldargument**: warum Formung echtes Geld spart. Das ist die
  Geschichte des Haupt-README (der Rahmen der Midas-Bank), und diese
  Datei weigert sich, sie in einen Absatz zu pressen.
- **Produktionsabstimmung**: die sieben Konfigurationswerte und ihre
  Herleitungen leben in `TUNING_DERIVATION` (`types.ts`) mit einer
  Herleitung pro Feld. Kopieren Sie nichts blind.

## Überraschungen (die besuchten)

Diese Übersetzung trägt den geteilten Figurensatz (13 + 7 SVG, jedes
aus seinem gedruckten Befehl erzeugbar). Und irgendwo in diesem Depot
zählt eine Bank Zukünfte, die Sie nie unterschrieben haben. Die
versteckten Überraschungen stehen nicht hier. Viel Jagdglück.

---
*Englischer Master · Treue: Zahlen eingefroren · Code eingefroren ·
Warnungen exakt · Leitspruch und Überraschungen frei · einmal pro
Sprache unter diesen Regeln übersetzt.*
