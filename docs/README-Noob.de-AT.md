<!--
SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>

SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2
-->

# Caliber README-Noob (Österreichisches Deutsch)

*Translation of [README-Noob.md](README-Noob.md). The numbers on this page were re-measured 2026-12-25; where this page and the English guide disagree, the English guide is canonical.*

![Caliber cover](cover/svg/caliber-cover.svg)

*Motto: «Wer das Steuer in der Hand hat, zahlt für den Sturm nichts.»*

**Für Menschen ganz ohne Wissen über SDKs oder Adapter.** Wenn dir die Wörter „SDK", „Adapter", „Tempo" oder „Überlast" nichts sagen, fang hier an. Zuerst in einem Satz: **Caliber ist ein Regler für KI-Verkehr.** Wenn deine Programme mit einer KI reden, bestimmt Caliber wie schnell, wie viel und in welcher Reihenfolge. Du wirst nie abgewiesen, zahlst nie für Wiederholungen und musst nie ein Messgerät bewachen.

> Treueregeln der Übersetzung (gelten in jeder Übersetzung): gemessene **Zahlen** bleiben gleich; **Befehle und Code** bleiben bytegleich; **Warnungen** behalten ihre genaue Bedeutung; Motto und Überraschungen dürfen frei neu geschaffen werden.

## Die geführte Tour: von null auf geregelt in zehn Minuten

Du brauchst nur Bun (den JavaScript-Starter), sonst nichts. Jeder Schritt unten ist ein Befehl; jeder druckt bei Erfolg eine Zeile, die auf `OK` endet.

**Schritt 0. Geh in den Benutzertreiber.**

```bash
cd collyrida/Caliber-User-SDK
```

**Schritt 1. Beweis, dass die Maschine läuft (keine Schlüssel, kein Netz).**

```bash
bun demo/live-collyrida.mjs
```

Das startet die Spielzeugbatterie: acht Fähigkeiten, jede gegen eine vorab bekannte Antwort geprüft. Erwarte `DUMMY-TOY-OK faculties=8`. Nichts verlässt deine Maschine. Der „Anbieter" ist gespielt.

**Schritt 2. Lass alle Testsammlungen laufen (weiter offline).**

```bash
bun test
```

Erwarte `810 pass / 0 fail`. Dann der Anbietertreiber:

```bash
cd ../Caliber-Provider-SDK && bun test
```

Erwarte `128 pass / 0 fail`.

**Schritt 3. Lass die Arbeitsnachweis-Batterie des Anbieters laufen (offline).**

```bash
for p in pow-governor pow-laws pow-fleet pow-retry pow-mcp probe-tin; do bun demo/$p.mjs; done
```

Sechs Läufe, sechs `OK`-Zeilen. Jeder übt eine echte Fähigkeit gegen den ausgelieferten Bau: den Gouverneur, die Gesetze, die Flotte, die Wiederholungen, MCP und die Verkehrsklassen. Rohprotokolle eines grünen Laufs liegen in `collyrida/docs/pow/` zum Vergleich Zeile für Zeile.

**Schritt 4. Dreh eine echte Runde (braucht die `cpa-gui`-Spur).**

```bash
bun demo/live-collyrida.mjs
```

Mit einem Live-Schlüssel hängt das zwei echte Runden ans Spielzeug und druckt `DUMMY-LIVE-OK turns=2`: Die gemessene Rechnung gleicht der vom Anbieter gesendeten. Beide Male.

**Schritt 5. Besuch jede Fähigkeit einmal.** Der Rest dieser Datei ist die Tour: ein Tripel pro Fähigkeit. Was es ist, was es für dich tut, und das Erste zum Ausprobieren. Lies von oben nach unten, oder spring zu dem, was kaputtgegangen ist.

## Die Maschine, Fähigkeit für Fähigkeit

### E1 · Der Gouverneur: der Wächter der Rechnung

- **Was es ist:** Der Teil, der deine Tokens zählt und bestimmt, wie lang jede Anfrage wartet, bevor sie losgeht.
- **Was es für dich tut:** Eine Rechnung pro Runde, die der eigenen Zählung des Anbieters gleicht. Nie doppelt, nie heimlich mehr.
- **Probier zuerst:** `bun demo/pow-governor.mjs`. Schau, wie `charged=604` einer bekannten Rechnung von 604 genau gleicht.

### E2 · YeahLaw: das Fenster, das atmet

- **Was es ist:** Eine Regel, die ein „Fenster" (wie viel du senden darfst) öffnet, wenn der Weg frei ist, und es verengt, wenn er dicht wird.
- **Was es für dich tut:** Schnell wenn frei, langsam wenn dicht. Automatisch, ohne einen Knopf zum Lernen.
- **Probier zuerst:** `bun demo/pow-laws.mjs`. `clean=16 afterLoss=…` zeigt das Fenster, das bei Ärger zusammenfällt, aber seine Grenzen hält.

### E3 · CoDel: die Wache der Schlange

- **Was es ist:** Ein Fühler, der merkt, wenn Anfragen zu schlangestehen beginnen, und eine kleine Wartezeit einlegt, *bevor* die Schlange entsteht.
- **Was es für dich tut:** Weil du einen Schritt früher gebremst hast, erreicht der Anbieter nie den Abweisungspunkt.
- **Probier zuerst:** Derselbe `pow-laws`-Lauf. `clean=0ms busy=…ms` beweist, dass freier Verkehr nichts wartet und Schlangenverkehr fair wartet.

### E4 · Welford: der Streuungsmesser

- **Was es ist:** Eine laufende Messung, wie *schwankend* die Umlaufzeiten sind, nicht nur wie langsam im Schnitt.
- **Was es für dich tut:** Unterscheidet eine echte Schlange im Entstehen von einer verrauschten Probe, sodass CoDel auf Wahrheit reagiert, nicht auf Rauschen.
- **Probier zuerst:** Derselbe `pow-laws`-Lauf. `mean=50.5 var=841.67` gleicht der genauen Lehrbuchantwort für die Zahlen 1 bis 100.

### E5 · CAKE: der faire Teiler

- **Was es ist:** Die Regel, die deine erlaubte Geschwindigkeit auf Verkehrsklassen aufteilt: Vordergrund kriegt am meisten, Hintergrund die Hälfte, Messsonden am wenigsten (100 / 50 / 12).
- **Was es für dich tut:** Dein interaktiver Chat verhungert nie, weil ein Hintergrundjob hungrig ist.
- **Probier zuerst:** Derselbe `pow-laws`-Lauf. `shares=37037/18518/4444` ist die genaue Teilung von 60 000 Tokens auf drei.

### E6 · FlowQueue: die Startrampen

- **Was es ist:** Eine Warteschlange, wo jeder Fluss seine Rampe kriegt, sodass getaktete Anfragen verstreut statt im Rudel losgehen.
- **Was es für dich tut:** Keine donnernde Herde. Zehn fertige Anfragen gehen eine nach der anderen los, pünktlich.
- **Probier zuerst:** `bun demo/pow-governor.mjs`. `order 12, slot 1020` zeigt zwei Anfragen, die der Reihe nach losgehen, 20 ms auseinander.

### E7 · Das Kuvert: dein eigenes Budget

- **Was es ist:** Deine persönliche Obergrenze (wie viele Tokens pro Minute, wie viel Spitze, wie lang du wartest), eingebettet *in* die Obergrenze des Anbieters. Deine kann nur kleiner sein, nie größer.
- **Was es für dich tut:** Du erklärst „das ist alles, was ich ausgeben will", und die Maschine hält dich daran. Die Summe des Anbieters begrenzt weiter alles, aber drinnen ist deine Freiheit vollständig.
- **Probier zuerst:** `bun demo/pow-governor.mjs`. `clamp 10000/20000/500` zeigt eine gierige Anfrage, die in ihre Einzäunung zurückgeholt wird.

### E8 · Das Cluster: ein Dach über vielen Maschinen

- **Was es ist:** Ein Budget, das sich viele Prozesse oder Server teilen, sodass zehn Maschinen nicht jede die volle Geschwindigkeit ausgeben („N × Budget"-Fehler).
- **Was es für dich tut:** Betreib eine Flotte, ohne deine Rechnung mit der Zahl der Kisten zu multiplizieren.
- **Probier zuerst:** `bun demo/pow-fleet.mjs`. `skew=37037/18518/4444` teilt 60 000 auf drei Mitglieder auf, ohne Rest.

### E9 · Der Pool: der Ausweichverteiler

- **Was es ist:** Eine Liste von Servern, wo fehlerhafte für eine Pause abgewählt und dann wieder aufgenommen werden. Außer dem letzten gesunden, der nie außer Betrieb geht.
- **Was es für dich tut:** Ein toter Server kriegt nach 3 Fehlern keinen Verkehr mehr, und du stehst nie ohne Ziel da.
- **Probier zuerst:** Derselbe `pow-fleet`-Lauf. `2 holds, 3 demotes, 4999 out, 5000 back` nagelt Schwelle und Pause genau fest.

### E10 · Der Bericht: das ehrliche Armaturenbrett

- **Was es ist:** Ein Schnappschuss jedes Servers plus eine Prometheus-Abfrage (das Standardformat, das Überwachungswerkzeuge lesen).
- **Was es für dich tut:** Betreiber sehen, was passiert ist. Und was keine Daten hat, wird *ausgelassen*, nie als lügnerische Null gezeigt.
- **Probier zuerst:** Derselbe `pow-fleet`-Lauf. `fresh=0 rows` beweist, dass ein frischer Pool statt falscher Zahlen nichts meldet.

### E11 · Die Blechklassen: drei Verkehrsarten

- **Was es ist:** Jede Anfrage trägt eines von drei Etiketten: *interactive* (Vordergrundchat, standardmäßig taktfrei), *bulk* (Hintergrundarbeit, immer getaktet), *probe* (kleine Messsonden, viele und dünne).
- **Was es für dich tut:** Ein Wort, das Etikett, löst die ganze Kette aus: Gewicht, Anteil, Geschwindigkeit, Wartezeit, Rampe. Sag, was der Verkehr *ist*, und die Maschine behandelt ihn danach.
- **Probier zuerst:** `bun demo/probe-tin.mjs` (der Anbietertreiber). `interactive=100/4 bulk=50/8 probe=12/16` nennt jede Klasse.

### E12 · Der Wiederholungsadapter: der höfliche zweite Versuch

- **Was es ist:** Eine Hülle, die eine gescheiterte Anfrage genau bei den Fehlern, die der Wiederholung wert sind (429, 500, 503, 504, 529), neu sendet, jedes Mal doppelt so lang wartend, und immer dem „versuch-wieder-nach"-Wink des Servers gehorchend.
- **Was es für dich tut:** Flüchtiges Schluckauf heilt sich selbst; ein `400` (dein Fehler) wird nie wiederholt, sodass falsche Anfragen schnell scheitern.
- **Probier zuerst:** `bun demo/pow-retry.mjs`. `3 calls, ok` zeigt zwei Fehler, die zu einer Antwort werden.

### E13 · Die Schleifenwiederholung: zweite Chancen für ganze Runden

- **Was es ist:** Wenn ein KI-Agent eine Runde in mehreren Schritten dreht und ein Schritt wiederholbar scheitert, spielt die Schleife die Runde neu (bis zu 3 Versuche).
- **Was es für dich tut:** Eine 429 mitten in schwerem Nachdenken wirft das Nachdenken nicht weg.
- **Probier zuerst:** Derselbe `pow-retry`-Lauf. `recovered after 2 calls, wall=…ms` beweist, dass ein Serverwink von 3 Sekunden geehrt, nicht ignoriert wurde.

### E14 · Die Nahtwiederholung: zweite Chancen für einzelne Sendungen

- **Was es ist:** Derselbe Wiederholungsgedanke eine Schicht tiefer: eine einzelne Sendung, die auf 429/500/503/504/529 trifft, wird neu getaktet und gesendet (bis zu 2 Wiederholungen), nachdem ihr zuerst das Budget des gescheiterten Versuchs erlassen wurde.
- **Was es für dich tut:** Auch Rufer ohne Schleife kriegen Transportwiederholung. Und die Schichtung ist streng (die Schleife wiederholt Runden, die Naht wiederholt Sendungen), sodass schlimmstenfalls 3×3 getaktete Sendungen anfallen, nie ein Hammer.
- **Probier zuerst:** Derselbe `pow-retry`-Lauf. `429-then-200 answers in 2 attempts` gegen einen lokalen Scheinserver.

### E15 · Die Fehler: Scheitern mit Namen

- **Was es ist:** Jeder Fehler trägt einen getypten Namen (`429`, `timeout`, `connection refused`…) statt einer rätselhaften Zeichenkette.
- **Was es für dich tut:** Dein Code unterscheidet „versuch es später noch einmal" von „reparier die Anfrage" durch Lesen des Namens.
- **Probier zuerst:** `bun test test/caliber-errors.test.ts` (der Benutzertreiber). 100 % der Fehlerdatei sind durch Tests abgedeckt.

### E16 · Der Dienst: die Tür zum Maschinenraum

- **Was es ist:** Der eine Gegenstand, an dem alles Übrige hängt, gebaut auf der Effect-Bibliothek (Luxusversprechen mit Superkräften).
- **Was es für dich tut:** Eine Tür zum Anklopfen: Takt, Abrechnung, Erlass, Statistik. Alles von E1 bis E15 antwortet durch sie.
- **Probier zuerst:** Jede Sonde oben klopft an diese Tür; da gibt es keinen eigenen Schritt, just das ist der Witz.

## Der Adapter: wo die Maschine die KI berührt

### A1 · Die Nahtholung: jede Anfrage, geregelt

- **Was es ist:** Eine Hülle um die gewöhnliche Webanfragefunktion: Takt zuerst, Rampenerwerb in der Schlange, Sendung, Umlaufmessung, Zählung jeder Abweisung.
- **Was es für dich tut:** Setz sie dorthin, wo die nackte Funktion saß, und jede Anfrage, die durchgeht, wird geformt. Sonst ändert sich nichts.
- **Probier zuerst:** Die erste Fähigkeit der Spielzeugbatterie. `bun demo/live-collyrida.mjs` druckt die Nahtprüfung vor allen Live-Rufen.

### A2 · Das geregelte Modell: die Aufsicht der Rechnung

- **Was es ist:** Eine Hülle um ein KI-Modellobjekt, die nach jeder Runde die eigene Tokenzählung des Anbieters liest und genau die abrechnet.
- **Was es für dich tut:** Das Versprechen „eine Rechnung pro Runde" (E1) hält, auch wenn die Anfrageschätzung falsch war. Die Zahl des Anbieters gewinnt, immer.
- **Probier zuerst:** Die Rechnungsfigur. Öffne `Caliber-User-SDK/eval/svg/13-two-ledgers.svg`: charged == billed, Runde für Runde.

### A3 · Die Fabriken: ein geregelter Klient in einer Zeile

- **Was es ist:** `createCaliberProvider` und `createCaliberCompatibleProvider`: gib ihnen Schlüssel und Adresse, krieg einen Klienten mit der ganzen angehängten Maschine.
- **Was es für dich tut:** Zehnsekundenübernahme. Ein Import, ein Ruf, geregelt.
- **Probier zuerst:** `bun demo/pow-retry.mjs` baut einen gegen ein lokales Scheinsystem. Lies die 20 Zeilen, das ist die ganze Anleitung.

### A4 · Der Anthropic-Adapter: ein zweiter Dialekt

- **Was es ist:** Dieselbe Naht, die Anthropic-Nachrichtenform statt OpenAI-Form spricht.
- **Was es für dich tut:** Tausch den Anbieter, ohne den Regler zu tauschen.
- **Probier zuerst:** `bun demo/explore-5-fringe.mjs` (der Benutzertreiber). Der Rauchtest baut ihn und prüft seine Form. (Noch keine Live-Runden: direkte Anthropic-Rufe warten auf ein ausdrückliches Go.)

### A5 · Die Stromparser: die Leser des Drahts

- **Was es ist:** Übersetzer, die die strömenden Bytes des Anbieters (servergesendete Ereignisse) in reine Textstücke, Denkstücke und Endgründe umsetzen. Für OpenAI, OpenAI-kompatibel und Anthropic.
- **Was es für dich tut:** Die Denkkette kommt ganz und der Reihe nach an (der nackte OpenAI-Weg verliert sie ganz. 0 von 2 Runden in unseren Messungen).
- **Probier zuerst:** `bun test test/caliber-wire.test.ts`. Das Drahtformat, Stück für Stück festgenagelt.

### A6 · Die geregelte Schleife: ein Agent mit eigenem Takt

- **Was es ist:** Eine KI-Agentenschleife (denk → handle → beobachte, wiederhole) mit dem Gouverneur drinnen: jeder Schritt getaktet, jeder Fehler erlassen oder wiederholt.
- **Was es für dich tut:** Lange Agentenläufe, die den Anbieter weder hämmern noch an der ersten 429 sterben.
- **Probier zuerst:** `bun demo/explore-R2-loop-reducer.mjs`. Sieben echte Schleifenereignisse, in sichtbaren Zustand gefaltet.

### A7 · Der geregelte LLM-Adapter: der Buchhalter der Schleife

- **Was es ist:** Das Stück innerhalb der Schleife, das vor jedem Schritt taktet, gescheiterte Schritte erlässt und den Strom zum Messen betastet.
- **Was es für dich tut:** Schritte, die nichts gekauft haben, kosten nichts.
- **Probier zuerst:** `bun test test/caliber-governed-llm-adapter.test.ts`. Takt, Erlass, Betastung, jedes festgenagelt.

### A8 · Der Chatreduzierer: Gespräch als reiner Zustand

- **Was es ist:** Eine kleine Zustandsmaschine, die einen Strom von Chatereignissen (Text, Gedanken, Werkzeugrufe, Ende) zu einem ordentlichen Gesprächsgegenstand faltet.
- **Was es für dich tut:** Wer den Chat zeigt, liest einen Gegenstand, keinen Ereignissturm. (In Lean korrekt bewiesen, alle 20 Sätze.)
- **Probier zuerst:** Die R2-Sonde oben endet mit Text anwesend, Verbrauch genau 10 hinein / 20 hinaus, Zustand ruhend-und-fertig.

### A9 · MCP über stdio: Werkzeuge auf deiner Maschine

- **Was es ist:** Ein Klient zum Modellkontextprotokoll, der mit Werkzeugservern über Standard ein/aus redet (die klassische Art, wie Programme miteinander reden).
- **Was es für dich tut:** Dein Agent kann lokale Werkzeuge rufen. Und der Klient zuckt bei Müllzeilen mit den Achseln, auch bei 50 mitten im Gespräch.
- **Probier zuerst:** `bun demo/pow-mcp.mjs`. `call(20,22)=42` durch absichtliches Rauschen.

### A10 · MCP über HTTP: Werkzeuge im Netz

- **Was es ist:** Dasselbe Protokoll über Webanfragen, mit Sitzungen: der Server teilt eine Sitzungsmarke aus, der Klient trägt sie, Rotationen werden genau angenommen.
- **Was es für dich tut:** Ferne Werkzeuge. Und vergisst der Server deine Sitzung, verbindet der Klient einmal neu und spielt einmal neu ab, antwortet dann oder sagt es ehrlich. (In Lean bewiesen, 11 Sätze.)
- **Probier zuerst:** Derselbe `pow-mcp`-Lauf. `404 once → recovered 39+3=42`.

### A11 · JSON-RPC: das Kuvert unter MCP

- **Was es ist:** Das Nachrichtenformat, in dem MCP geschrieben ist: jede Nachricht hat ID, Methode und Argumente, und Antworten werden auf ID gepaart.
- **Was es für dich tut:** Nichts Direktes. Es ist das Papier, auf dem die Briefe geschrieben sind. Hier abgedeckt, damit die Tour vollständig wird.
- **Probier zuerst:** `bun test test/caliber-mcp.test.ts`, der Abschnitt `JsonRpcClient`.

### A12 · Die MCP-Brücke: Serverwerkzeuge als Agentenwerkzeuge

- **Was es ist:** Die Zusammenfügung der zwei Welten: entdeckt die Werkzeuge eines MCP-Servers und präsentiert jedes als einfaches Agentenwerkzeug mit Namen, Beschreibung und `execute`-Knopf.
- **Was es für dich tut:** Zeig auf einen Werkzeugserver, krieg brauchbare Werkzeuge. Kein Klebecode.
- **Probier zuerst:** Derselbe `pow-mcp`-Lauf. `discovered toy_add, executed 40+2=42` von Ende zu Ende.

## Die Teilsysteme: die Hinterzimmer der Maschine

Diese zehn tun die stille Arbeit. Jedes ist getestet, mehrere sind in Lean bewiesen, und keines verlangt deine Aufmerksamkeit, bis es sie verlangt.

### S1 · Agenteneinrichtung und Berechtigungen: wer darf was

- **Was es ist:** Agentenidentitäten plus ein Berechtigungssystem (genaue und Joker Treffer), das bestimmt, welcher Agent welches Werkzeug rufen darf.
- **Was es für dich tut:** Viele Agenten, ein Werkzeugaufhänger, keine Unfälle.
- **Probier zuerst:** `bun test test/caliber-agent.test.ts`.

### S2 · Kontext: die Vergangenheit ins Fenster kriegen

- **Was es ist:** Bauer, Verdichter, Schätzer und Beschneider, die Gesprächstext messen und ihn pressen, sodass er in die Modellgrenzen passt.
- **Was es für dich tut:** Lange Sitzungen platzen nicht. Die Vergangenheit wird nach Maß verdichtet, nicht in Panik zerhackt.
- **Probier zuerst:** `bun test test/caliber-estimator.test.ts`.

### S3 · Haken: Stolperdrähte an Ereignissen

- **Was es ist:** Kleine Funktionen, die auslösen, wenn Dinge passieren (ein Werkzeug gerufen, eine Runde fertig), und die erlauben, ändern oder stoppen können.
- **Was es für dich tut:** Geländer, einmal geschrieben und vergessen.
- **Probier zuerst:** `bun test test/caliber-hook.test.ts`.

### S4 · LLM-Strom und Typen: die Formen der Antworten

- **Was es ist:** Der gemeinsame Wortschatz für „wie eine KI-Antwort aussieht" (Textstücke, Denkstücke, Verbrauchszahlen).
- **Was es für dich tut:** Jeder Adapter spricht dieselbe Antwortsprache, sodass ein Anbietertausch deinen Code nie neu schreibt.
- **Probier zuerst:** Läuft innerhalb jeder gestreamten Auswertung. Nichts Eigenes zum Ausprobieren, just das ist der Witz.

### S5 · Gedächtnis: was der Agent behält

- **Was es ist:** Speicher (Dateien oder Postgres) plus Relevanzsuche, sodass ein Agent Erinnerungen ablegen und die richtige nachher finden kann.
- **Was es für dich tut:** Die gestern hart errungene Tatsache ist die heutige Einzeilensuche.
- **Probier zuerst:** `bun test test/caliber-memory.test.ts`.

### S6 · Das Schema: die Form der Formen

- **Was es ist:** Reine Typdefinitionen. Kein Verhalten, nichts zu Laufen.
- **Was es für dich tut:** Der Rest des Codes ist sich einig, wie eine Sache aussieht. Aufgeführt, damit die Tour nichts auslässt.

### S7 · Fertigkeiten: wissen, welches Talent passt

- **Was es ist:** Ein Detektor, der eine Aufgabe mit dem richtigen Talent paart, und ein Register, das alle Talente hält.
- **Was es für dich tut:** Der Agent wählt für die Aufgabe das richtige Talent statt einen Hammer für jeden Nagel.
- **Probier zuerst:** `bun test test/caliber-skill.test.ts`.

### S8 · Speicherung: Werkzeuge mit eigenem Gedächtnis

- **Was es ist:** Datei- und Aufgabenwerkzeuge auf echter Speicherung, plus Übersiedlung alter Erinnerungen in die neuen Formen.
- **Was es für dich tut:** Werkzeugergebnisse bestehen und überleben Upgrades.
- **Probier zuerst:** `bun test test/caliber-storage.test.ts`.

### S9 · Werkzeuge: der Aufhänger, wo alles hängt

- **Was es ist:** Der Ausführer, der Werkzeuge laufen lässt, das Register, das sie aufzählt, und Middleware (Berechtigungen, weiße Listen), die sie bewachen.
- **Was es für dich tut:** Ein sicherer Aufhänger: registrier ein Werkzeug einmal, ruf es von wo auch immer, bewacht überall.
- **Probier zuerst:** `bun test test/caliber-tool.test.ts test/caliber-middleware.test.ts`.

### S10 · Die Schleifenteile: denk, handle, prüf

- **Was es ist:** Die Agentenschleife, geteilt in benannte Phasen: denken, sammeln, ausführen, prüfen, plus den Zustand, den sie teilen.
- **Was es für dich tut:** Jede Phase ist in Lean eigens bewiesen (Kern, Zustand, Schritte), sodass die ganze Schleife auf geprüften Teilen steht.
- **Probier zuerst:** `bun test test/caliber-loop.test.ts`.

## Was diese Datei nicht abdeckt (mit Absicht)

- **Die Beweise selbst**: 556 Sätze über 38 Wurzeln, mit Quittung. Beginn in `Caliber-Provider-SDK/proofs/METHOD.md`, lies dann die Lean-Dateien, die die Registerzeilen nennen. Dieser Noob erzählt, was jede Fähigkeit *tut*; die Beweise erzählen, dass sie es *muss*.
- **Das Geldargument**: warum Formen echtes Geld spart. Das ist die Geschichte des Haupt-README (der Midas-Bank-Rahmen), und diese Datei weigert sich, sie auf einen Absatz zu pressen.
- **Produktionstuning**: die sieben Einstellungswerte und ihre Herleitungen wohnen in `TUNING_DERIVATION` (`types.ts`) mit einer Herleitung pro Feld. Kopier nichts blind.

## Überraschungen (die besuchten)

Diese Übersetzung trägt den gemeinsamen Figursatz (13 + 7 SVG, jede aus ihrem gedruckten Befehl regenerierbar). Und irgendwo in diesem Lager zählt eine Bank Zukünfte, die du nie unterschrieben hast. Die versteckten Überraschungen sind hier nicht aufgeführt. Gute Jagd.

---
*Englischer Meister · Treue: Zahlen gefroren · Code gefroren · Warnungen genau · Motto und Überraschungen frei · einmal pro Mundart unter diesen Regeln übersetzt.*
