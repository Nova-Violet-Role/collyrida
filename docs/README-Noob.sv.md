<!--
SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>

SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2
-->

# Caliber README-Noob (svenska)

*Translation of [README-Noob.md](README-Noob.md). The numbers on this page were re-measured 2026-12-25; where this page and the English guide disagree, the English guide is canonical.*

![Caliber cover](cover/svg/caliber-cover.svg)

*Motto: «Den som håller rodret betalar inte för stormen.»*

**För människor helt utan kunskap om SDK:er eller adaptrar.** Om orden "SDK", "adapter", "tempo" eller "överbelastning" inget säger dig, börja här. Först i en mening: **Caliber är en regulator för AI-trafik.** När dina program talar med en AI bestämmer Caliber hur snabbt, hur mycket och i vilken ordning. Du blir aldrig avvisad, betalar aldrig för upprepningar och behöver aldrig bevaka en mätare.

> Trohetsregler för översättning (gäller i varje översättning): uppmätta **tal** förblir identiska; **kommandon och kod** förblir byte-identiska; **varningar** bevarar sin exakta betydelse; motto och överraskningar får återskapas fritt.

## Den guidade turen: från noll till reglerad på tio minuter

Du behöver bara Bun (JavaScript-startaren), inget annat. Varje steg nedan är ett kommando; varje skriver vid framgång ut en rad som slutar på `OK`.

**Steg 0. Gå in i användardrivern.**

```bash
cd collyrida/Caliber-User-SDK
```

**Steg 1. Bevisa att maskinen kör (inga nycklar, inget nät).**

```bash
bun demo/live-collyrida.mjs
```

Detta startar leksaksbatteriet: åtta förmågor, var och en prövad mot ett på förhand känt svar. Förvänta `DUMMY-TOY-OK faculties=8`. Inget lämnar din maskin. "Leverantören" är spelad.

**Steg 2. Kör alla testsviterna (fortfarande offline).**

```bash
bun test
```

Förvänta `810 pass / 0 fail`. Sedan leverantörsdrivern:

```bash
cd ../Caliber-Provider-SDK && bun test
```

Förvänta `128 pass / 0 fail`.

**Steg 3. Kör leverantörens proof-of-work-batteri (offline).**

```bash
for p in pow-governor pow-laws pow-fleet pow-retry pow-mcp probe-tin; do bun demo/$p.mjs; done
```

Sex körningar, sex `OK`-rader. Varje övar en äkta förmåga mot den skeppade bygget: guvernören, lagarna, flottan, upprepningarna, MCP och trafikklasserna. Råprotokoll från en grön körning ligger i `collyrida/docs/pow/` för jämförelse rad för rad.

**Steg 4. Ta en äkta omgång (kräver `cpa-gui`-spåret).**

```bash
bun demo/live-collyrida.mjs
```

Med en live-nyckel hänger detta två äkta omgångar på leksaken och skriver ut `DUMMY-LIVE-OK turns=2`: den uppmätta räkningen svarar mot den som leverantören sände. Båda gångerna.

**Steg 5. Besök varje förmåga en gång.** Resten av denna fil är turen: en trippel per förmåga. Vad det är, vad det gör för dig, och det första att pröva. Läs uppifrån och ner, eller hoppa till det som gick sönder.

## Maskinen, förmåga för förmåga

### E1 · Guvernören: räkningens väktare

- **Vad det är:** Delen som räknar dina token och bestämmer hur länge varje förfrågan väntar innan den ger sig av.
- **Vad det gör för dig:** En räkning per omgång, som svarar mot leverantörens egen räkning. Aldrig dubbel, aldrig hemligt mer.
- **Pröva först:** `bun demo/pow-governor.mjs`. Se hur `charged=604` exakt svarar mot en känd räkning på 604.

### E2 · YeahLaw: fönstret som andas

- **Vad det är:** En regel som öppnar ett "fönster" (hur mycket du får sända) när vägen är fri och smalnar det när den tätnar.
- **Vad det gör för dig:** Snabb när fri, långsam när tät. Automatiskt, utan en ratt att lära.
- **Pröva först:** `bun demo/pow-laws.mjs`. `clean=16 afterLoss=…` visar fönstret som faller samman vid trassel men håller sina gränser.

### E3 · CoDel: köns vakt

- **Vad det är:** En känsel som märker när förfrågningar börjar köa och lägger in en liten väntan *före* kön bildas.
- **Vad det gör för dig:** Eftersom du bromsade ett steg före når leverantören aldrig avvisningspunkten.
- **Pröva först:** Samma `pow-laws`-körning. `clean=0ms busy=…ms` bevisar att fri trafik inget väntar och kötrafik väntar rättvist.

### E4 · Welford: spridningsmätaren

- **Vad det är:** En löpande mätning av hur *svängiga* omloppstiderna är, inte bara hur långsamma i snitt.
- **Vad det gör för dig:** Skiljer en äkta kö under uppbyggnad från ett brusigt prov, så att CoDel reagerar på sanning, inte på brus.
- **Pröva först:** Samma `pow-laws`-körning. `mean=50.5 var=841.67` svarar mot det exakta lärobokssvaret för talen 1 till 100.

### E5 · CAKE: den rättvisa delaren

- **Vad det är:** Regeln som delar din tillåtna hastighet mellan trafikklasser: förgrund får mest, bakgrund hälften, mätsonder minst (100 / 50 / 12).
- **Vad det gör för dig:** Din interaktiva chatt svälter aldrig för att ett bakgrundsjobb är hungrigt.
- **Pröva först:** Samma `pow-laws`-körning. `shares=37037/18518/4444` är den exakta delningen av 60 000 token i tre.

### E6 · FlowQueue: startramperna

- **Vad det är:** En väntkö där varje flöde får sin ramp, så att tempofasta förfrågningar ger sig av spridda i stället för i flock.
- **Vad det gör för dig:** Ingen dånande hjord. Tio färdiga förfrågningar ger sig av en efter en, punktligt.
- **Pröva först:** `bun demo/pow-governor.mjs`. `order 12, slot 1020` visar två förfrågningar som ger sig av i ordning, 20 ms isär.

### E7 · Kuvertet: din egen budget

- **Vad det är:** Din personliga övre gräns (hur många token per minut, hur mycket topp, hur länge du väntar), inbäddad *i* leverantörens övre gräns. Din kan bara vara mindre, aldrig större.
- **Vad det gör för dig:** Du förklarar "det är allt jag vill spendera" och maskinen håller dig till det. Leverantörens summa fortsätter att begränsa allt, men därinne är din frihet fullständig.
- **Pröva först:** `bun demo/pow-governor.mjs`. `clamp 10000/20000/500` visar en glupsk förfrågan som hämtas tillbaka i sin inhägnad.

### E8 · Klustret: ett tak över många maskiner

- **Vad det är:** En budget som många processer eller servrar delar, så att tio maskiner inte var och en spenderar full hastighet ("N × budget"-felet).
- **Vad det gör för dig:** Kör en flotta utan att multiplicera din räkning med antalet lådor.
- **Pröva först:** `bun demo/pow-fleet.mjs`. `skew=37037/18518/4444` delar 60 000 mellan tre medlemmar, utan rest.

### E9 · Poolen: undanledningsfördelaren

- **Vad det är:** En lista över servrar där felande avväljs för en paus och sedan återtas. Utom den sista friska, som aldrig går ur drift.
- **Vad det gör för dig:** En död server får efter 3 fel ingen trafik mer, och du står aldrig utan mål.
- **Pröva först:** Samma `pow-fleet`-körning. `2 holds, 3 demotes, 4999 out, 5000 back` spikar tröskel och paus exakt.

### E10 · Rapporten: den ärliga instrumentbrädan

- **Vad det är:** En ögonblicksbild av varje server plus en Prometheus-skrapning (det standardformat som övervakningsverktyg läser).
- **Vad det gör för dig:** Operatörer ser vad som hände. Och vad som saknar data *utelämnas*, visas aldrig som en lögnaktig nolla.
- **Pröva först:** Samma `pow-fleet`-körning. `fresh=0 rows` bevisar att en färsk pool inget rapporterar i stället för falska tal.

### E11 · Plåtklasserna: tre trafikarter

- **Vad det är:** Varje förfrågan bär en av tre etiketter: *interactive* (förgrundschatt, som standard tempofri), *bulk* (bakgrundsarbete, alltid tempofast), *probe* (små mätsonder, många och tunna).
- **Vad det gör för dig:** Ett ord, etiketten, utlöser hela kedjan: vikt, andel, hastighet, väntan, ramp. Säg vad trafiken *är* och maskinen behandlar den därefter.
- **Pröva först:** `bun demo/probe-tin.mjs` (leverantörsdrivern). `interactive=100/4 bulk=50/8 probe=12/16` nämner varje klass.

### E12 · Upprepningsadaptern: det hövliga andra försöket

- **Vad det är:** En inpackning som återsänder en misslyckad förfrågan just vid de fel som är upprepningen värda (429, 500, 503, 504, 529), varje gång väntande dubbelt så länge, och alltid lydande serverns "försök-igen-efter"-vink.
- **Vad det gör för dig:** Flyktiga hickningar läker sig själva; en `400` (ditt fel) upprepas aldrig, så felaktiga förfrågningar misslyckas snabbt.
- **Pröva först:** `bun demo/pow-retry.mjs`. `3 calls, ok` visar två fel som blir till ett svar.

### E13 · Slingupprepning: andra chanser för hela omgångar

- **Vad det är:** När en AI-agent kör en omgång i flera steg och ett steg misslyckas upprepbart, spelar slingan om omgången (upp till 3 försök).
- **Vad det gör för dig:** En 429 mitt i tung eftertanke kastar inte bort eftertanken.
- **Pröva först:** Samma `pow-retry`-körning. `recovered after 2 calls, wall=…ms` bevisar att en servervink på 3 sekunder ärades, inte ignorerades.

### E14 · Sömupprepning: andra chanser för enskilda sändningar

- **Vad det är:** Samma upprepningstanke ett lager djupare: en enskild sändning som träffar 429/500/503/504/529 tempofästs på nytt och sänds (upp till 2 upprepningar), efter att först ha fått det misslyckade försökets budget efterskänkt.
- **Vad det gör för dig:** Även anropare utan slinga får transportupprepning. Och skiktningen är sträng (slingan upprepar omgångar, sömmen upprepar sändningar), så värst tänkbart är 3×3 tempofasta sändningar, aldrig en hammare.
- **Pröva först:** Samma `pow-retry`-körning. `429-then-200 answers in 2 attempts` mot en lokal skenserver.

### E15 · Felen: misslyckande med namn

- **Vad det är:** Varje fel bär ett typat namn (`429`, `timeout`, `connection refused`…) i stället för en gåtfull sträng.
- **Vad det gör för dig:** Din kod skiljer "försök igen senare" från "reparera förfrågan" genom att läsa namnet.
- **Pröva först:** `bun test test/caliber-errors.test.ts` (användardrivern). 100 % av felfilen täcks av tester.

### E16 · Tjänsten: dörren till maskinrummet

- **Vad det är:** Det ena föremålet som allt det övriga hänger på, byggt på Effect-biblioteket (lyxlöften med superkrafter).
- **Vad det gör för dig:** En dörr att knacka på: tempo, avräkning, efterskänkning, statistik. Allt från E1 till E15 svarar genom den.
- **Pröva först:** Varje sond ovan knackar på denna dörr; där finns inget eget steg, just det är poängen.

## Adaptern: där maskinen rör AI:n

### A1 · Sömhämtning: varje förfrågan, reglerad

- **Vad det är:** En inpackning av den vanliga webbförfrågningsfunktionen: tempo först, körampsförvärv, sändning, omloppsmätning, räkning av varje avslag.
- **Vad det gör för dig:** Sätt den där den nakna funktionen satt och varje förfrågan som går därigenom formas. Inget annat ändras.
- **Pröva först:** Leksaksbatteriets första förmåga. `bun demo/live-collyrida.mjs` skriver ut sömkontrollen före alla live-anrop.

### A2 · Den styrda modellen: räkningens tillsyn

- **Vad det är:** En inpackning av ett AI-modellobjekt som läser leverantörens egen tokenräkning efter varje omgång och avräknar just den.
- **Vad det gör för dig:** Löftet "en räkning per omgång" (E1) håller även när förfrågningsestimatet var fel. Leverantörens tal vinner, alltid.
- **Pröva först:** Räkningsfiguren. Öppna `Caliber-User-SDK/eval/svg/13-two-ledgers.svg`: charged == billed, omgång efter omgång.

### A3 · Fabrikerna: en styrd klient på en rad

- **Vad det är:** `createCaliberProvider` och `createCaliberCompatibleProvider`: ge dem nyckel och adress, få en klient med hela maskinen påhängd.
- **Vad det gör för dig:** Tio sekunders adoption. En import, ett anrop, styrd.
- **Pröva först:** `bun demo/pow-retry.mjs` bygger en mot ett lokalt skensystem. Läs de 20 raderna, det är hela handledningen.

### A4 · Anthropic-adaptern: en andra dialekt

- **Vad det är:** Samma söm som talar Anthropic-meddelandeform i stället för OpenAI-form.
- **Vad det gör för dig:** Byt leverantör utan att byta regulator.
- **Pröva först:** `bun demo/explore-5-fringe.mjs` (användardrivern). Röktestet bygger den och kollar dess form. (Ännu inga live-omgångar: direkta Anthropic-anrop väntar på explicit klartecken.)

### A5 · Strömparsarna: trådens läsare

- **Vad det är:** Översättare som omsätter leverantörens strömmande byte (server-sända händelser) till rena textbitar, tankebitar och slutorsaker. För OpenAI, OpenAI-kompatibel och Anthropic.
- **Vad det gör för dig:** Tankekedjan anländer hel och i ordning (den nakna OpenAI-vägen tappar den helt. 0 av 2 omgångar i våra mätningar).
- **Pröva först:** `bun test test/caliber-wire.test.ts`. Trådformatet, spikat bit för bit.

### A6 · Den styrda slingan: en agent med eget tempo

- **Vad det är:** En AI-agentslinga (tänk → handla → iaktta, upprepa) med guvernören innanför: varje steg tempofast, varje fel efterskänkt eller upprepat.
- **Vad det gör för dig:** Långa agentlopp som varken hamrar leverantören eller dör vid första 429.
- **Pröva först:** `bun demo/explore-R2-loop-reducer.mjs`. Sju äkta slinghändelser vikta in i synligt tillstånd.

### A7 · Den styrda LLM-adaptern: slingans bokhållare

- **Vad det är:** Stycket innanför slingan som sätter tempo före varje steg, efterskänker misslyckade steg och känner på strömmen för att mäta.
- **Vad det gör för dig:** Steg som inget köpte kostar inget.
- **Pröva först:** `bun test test/caliber-governed-llm-adapter.test.ts`. Tempo, efterskänkning, kännande, varje spikat.

### A8 · Chattreduceraren: samtal som rent tillstånd

- **Vad det är:** En liten tillståndsmaskin som viker en ström av chatthändelser (text, tankar, verktygsanrop, slut) till ett prydligt samtalsobjekt.
- **Vad det gör för dig:** Den som visar chatten läser ett objekt, inte en händelsestorm. (Bevisat korrekt i Lean, alla 20 satser.)
- **Pröva först:** R2-sonden ovan slutar med text närvarande, förbrukning exakt 10 in / 20 ut, tillstånd vilande-och-färdigt.

### A9 · MCP över stdio: verktyg på din maskin

- **Vad det är:** En klient till modellkontextprotokollet som talar med verktygsservrar över standard in/ut (det klassiska sättet program talar med varandra på).
- **Vad det gör för dig:** Din agent kan anropa lokala verktyg. Och klienten rycker på axlarna åt skräprader, även 50 mitt i samtalet.
- **Pröva först:** `bun demo/pow-mcp.mjs`. `call(20,22)=42` genom avsiktligt brus.

### A10 · MCP över HTTP: verktyg på nätet

- **Vad det är:** Samma protokoll över webbförfrågningar, med sessioner: servern delar ut ett sessionsmärke, klienten bär det, rotationer antas exakt.
- **Vad det gör för dig:** Fjärrverktyg. Och glömmer servern din session återansluter klienten en gång och spelar upp en gång, svarar sedan eller säger det ärligt. (Bevisat i Lean, 11 satser.)
- **Pröva först:** Samma `pow-mcp`-körning. `404 once → recovered 39+3=42`.

### A11 · JSON-RPC: kuvertet under MCP

- **Vad det är:** Meddelandeformatet som MCP är skrivet i: varje meddelande har id, metod och argument, och svar paras på id.
- **Vad det gör för dig:** Inget direkt. Det är papperet breven är skrivna på. Täckt här för att turen ska bli fullständig.
- **Pröva först:** `bun test test/caliber-mcp.test.ts`, avsnittet `JsonRpcClient`.

### A12 · MCP-bron: serververktyg som agentverktyg

- **Vad det är:** De två världarnas sammanfogning: upptäcker en MCP-servers verktyg och presenterar varje som ett enkelt agentverktyg med namn, beskrivning och `execute`-knapp.
- **Vad det gör för dig:** Peka på en verktygsserver, få användbara verktyg. Ingen limkod.
- **Pröva först:** Samma `pow-mcp`-körning. `discovered toy_add, executed 40+2=42` från ända till ända.

## Delsystemen: maskinens bakrum

Dessa tio gör det tysta arbetet. Varje är testat, flera är bevisade i Lean, och inget kräver din uppmärksamhet förrän det kräver den.

### S1 · Agentuppsättning och tillstånd: vem får vad

- **Vad det är:** Agentidentiteter plus ett tillståndssystem (exakta och jokermatchningar) som bestämmer vilken agent som får anropa vilket verktyg.
- **Vad det gör för dig:** Många agenter, ett verktygshänge, inga olyckor.
- **Pröva först:** `bun test test/caliber-agent.test.ts`.

### S2 · Kontext: få det förflutna att passa i fönstret

- **Vad det är:** Byggare, förtätare, estimatorer och beskärningar som mäter samtalstext och pressar den så att den passar i modellens gränser.
- **Vad det gör för dig:** Långa sessioner spricker inte. Det förflutna förtätas efter mått, hackas inte i panik.
- **Pröva först:** `bun test test/caliber-estimator.test.ts`.

### S3 · Krokar: snubbeltrådar på händelser

- **Vad det är:** Små funktioner som utlöses när saker händer (ett verktyg anropat, en omgång färdig) och som kan tillåta, ändra eller stoppa.
- **Vad det gör för dig:** Räcken skrivna en gång och glömda.
- **Pröva först:** `bun test test/caliber-hook.test.ts`.

### S4 · LLM-ström och typer: svarens former

- **Vad det är:** Det delade ordförrådet för "hur ett AI-svar ser ut" (textbitar, tankebitar, förbrukningstal).
- **Vad det gör för dig:** Varje adapter talar samma svarspråk, så leverantörsbyte skriver aldrig om din kod.
- **Pröva först:** Kör innanför varje strömmad utvärdering. Inget eget att pröva, just det är poängen.

### S5 · Minne: vad agenten minns

- **Vad det är:** Lagrer (filer eller Postgres) plus relevanssökning, så att en agent kan arkivera minnen och hitta det rätta efteråt.
- **Vad det gör för dig:** Gårdagens hårt vunna faktum är dagens enradssökning.
- **Pröva först:** `bun test test/caliber-memory.test.ts`.

### S6 · Schemat: formernas form

- **Vad det är:** Rena typdefinitioner. Inget beteende, inget att köra.
- **Vad det gör för dig:** Resten av koden är enig om hur en sak ser ut. Uppräknat så att turen inget utelämnar.

### S7 · Färdigheter: veta vilken talang som passar

- **Vad det är:** En detektor som parar en uppgift med rätt talang, och ett register som håller alla talanger.
- **Vad det gör för dig:** Agenten väljer rätt talang för uppgiften i stället för en hammare för varje spik.
- **Pröva först:** `bun test test/caliber-skill.test.ts`.

### S8 · Lagring: verktyg med eget minne

- **Vad det är:** Fil- och uppgiftsverktyg på äkta lagring, plus flyttning av gamla minnen till de nya formerna.
- **Vad det gör för dig:** Verktygsresultat består och överlever uppgraderingar.
- **Pröva först:** `bun test test/caliber-storage.test.ts`.

### S9 · Verktyg: hänget där allt hänger

- **Vad det är:** Utföraren som kör verktyg, registret som räknar upp dem, och middleware (tillstånd, vitlistor) som vaktar dem.
- **Vad det gör för dig:** Ett säkert hänge: registrera ett verktyg en gång, anropa det varifrån som helst, vaktat överallt.
- **Pröva först:** `bun test test/caliber-tool.test.ts test/caliber-middleware.test.ts`.

### S10 · Slingdelarna: tänk, handla, kolla

- **Vad det är:** Agentslingan delad i namngivna faser: tänka, samla, utföra, kolla, plus det tillstånd de delar.
- **Vad det gör för dig:** Varje fas är bevisad separat i Lean (kärna, tillstånd, steg), så hela slingan står på prövade delar.
- **Pröva först:** `bun test test/caliber-loop.test.ts`.

## Vad denna fil inte täcker (med vilje)

- **Bevisen själva**: 556 satser över 38 rötter, med kvitto. Börja i `Caliber-Provider-SDK/proofs/METHOD.md`, läs sedan de Lean-filer som registrets rader nämner. Denna Noob berättar vad varje förmåga *gör*; bevisen berättar att den *måste*.
- **Pengargumentet**: varför formning sparar äkta pengar. Det är huvud-README:ns historia (Midasbankens ram), och denna fil vägrar pressa den till ett stycke.
- **Produktionstuning**: de sju inställningsvärdena och deras härledningar bor i `TUNING_DERIVATION` (`types.ts`) med en härledning per fält. Kopiera inget blint.

## Överraskningar (de besökta)

Denna översättning bär den delade figuruppsättningen (13 + 7 SVG, var och en regenererbar från sitt tryckta kommando). Och någonstans i detta förråd räknar en bank framtider du aldrig undertecknade. De gömda överraskningarna räknas inte upp här. God jakt.

---
*Engelsk mästare · trohet: tal frysta · kod fryst · varningar exakta · motto och överraskningar fria · översatt en gång per tal under dessa regler.*
