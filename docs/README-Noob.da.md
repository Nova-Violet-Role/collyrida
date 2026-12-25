<!--
SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>

SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2
-->

# Caliber README-Noob (dansk)

*Translation of [README-Noob.md](README-Noob.md). The numbers on this page were re-measured 2026-12-25; where this page and the English guide disagree, the English guide is canonical.*

![Caliber cover](cover/svg/caliber-cover.svg)

*Motto: «Den, der holder roret, betaler ikke for stormen.»*

**Til mennesker helt uden viden om SDK'er eller adaptere.** Hvis ordene "SDK", "adapter", "tempo" eller "overbelastning" intet siger dig, så begynd her. Først i én sætning: **Caliber er en regulator for AI-trafik.** Når dine programmer taler med en AI, bestemmer Caliber hvor hurtigt, hvor meget og i hvilken rækkefølge. Du bliver aldrig afvist, betaler aldrig for gentagelser og skal aldrig holde øje med en måler.

> Troskabsregler for oversættelse (gælder i hver oversættelse): målte **tal** forbliver identiske; **kommandoer og kode** forbliver byte-identiske; **advarsler** bevarer deres nøjagtige betydning; motto og overraskelser må genskabes frit.

## Den guidede tur: fra nul til reguleret på ti minutter

Du behøver kun Bun (JavaScript-starteren), intet andet. Hvert trin nedenfor er én kommando; hver udskriver ved succes en linje, der ender på `OK`.

**Trin 0. Gå ind i brugerdriveren.**

```bash
cd collyrida/Caliber-User-SDK
```

**Trin 1. Bevis, at maskinen kører (ingen nøgler, intet net).**

```bash
bun demo/live-collyrida.mjs
```

Dette starter legetøjsbatteriet: otte evner, hver afprøvet mod et på forhånd kendt svar. Forvent `DUMMY-TOY-OK faculties=8`. Intet forlader din maskine. "Udbyderen" er spillet.

**Trin 2. Kør alle testsuiterne (stadig offline).**

```bash
bun test
```

Forvent `810 pass / 0 fail`. Så udbyderdriveren:

```bash
cd ../Caliber-Provider-SDK && bun test
```

Forvent `128 pass / 0 fail`.

**Trin 3. Kør udbyderens proof-of-work-batteri (offline).**

```bash
for p in pow-governor pow-laws pow-fleet pow-retry pow-mcp probe-tin; do bun demo/$p.mjs; done
```

Seks kørsler, seks `OK`-linjer. Hver øver én ægte evne mod den udsendte bygning: guvernøren, lovene, flåden, gentagelserne, MCP og trafikklasserne. Råprotokoller fra en grøn kørsel ligger i `collyrida/docs/pow/` til sammenligning linje for linje.

**Trin 4. Tag én ægte omgang (kræver `cpa-gui`-sporet).**

```bash
bun demo/live-collyrida.mjs
```

Med en live-nøgle hægter dette to ægte omgange på legetøjet og udskriver `DUMMY-LIVE-OK turns=2`: den målte regning svarer til den, udbyderen sendte. Begge gange.

**Trin 5. Besøg hver evne én gang.** Resten af denne fil er turen: én tripel per evne. Hvad det er, hvad det gør for dig, og det første at prøve. Læs oppefra og ned, eller spring til det, der gik i stykker.

## Maskinen, evne for evne

### E1 · Guvernøren: regningens vogter

- **Hvad det er:** Delen, der tæller dine tokens og bestemmer, hvor længe hver forespørgsel venter, før den tager af sted.
- **Hvad det gør for dig:** Én regning per omgang, der svarer til udbyderens egen optælling. Aldrig dobbelt, aldrig hemmeligt mere.
- **Prøv først:** `bun demo/pow-governor.mjs`. Se, hvordan `charged=604` nøjagtigt svarer til en kendt regning på 604.

### E2 · YeahLaw: vinduet, der ånder

- **Hvad det er:** En regel, der åbner et "vindue" (hvor meget du må sende), når vejen er fri, og snævrer det, når den bliver tæt.
- **Hvad det gør for dig:** Hurtig når fri, langsom når tæt. Automatisk, uden en knap at lære.
- **Prøv først:** `bun demo/pow-laws.mjs`. `clean=16 afterLoss=…` viser vinduet, der falder sammen ved ballade, men holder sine grænser.

### E3 · CoDel: køens vagt

- **Hvad det er:** En føler, der mærker, når forespørgsler begynder at stå i kø, og lægger en lille ventetid ind, *før* køen dannes.
- **Hvad det gør for dig:** Fordi du bremsede et skridt før, når udbyderen aldrig afvisningspunktet.
- **Prøv først:** Samme `pow-laws`-kørsel. `clean=0ms busy=…ms` beviser, at fri trafik intet venter, og køtrafik venter retfærdigt.

### E4 · Welford: spredningsmåleren

- **Hvad det er:** En løbende måling af, hvor *svingende* omløbstiderne er, ikke kun hvor langsomme i snit.
- **Hvad det gør for dig:** Skelner en ægte kø under opbygning fra én støjende prøve, så CoDel reagerer på sandhed, ikke på støj.
- **Prøv først:** Samme `pow-laws`-kørsel. `mean=50.5 var=841.67` svarer til det nøjagtige lærebogssvar for tallene 1 til 100.

### E5 · CAKE: den retfærdige deler

- **Hvad det er:** Reglen, der deler din tilladte hastighed mellem trafikklasser: forgrund får mest, baggrund halvdelen, målesonder mindst (100 / 50 / 12).
- **Hvad det gør for dig:** Din interaktive chat sulter aldrig, fordi et baggrundsjob er sultent.
- **Prøv først:** Samme `pow-laws`-kørsel. `shares=37037/18518/4444` er den nøjagtige deling af 60 000 tokens i tre.

### E6 · FlowQueue: startramperne

- **Hvad det er:** En ventekø, hvor hver strøm får sin rampe, så tempofastsatte forespørgsler tager af sted spredt i stedet for i flok.
- **Hvad det gør for dig:** Ingen tordnende hjord. Ti parate forespørgsler tager af sted én efter én, punktligt.
- **Prøv først:** `bun demo/pow-governor.mjs`. `order 12, slot 1020` viser to forespørgsler, der tager af sted i orden, 20 ms fra hinanden.

### E7 · Konvolutten: dit eget budget

- **Hvad det er:** Din personlige øvre grænse (hvor mange tokens per minut, hvor meget spids, hvor længe du venter), indlejret *i* udbyderens øvre grænse. Din kan kun være mindre, aldrig større.
- **Hvad det gør for dig:** Du erklærer "det er alt, hvad jeg vil bruge", og maskinen holder dig til det. Udbyderens sum vedbliver at begrænse alt, men derinde er din frihed fuldstændig.
- **Prøv først:** `bun demo/pow-governor.mjs`. `clamp 10000/20000/500` viser en grådig forespørgsel, der hentes tilbage i sin indhegning.

### E8 · Klyngen: ét loft over mange maskiner

- **Hvad det er:** Et budget, som mange processer eller servere deler, så ti maskiner ikke hver bruger den fulde hastighed ("N × budget"-fejlen).
- **Hvad det gør for dig:** Kør en flåde uden at gange din regning med antallet af kasser.
- **Prøv først:** `bun demo/pow-fleet.mjs`. `skew=37037/18518/4444` deler 60 000 mellem tre medlemmer, uden rest.

### E9 · Pool'en: udvigelsesfordeleren

- **Hvad det er:** En liste over servere, hvor fejlende fravælges for en pause og så genoptages. Undtagen den sidste sunde, som aldrig går ud af drift.
- **Hvad det gør for dig:** En død server får efter 3 fejl ingen trafik mere, og du står aldrig uden mål.
- **Prøv først:** Samme `pow-fleet`-kørsel. `2 holds, 3 demotes, 4999 out, 5000 back` fastnagler tærskel og pause nøjagtigt.

### E10 · Rapporten: det ærlige instrumentbræt

- **Hvad det er:** Et øjebliksbillede af hver server plus et Prometheus-skrab (det standardformat, som overvågningsværktøjer læser).
- **Hvad det gør for dig:** Operatører ser, hvad der skete. Og hvad der ingen data har, *udelades*, vises aldrig som et løgnagtigt nul.
- **Prøv først:** Samme `pow-fleet`-kørsel. `fresh=0 rows` beviser, at en frisk pool intet melder i stedet for falske tal.

### E11 · Blikklasserne: tre trafikarter

- **Hvad det er:** Hver forespørgsel bærer én af tre etiketter: *interactive* (forgrundschat, som standard tempofri), *bulk* (baggrundsarbejde, altid tempofastsat), *probe* (små målepings, mange og tynde).
- **Hvad det gør for dig:** Ét ord, etiketten, udløser hele kæden: vægt, andel, hastighed, ventetid, rampe. Sig, hvad trafikken *er*, og maskinen behandler den derefter.
- **Prøv først:** `bun demo/probe-tin.mjs` (udbyderdriveren). `interactive=100/4 bulk=50/8 probe=12/16` nævner hver klasse.

### E12 · Gentagelsesadapteren: det høflige andet forsøg

- **Hvad det er:** En indpakning, der gensender en fejlet forespørgsel netop ved de fejl, der er gentagelsen værd (429, 500, 503, 504, 529), hver gang ventende dobbelt så længe, og altid adlydende serverens "prøv-igen-efter"-vink.
- **Hvad det gør for dig:** Flygtige hikke heler sig selv; en `400` (din fejl) gentages aldrig, så forkerte forespørgsler fejler hurtigt.
- **Prøv først:** `bun demo/pow-retry.mjs`. `3 calls, ok` viser to fejl, der bliver til ét svar.

### E13 · Sløjfegentagelse: anden chancer for hele omgange

- **Hvad det er:** Når en AI-agent kører en omgang i flere trin, og et trin fejler gentageligt, spiller sløjfen omgangen om (op til 3 forsøg).
- **Hvad det gør for dig:** En 429 midt i tung eftertanke kaster ikke eftertanken væk.
- **Prøv først:** Samme `pow-retry`-kørsel. `recovered after 2 calls, wall=…ms` beviser, at et servervink på 3 sekunder blev æret, ikke ignoreret.

### E14 · Sømgengentagelse: anden chancer for enkelte afsendelser

- **Hvad det er:** Samme gentagelsesidé et lag dybere: en enkelt afsendelse, der rammer 429/500/503/504/529, tempofastsættes på ny og sendes (op til 2 gentagelser), efter først at have fået det fejlslagne forsøgs budget eftergivet.
- **Hvad det gør for dig:** Selv kaldere uden sløjfe får transportgentagelse. Og lagdelingen er streng (sløjfen gentager omgange, sømmen gentager afsendelser), så værst tænkeligt er 3×3 tempofastsatte afsendelser, aldrig en hammer.
- **Prøv først:** Samme `pow-retry`-kørsel. `429-then-200 answers in 2 attempts` mod en lokal skinserver.

### E15 · Fejlene: fiasko med navn

- **Hvad det er:** Hver fejl bærer et typet navn (`429`, `timeout`, `connection refused`…) i stedet for en gådefuld streng.
- **Hvad det gør for dig:** Din kode skelner "prøv igen senere" fra "reparér forespørgslen" ved at læse navnet.
- **Prøv først:** `bun test test/caliber-errors.test.ts` (brugerdriveren). 100 % af fejlfilaen er dækket af tests.

### E16 · Tjenesten: døren til maskinrummet

- **Hvad det er:** Den ene genstand, som alt det øvrige hænger på, bygget på Effect-biblioteket (luksusløfter med superkræfter).
- **Hvad det gør for dig:** Én dør at banke på: tempo, afregning, eftergivelse, statistik. Alt fra E1 til E15 svarer gennem den.
- **Prøv først:** Hver sonde ovenfor banker på denne dør; der er intet eget trin, netop det er pointen.

## Adapteren: hvor maskinen rører AI'en

### A1 · Sømopsamling: hver forespørgsel, reguleret

- **Hvad det er:** En indpakning af den almindelige webforespørgselsfunktion: tempo først, kørampeerhvervelse, afsendelse, turmåling, optælling af hvert afslag.
- **Hvad det gør for dig:** Sæt den, hvor den nøgne funktion sad, og hver forespørgsel, der går derigennem, bliver støbt. Intet andet ændrer sig.
- **Prøv først:** Legetøjsbatteriets første evne. `bun demo/live-collyrida.mjs` udskriver sømkontrollen før alle live-kald.

### A2 · Den styrede model: regningens tilsyn

- **Hvad det er:** En indpakning af et AI-modelobjekt, der læser udbyderens egen tokenoptælling efter hver omgang og afregner netop den.
- **Hvad det gør for dig:** Løftet "én regning per omgang" (E1) holder, selv når forespørgselsestimatet var forkert. Udbyderens tal vinder, altid.
- **Prøv først:** Regningsfiguren. Åbn `Caliber-User-SDK/eval/svg/13-two-ledgers.svg`: charged == billed, omgang efter omgang.

### A3 · Fabrikkerne: en styret klient på én linje

- **Hvad det er:** `createCaliberProvider` og `createCaliberCompatibleProvider`: giv dem nøgle og adresse, få en klient med hele maskinen hæftet på.
- **Hvad det gør for dig:** Ti-sekunders adoption. Én import, ét kald, styret.
- **Prøv først:** `bun demo/pow-retry.mjs` bygger én mod et lokalt skinsystem. Læs de 20 linjer, det er hele vejledningen.

### A4 · Anthropic-adapteren: en anden dialekt

- **Hvad det er:** Samme søm, der taler Anthropic-meddelelsesform i stedet for OpenAI-form.
- **Hvad det gør for dig:** Skift udbyder uden at skifte regulator.
- **Prøv først:** `bun demo/explore-5-fringe.mjs` (brugerdriveren). Røgtesten bygger den og tjekker dens form. (Endnu ingen live-omgange: direkte Anthropic-kald venter på eksplicit go.)

### A5 · Strømparserne: ledningens læsere

- **Hvad det er:** Oversættere, der omsætter udbyderens strømmende bytes (server-sendte begivenheder) til rene tekststykker, tankestykker og slutårsager. Til OpenAI, OpenAI-kompatibel og Anthropic.
- **Hvad det gør for dig:** Tankekæden ankommer hel og i orden (den nøgne OpenAI-vej taber den hel. 0 af 2 omgange i vores målinger).
- **Prøv først:** `bun test test/caliber-wire.test.ts`. Ledningsformatet, fastnaglet stykke for stykke.

### A6 · Den styrede sløjfe: en agent med eget tempo

- **Hvad det er:** En AI-agentsløjfe (tænk → handl → iagttag, gentag) med guvernøren indenfor: hvert trin tempofastsat, hver fejl eftergivet eller gentaget.
- **Hvad det gør for dig:** Lange agentløb, der hverken hamrer udbyderen eller dør ved den første 429.
- **Prøv først:** `bun demo/explore-R2-loop-reducer.mjs`. Syv ægte sløjfebegivenheder foldet ind i synlig tilstand.

### A7 · Den styrede LLM-adapter: sløjfens bogholder

- **Hvad det er:** Stykket inden i sløjfen, der sætter tempo før hvert trin, eftergiver mislykkede trin og mærker strømmen for at måle.
- **Hvad det gør for dig:** Trin, der intet købte, koster intet.
- **Prøv først:** `bun test test/caliber-governed-llm-adapter.test.ts`. Tempo, eftergivelse, mærkning, hver fastnaglet.

### A8 · Chatreduktøren: samtale som ren tilstand

- **Hvad det er:** En lille tilstandsmaskine, der folder en strøm af chatbegivenheder (tekst, tanker, værktøjskald, slut) ind i ét pænt samtaleobjekt.
- **Hvad det gør for dig:** Den, der viser chatten, læser ét objekt, ikke en begivenhedsstorm. (Bevist korrekt i Lean, alle 20 sætninger.)
- **Prøv først:** R2-sonden ovenfor ender med tekst til stede, forbrug nøjagtigt 10 ind / 20 ud, tilstand hvilende-og-færdig.

### A9 · MCP over stdio: værktøjer på din maskine

- **Hvad det er:** En klient til modelkontekstprotokollen, der taler med værktøjsservere over standard ind/ud (den klassiske måde, programmer taler med hinanden på).
- **Hvad det gør for dig:** Din agent kan kalde lokale værktøjer. Og klienten trækker på skuldrene ad skraldelinjer, selv 50 midt i samtalen.
- **Prøv først:** `bun demo/pow-mcp.mjs`. `call(20,22)=42` gennem forsætlig støj.

### A10 · MCP over HTTP: værktøjer på nettet

- **Hvad det er:** Samme protokol over webforespørgsler, med sessioner: serveren uddeler et sessionsmærke, klienten bærer det, rotationer vedtages nøjagtigt.
- **Hvad det gør for dig:** Fjerne værktøjer. Og glemmer serveren din session, genforbinder klienten én gang og afspiller én gang, svarer så eller siger det ærligt. (Bevist i Lean, 11 sætninger.)
- **Prøv først:** Samme `pow-mcp`-kørsel. `404 once → recovered 39+3=42`.

### A11 · JSON-RPC: konvolutten under MCP

- **Hvad det er:** Beskedformatet, som MCP er skrevet i: hver besked har id, metode og argumenter, og svar parres på id.
- **Hvad det gør for dig:** Intet direkte. Det er papiret, brevene er skrevet på. Dækket her, for at turen bliver fuldstændig.
- **Prøv først:** `bun test test/caliber-mcp.test.ts`, afsnittet `JsonRpcClient`.

### A12 · MCP-broen: serverværktøjer som agentværktøjer

- **Hvad det er:** De to verdeners sammenføjning: opdager en MCP-servers værktøjer og præsenterer hvert som et enkelt agentværktøj med navn, beskrivelse og `execute`-knap.
- **Hvad det gør for dig:** Peg på en værktøjsserver, få brugbare værktøjer. Ingen limkode.
- **Prøv først:** Samme `pow-mcp`-kørsel. `discovered toy_add, executed 40+2=42` fra ende til anden.

## Delsystemerne: maskinens baglokaler

Disse ti gør det stille arbejde. Hver er testet, flere er bevist i Lean, og ingen kræver din opmærksomhed, før den kræver den.

### S1 · Agentopsætning og tilladelser: hvem må hvad

- **Hvad det er:** Agentidentiteter plus et tilladelsessystem (nøjagtige og jokermatch), der bestemmer, hvilken agent der må kalde hvilket værktøj.
- **Hvad det gør for dig:** Mange agenter, ét værktøjsophæng, ingen uheld.
- **Prøv først:** `bun test test/caliber-agent.test.ts`.

### S2 · Kontekst: få fortiden til at passe i vinduet

- **Hvad det er:** Byggere, fortættere, estimatorer og beskærere, der måler samtaletekst og presser den, så den passer i modellens grænser.
- **Hvad det gør for dig:** Lange sessioner springer ikke. Fortiden fortættes efter mål, hakkes ikke i panik.
- **Prøv først:** `bun test test/caliber-estimator.test.ts`.

### S3 · Kroge: snubletråde på begivenheder

- **Hvad det er:** Små funktioner, der udløses, når ting sker (et værktøj kaldt, en omgang færdig), og som kan tillade, ændre eller standse.
- **Hvad det gør for dig:** Gelændere skrevet én gang og glemt.
- **Prøv først:** `bun test test/caliber-hook.test.ts`.

### S4 · LLM-strøm og typer: svarenes former

- **Hvad det er:** Det delte ordforråd for "hvordan et AI-svar ser ud" (tekststykker, tankestykker, forbrugstal).
- **Hvad det gør for dig:** Hver adapter taler samme svarsprog, så udbyderskift aldrig genskriver din kode.
- **Prøv først:** Kører inden i hver streamet evaluering. Intet eget at prøve, netop det er pointen.

### S5 · Hukommelse: hvad agenten husker

- **Hvad det er:** Lagrer (filer eller Postgres) plus relevanssøgning, så en agent kan arkivere minder og finde det rette bagefter.
- **Hvad det gør for dig:** Gårsdagens hårdt vundne kendsgerning er dagens enlinjesøgning.
- **Prøv først:** `bun test test/caliber-memory.test.ts`.

### S6 · Skemaet: formernes form

- **Hvad det er:** Rene typedefinitioner. Ingen adfærd, intet at køre.
- **Hvad det gør for dig:** Resten af koden er enig om, hvordan en ting ser ud. Opført, så turen intet udelader.

### S7 · Evner: vide, hvilket talent der passer

- **Hvad det er:** En detektor, der parrer en opgave med det rette talent, og et register, der holder alle talenter.
- **Hvad det gør for dig:** Agenten vælger det rette talent til opgaven i stedet for én hammer til hvert søm.
- **Prøv først:** `bun test test/caliber-skill.test.ts`.

### S8 · Lagring: værktøjer med egen hukommelse

- **Hvad det er:** Fil- og opgaveværktøjer på ægte lagring, plus flytning af gamle minder til de nye former.
- **Hvad det gør for dig:** Værktøjsresultater består og overlever opgraderinger.
- **Prøv først:** `bun test test/caliber-storage.test.ts`.

### S9 · Værktøjer: ophænget, hvor alt hænger

- **Hvad det er:** Udføreren, der kører værktøjer, registret, der opfører dem, og middleware (tilladelser, hvidlister), der vogter dem.
- **Hvad det gør for dig:** Ét sikkert ophæng: registrér et værktøj én gang, kald det hvorfra som helst, vogtet overalt.
- **Prøv først:** `bun test test/caliber-tool.test.ts test/caliber-middleware.test.ts`.

### S10 · Sløjfedelene: tænk, handl, tjek

- **Hvad det er:** Agentsløjfen delt i navngivne faser: tænke, samle, udføre, tjekke, plus den tilstand, de deler.
- **Hvad det gør for dig:** Hver fase er bevist særskilt i Lean (kerne, tilstand, trin), så hele sløjfen står på afprøvede dele.
- **Prøv først:** `bun test test/caliber-loop.test.ts`.

## Hvad denne fil ikke dækker (med vilje)

- **Beviserne selv**: 556 sætninger over 38 rødder, med kvittering. Begynd i `Caliber-Provider-SDK/proofs/METHOD.md`, læs så de Lean-filer, som registers linjer nævner. Denne Noob fortæller, hvad hver evne *gør*; beviserne fortæller, at den *skal*.
- **Pengeargumentet**: hvorfor støbning sparer ægte penge. Det er hoved-README'ens historie (Midas-bankens ramme), og denne fil nægter at presse den ned i ét afsnit.
- **Produktionstuning**: de syv opsætningsværdier og deres udledninger bor i `TUNING_DERIVATION` (`types.ts`) med én udledning per felt. Kopiér intet blindt.

## Overraskelser (de besøgte)

Denne oversættelse bærer det delte figursæt (13 + 7 SVG, hver regenererbar fra sin trykte kommando). Og et sted i dette depot tæller en bank fremtider, du aldrig underskrev. De skjulte overraskelser opføres ikke her. God jagt.

---
*Engelsk mester · troskab: tal frosne · kode frosset · advarsler nøjagtige · motto og overraskelser frie · oversat én gang per tale under disse regler.*
