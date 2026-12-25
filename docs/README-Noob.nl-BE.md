<!--
SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>

SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2
-->

# Caliber README-Noob (Belgisch-Nederlands)

*Translation of [README-Noob.md](README-Noob.md). The numbers on this page were re-measured 2026-12-25; where this page and the English guide disagree, the English guide is canonical.*

![Caliber cover](cover/svg/caliber-cover.svg)

*Motto: «Wie het roer vasthoudt, betaalt de storm niet.»*

**Voor mensen helemaal zonder kennis van SDK's of adapters.** Als de woorden "SDK", "adapter", "tempo" of "overbelasting" je niets zeggen, begin dan hier. Eerst in één zin: **Caliber is een regelaar voor AI-verkeer.** Wanneer je programma's met een AI praten, bepaalt Caliber hoe snel, hoeveel en in welke volgorde. Je wordt nooit geweigerd, betaalt nooit voor herhalingen en moet nooit een meter bewaken.

> Trouwregels van de vertaling (gelden in elke vertaling): gemeten **getallen** blijven gelijk; **commando's en code** blijven bytegelijk; **waarschuwingen** behouden hun precieze betekenis; motto en verrassingen mogen vrij opnieuw worden gemaakt.

## De rondleiding met gids: van nul naar geregeld in tien minuten

Je hebt alleen Bun nodig (de JavaScript-starter), verder niets. Elke stap hieronder is één commando; elk drukt bij succes een regel af die op `OK` eindigt.

**Stap 0. Ga de gebruikersdriver binnen.**

```bash
cd collyrida/Caliber-User-SDK
```

**Stap 1. Bewijs dat de machine loopt (geen sleutels, geen net).**

```bash
bun demo/live-collyrida.mjs
```

Dit start de speelgoedbatterij: acht bekwaamheden, elk getoetst aan een vooraf bekend antwoord. Verwacht `DUMMY-TOY-OK faculties=8`. Niets verlaat je machine. De "aanbieder" is gespeeld.

**Stap 2. Laat alle testsuites lopen (nog altijd offline).**

```bash
bun test
```

Verwacht `810 pass / 0 fail`. Dan de aanbiederdriver:

```bash
cd ../Caliber-Provider-SDK && bun test
```

Verwacht `128 pass / 0 fail`.

**Stap 3. Laat de proof-of-work-batterij van de aanbieder lopen (offline).**

```bash
for p in pow-governor pow-laws pow-fleet pow-retry pow-mcp probe-tin; do bun demo/$p.mjs; done
```

Zes runs, zes `OK`-regels. Elke oefent één echte bekwaamheid tegen de verscheepte bouw: de gouverneur, de wetten, de vloot, de herhalingen, MCP en de verkeersklassen. Ruwe protocollen van een groene run liggen in `collyrida/docs/pow/`, voor vergelijking regel per regel.

**Stap 4. Draai één echte ronde (heeft het `cpa-gui`-spoor nodig).**

```bash
bun demo/live-collyrida.mjs
```

Met een live-sleutel hangt dit twee echte rondes aan het speelgoed en drukt het `DUMMY-LIVE-OK turns=2` af: de gemeten rekening is gelijk aan de door de aanbieder gestuurde. Beide keren.

**Stap 5. Bezoek elke bekwaamheid één keer.** De rest van dit bestand is de rondleiding: een drietal per bekwaamheid. Wat het is, wat het voor je doet, en het eerste om te proberen. Lees van boven naar beneden, of spring naar wat stuk is gegaan.

## De machine, bekwaamheid per bekwaamheid

### E1 · De gouverneur: de wachter van de rekening

- **Wat het is:** Het deel dat je tokens telt en bepaalt hoe lang elke aanvraag wacht voor ze vertrekt.
- **Wat het voor je doet:** Eén rekening per ronde, gelijk aan de eigen telling van de aanbieder. Nooit dubbel, nooit stiekem meer.
- **Probeer eerst:** `bun demo/pow-governor.mjs`. Zie hoe `charged=604` precies gelijk is aan een bekende rekening van 604.

### E2 · YeahLaw: het venster dat ademt

- **Wat het is:** Een regel die een "venster" (hoeveel je mag sturen) opent als de weg vrij is, en het vernauwt als hij dichtslibt.
- **Wat het voor je doet:** Snel als vrij, traag als dicht. Automatisch, zonder een knop om te leren.
- **Probeer eerst:** `bun demo/pow-laws.mjs`. `clean=16 afterLoss=…` toont het venster dat bij ambras instort maar zijn grenzen houdt.

### E3 · CoDel: de wacht van de rij

- **Wat het is:** Een voeler die merkt wanneer aanvragen beginnen aan te schuiven, en een kleine wachttijd inlegt *voor* de rij ontstaat.
- **Wat het voor je doet:** Omdat jij een stap vroeger remde, bereikt de aanbieder nooit het weigeringspunt.
- **Probeer eerst:** Dezelfde `pow-laws`-run. `clean=0ms busy=…ms` bewijst dat vrij verkeer niets wacht en rijverkeer eerlijk wacht.

### E4 · Welford: de spreidingsmeter

- **Wat het is:** Een lopende meting van hoe *wisselvallig* de omlooptijden zijn, niet alleen hoe traag gemiddeld.
- **Wat het voor je doet:** Onderscheidt een echte rij in wording van één ruizig staal, zodat CoDel op waarheid reageert, niet op ruis.
- **Probeer eerst:** Dezelfde `pow-laws`-run. `mean=50.5 var=841.67` is gelijk aan het precieze leerboekantwoord voor de getallen 1 tot 100.

### E5 · CAKE: de eerlijke deler

- **Wat het is:** De regel die je toegelaten snelheid over verkeersklassen verdeelt: voorgrond krijgt het meest, achtergrond de helft, meetsondes het minst (100 / 50 / 12).
- **Wat het voor je doet:** Je interactieve chat verhongert nooit omdat een achtergrondtaak honger heeft.
- **Probeer eerst:** Dezelfde `pow-laws`-run. `shares=37037/18518/4444` is de precieze deling van 60 000 tokens door drie.

### E6 · FlowQueue: de starthellingen

- **Wat het is:** Een wachtrij waar elke stroom zijn helling krijgt, zodat getempode aanvragen verspreid vertrekken in plaats van in troep.
- **Wat het voor je doet:** Geen donderende kudde. Tien klare aanvragen vertrekken één na één, stipt.
- **Probeer eerst:** `bun demo/pow-governor.mjs`. `order 12, slot 1020` toont twee aanvragen die op volgorde vertrekken, 20 ms uit elkaar.

### E7 · De envelop: je eigen budget

- **Wat het is:** Je persoonlijke bovengrens (hoeveel tokens per minuut, hoeveel piek, hoe lang je wacht), ingebed *in* de bovengrens van de aanbieder. De jouwe kan alleen kleiner zijn, nooit groter.
- **Wat het voor je doet:** Je verklaart "dit is alles wat ik wil uitgeven", en de machine houdt je eraan. De som van de aanbieder blijft alles begrenzen, maar daarbinnen is je vrijheid volledig.
- **Probeer eerst:** `bun demo/pow-governor.mjs`. `clamp 10000/20000/500` toont een gulzige aanvraag die in haar omheining wordt teruggehaald.

### E8 · De cluster: één dak boven vele machines

- **Wat het is:** Een budget dat vele processen of servers delen, zodat tien machines niet elk de volle snelheid uitgeven ("N × budget"-fout).
- **Wat het voor je doet:** Drijf een vloot zonder je rekening met het aantal dozen te vermenigvuldigen.
- **Probeer eerst:** `bun demo/pow-fleet.mjs`. `skew=37037/18518/4444` deelt 60 000 over drie leden, zonder rest.

### E9 · De pool: de uitwijkverdeler

- **Wat het is:** Een lijst van servers waar falende voor een pauze worden afverkozen en dan weer opgenomen. Behalve de laatste gezonde, die nooit buiten bedrijf gaat.
- **Wat het voor je doet:** Een dode server krijgt na 3 fouten geen verkeer meer, en jij staat nooit zonder doel.
- **Probeer eerst:** Dezelfde `pow-fleet`-run. `2 holds, 3 demotes, 4999 out, 5000 back` nagelt drempel en pauze precies vast.

### E10 · Het rapport: het eerlijke dashboard

- **Wat het is:** Een kiek van elke server plus een Prometheus-schraap (het standaardformaat dat bewakingsgereedschap leest).
- **Wat het voor je doet:** Uitbaters zien wat er gebeurd is. En wat geen gegevens heeft, wordt *overgeslagen*, nooit als leugenachtige nul getoond.
- **Probeer eerst:** Dezelfde `pow-fleet`-run. `fresh=0 rows` bewijst dat een verse pool in plaats van valse getallen niets meldt.

### E11 · De blikklassen: drie verkeerssoorten

- **Wat het is:** Elke aanvraag draagt een van drie etiketten: *interactive* (voorgrondchat, standaard tempovrij), *bulk* (achtergrondwerk, altijd getempood), *probe* (kleine meetsondes, vele en dunne).
- **Wat het voor je doet:** Eén woord, het etiket, lost de hele keten uit: gewicht, aandeel, snelheid, wachttijd, helling. Zeg wat het verkeer *is*, en de machine behandelt het daarnaar.
- **Probeer eerst:** `bun demo/probe-tin.mjs` (de aanbiederdriver). `interactive=100/4 bulk=50/8 probe=12/16` noemt elke klasse.

### E12 · De herhalingsadapter: de beleefde tweede poging

- **Wat het is:** Een huls die een mislukte aanvraag precies bij de fouten die de herhaling waard zijn (429, 500, 503, 504, 529) opnieuw stuurt, elke keer dubbel zo lang wachtend, en altijd de "probeer-opnieuw-na"-wenk van de server gehoorzamend.
- **Wat het voor je doet:** Vluchtige hik geneest zichzelf; een `400` (jouw fout) wordt nooit herhaald, zodat foute aanvragen snel mislukken.
- **Probeer eerst:** `bun demo/pow-retry.mjs`. `3 calls, ok` toont twee fouten die één antwoord worden.

### E13 · De lusherhaling: tweede kansen voor hele rondes

- **Wat het is:** Wanneer een AI-agent een ronde in meerdere stappen draait en een stap herhaalbaar mislukt, speelt de lus de ronde opnieuw (tot 3 pogingen).
- **Wat het voor je doet:** Een 429 midden in zwaar nadenken gooit het nadenken niet weg.
- **Probeer eerst:** Dezelfde `pow-retry`-run. `recovered after 2 calls, wall=…ms` bewijst dat een serverwenk van 3 seconden geëerd werd, niet genegeerd.

### E14 · De naadherhaling: tweede kansen voor enkele zendingen

- **Wat het is:** Dezelfde herhalingsgedachte een laag dieper: een enkele zending die op 429/500/503/504/529 botst, wordt opnieuw getempood en gestuurd (tot 2 herhalingen), nadat haar eerst het budget van de mislukte poging werd kwijtgescholden.
- **Wat het voor je doet:** Ook roepers zonder lus krijgen transportherhaling. En de gelaagdheid is streng (de lus herhaalt rondes, de naad herhaalt zendingen), zodat er in het ergste geval 3×3 getempode zendingen vallen, nooit een hamer.
- **Probeer eerst:** Dezelfde `pow-retry`-run. `429-then-200 answers in 2 attempts` tegen een plaatselijke schijnserver.

### E15 · De fouten: mislukken met een naam

- **Wat het is:** Elke fout draagt een getypte naam (`429`, `timeout`, `connection refused`…) in plaats van een raadselachtige tekenreeks.
- **Wat het voor je doet:** Je code onderscheidt "probeer later opnieuw" van "herstel de aanvraag" door de naam te lezen.
- **Probeer eerst:** `bun test test/caliber-errors.test.ts` (de gebruikersdriver). 100% van het foutenbestand is door tests gedekt.

### E16 · De dienst: de deur naar de machinekamer

- **Wat het is:** Het ene voorwerp waaraan al het overige hangt, gebouwd op de Effect-bibliotheek (luxebeloften met superkrachten).
- **Wat het voor je doet:** Eén deur om op te kloppen: tempo, afrekening, kwijtschelding, statistiek. Alles van E1 tot E15 antwoordt erdoor.
- **Probeer eerst:** Elke sonde hierboven klopt op deze deur; er is geen eigen stap, net dat is de grap.

## De adapter: waar de machine de AI aanraakt

### A1 · De naadhaling: elke aanvraag, geregeld

- **Wat het is:** Een huls rond de gewone webaanvraagfunctie: tempo eerst, hellingverwerving in de rij, zending, omloopmeting, telling van elke weigering.
- **Wat het voor je doet:** Zet ze waar de naakte functie zat, en elke aanvraag die erdoor gaat, wordt gevormd. Verder verandert er niets.
- **Probeer eerst:** De eerste bekwaamheid van de speelgoedbatterij. `bun demo/live-collyrida.mjs` drukt de naadcontrole af vóór alle live-roepen.

### A2 · Het geregelde model: het toezicht van de rekening

- **Wat het is:** Een huls rond een AI-modelvoorwerp dat na elke ronde de eigen tokentelling van de aanbieder leest en precies die afrekent.
- **Wat het voor je doet:** De belofte "één rekening per ronde" (E1) houdt, ook als de aanvraagsschatting fout was. Het getal van de aanbieder wint, altijd.
- **Probeer eerst:** De rekeningsfiguur. Open `Caliber-User-SDK/eval/svg/13-two-ledgers.svg`: charged == billed, ronde per ronde.

### A3 · De fabrieken: een geregelde cliënt in één regel

- **Wat het is:** `createCaliberProvider` en `createCaliberCompatibleProvider`: geef hun sleutel en adres, krijg een cliënt met de hele aangehangen machine.
- **Wat het voor je doet:** Tien seconden overname. Eén import, één roep, geregeld.
- **Probeer eerst:** `bun demo/pow-retry.mjs` bouwt er een tegen een plaatselijk schijnsysteem. Lees die 20 regels, dat is de hele handleiding.

### A4 · De Anthropic-adapter: een tweede dialect

- **Wat het is:** Dezelfde naad, die Anthropic-berichtvorm spreekt in plaats van OpenAI-vorm.
- **Wat het voor je doet:** Verwissel de aanbieder zonder de regelaar te verwisselen.
- **Probeer eerst:** `bun demo/explore-5-fringe.mjs` (de gebruikersdriver). De rooktest bouwt hem en keurt zijn vorm. (Nog geen live-rondes: rechtstreekse Anthropic-roepen wachten op een uitdrukkelijk go.)

### A5 · De stroomparsers: de lezers van de draad

- **Wat het is:** Vertalers die de stromende bytes van de aanbieder (servergezonden gebeurtenissen) in reine tekststukken, denkstukken en eindredenen omzetten. Voor OpenAI, OpenAI-compatibel en Anthropic.
- **Wat het voor je doet:** De denkketen komt heel en op volgorde aan (de naakte OpenAI-weg verliest ze helemaal. 0 van 2 rondes in onze metingen).
- **Probeer eerst:** `bun test test/caliber-wire.test.ts`. Het draadformaat, stuk per stuk vastgenageld.

### A6 · De geregelde lus: een agent met eigen tempo

- **Wat het is:** Een AI-agentlus (denk → handel → observeer, herhaal) met de gouverneur erbinnen: elke stap getempood, elke fout kwijtgescholden of herhaald.
- **Wat het voor je doet:** Lange agentruns die de aanbieder noch hameren noch aan de eerste 429 sterven.
- **Probeer eerst:** `bun demo/explore-R2-loop-reducer.mjs`. Zeven echte lusgebeurtenissen, in zichtbare toestand gevouwen.

### A7 · De geregelde LLM-adapter: de boekhouder van de lus

- **Wat het is:** Het stuk binnenin de lus dat vóór elke stap tempoot, mislukte stappen kwijtscheldt en de stroom tot meten betast.
- **Wat het voor je doet:** Stappen die niets kochten, kosten niets.
- **Probeer eerst:** `bun test test/caliber-governed-llm-adapter.test.ts`. Tempo, kwijtschelding, betasting, elk vastgenageld.

### A8 · De chatverkleiner: gesprek als reine toestand

- **Wat het is:** Een kleine toestandsmachine die een stroom van chatgebeurtenissen (tekst, gedachten, gereedschapsroepen, einde) tot een net gespreksvoorwerp vouwt.
- **Wat het voor je doet:** Wie de chat toont, leest één voorwerp, geen gebeurtenissenstorm. (In Lean correct bewezen, alle 20 zinnen.)
- **Probeer eerst:** De R2-sonde hierboven eindigt met tekst aanwezig, verbruik precies 10 binnen / 20 buiten, toestand rustend-en-klaar.

### A9 · MCP over stdio: gereedschap op je machine

- **Wat het is:** Een cliënt bij het modelcontextprotocol die met gereedschapsservers praat over standaard in/uit (de klassieke manier waarop programma's met elkaar praten).
- **Wat het voor je doet:** Je agent kan plaatselijk gereedschap roepen. En de cliënt haalt bij afvalregels de schouders op, ook bij 50 midden in het gesprek.
- **Probeer eerst:** `bun demo/pow-mcp.mjs`. `call(20,22)=42` door opzettelijke ruis.

### A10 · MCP over HTTP: gereedschap op het net

- **Wat het is:** Hetzelfde protocol over webaanvragen, met sessies: de server deelt een sessiekenteken uit, de cliënt draagt het, rotaties worden precies aangenomen.
- **Wat het voor je doet:** Ver gereedschap. En vergeet de server je sessie, dan verbindt de cliënt eenmaal opnieuw en speelt eenmaal opnieuw af, antwoordt dan of zegt het eerlijk. (In Lean bewezen, 11 zinnen.)
- **Probeer eerst:** Dezelfde `pow-mcp`-run. `404 once → recovered 39+3=42`.

### A11 · JSON-RPC: de envelop onder MCP

- **Wat het is:** Het berichtformaat waarin MCP geschreven is: elk bericht heeft id, methode en argumenten, en antwoorden worden op id gepaard.
- **Wat het voor je doet:** Niets rechtstreeks. Het is het papier waarop de brieven geschreven zijn. Hier gedekt opdat de rondleiding volledig wordt.
- **Probeer eerst:** `bun test test/caliber-mcp.test.ts`, de afdeling `JsonRpcClient`.

### A12 · De MCP-brug: servergereedschap als agentgereedschap

- **Wat het is:** De samenvoeging van de twee werelden: ontdekt het gereedschap van een MCP-server en presenteert elk als eenvoudig agentgereedschap met naam, beschrijving en `execute`-knop.
- **Wat het voor je doet:** Wijs naar een gereedschapsserver, krijg bruikbaar gereedschap. Geen lijmcode.
- **Probeer eerst:** Dezelfde `pow-mcp`-run. `discovered toy_add, executed 40+2=42` van eind tot eind.

## De deelsystemen: de achterkamers van de machine

Deze tien doen het stille werk. Elk is getest, meerdere zijn in Lean bewezen, en geen enkel vraagt je aandacht tot het ze vraagt.

### S1 · Agentinstelling en machtigingen: wie mag wat

- **Wat het is:** Agentidentiteiten plus een machtigingensysteem (preciese en jokertreffers) dat bepaalt welke agent welk gereedschap mag roepen.
- **Wat het voor je doet:** Vele agenten, één gereedschapsophanger, geen ongelukken.
- **Probeer eerst:** `bun test test/caliber-agent.test.ts`.

### S2 · Context: het verleden in het venster krijgen

- **Wat het is:** Bouwers, verdichters, schatters en snoeiers die gesprekstekst meten en hem persen zodat hij in de modelgrenzen past.
- **Wat het voor je doet:** Lange sessies barsten niet. Het verleden wordt naar maat verdicht, niet in paniek verhakt.
- **Probeer eerst:** `bun test test/caliber-estimator.test.ts`.

### S3 · Haken: struikeldraden aan gebeurtenissen

- **Wat het is:** Kleine functies die afgaan als er dingen gebeuren (gereedschap geroepen, ronde klaar), en die kunnen toelaten, wijzigen of stoppen.
- **Wat het voor je doet:** Leuningen, eenmaal geschreven en vergeten.
- **Probeer eerst:** `bun test test/caliber-hook.test.ts`.

### S4 · LLM-stroom en types: de vormen van de antwoorden

- **Wat het is:** De gedeelde woordenschat voor "hoe een AI-antwoord eruitziet" (tekststukken, denkstukken, verbruiksgetallen).
- **Wat het voor je doet:** Elke adapter spreekt dezelfde antwoordtaal, zodat een aanbiederswissel je code nooit herschrijft.
- **Probeer eerst:** Loopt binnen elke gestreamde evaluatie. Niets eigens om te proberen, net dat is de grap.

### S5 · Geheugen: wat de agent onthoudt

- **Wat het is:** Bewaarplaatsen (bestanden of Postgres) plus relevantiezoeking, zodat een agent herinneringen kan wegleggen en de juiste naderhand vinden.
- **Wat het voor je doet:** Het gestern hard bevochten feit is de hedendaagse eenregelzoeking.
- **Probeer eerst:** `bun test test/caliber-memory.test.ts`.

### S6 · Het schema: de vorm van de vormen

- **Wat het is:** Reine typedefinities. Geen gedrag, niets te lopen.
- **Wat het voor je doet:** De rest van de code is het eens over hoe een ding eruitziet. Opgesomd opdat de rondleiding niets overslaat.

### S7 · Vaardigheden: weten welk talent past

- **Wat het is:** Een detector die een taak met het juiste talent paart, en een register dat alle talenten houdt.
- **Wat het voor je doet:** De agent kiest voor de taak het juiste talent in plaats van één hamer voor elke nagel.
- **Probeer eerst:** `bun test test/caliber-skill.test.ts`.

### S8 · Bewaring: gereedschap met eigen geheugen

- **Wat het is:** Bestands- en taakgereedschap op echte bewaring, plus verhuizing van oude herinneringen naar de nieuwe vormen.
- **Wat het voor je doet:** Gereedschapsuitslagen blijven bestaan en overleven upgrades.
- **Probeer eerst:** `bun test test/caliber-storage.test.ts`.

### S9 · Gereedschap: de ophanger waar alles hangt

- **Wat het is:** De uitvoerder die gereedschap laat lopen, het register dat ze opsomt, en middleware (machtigingen, witte lijsten) die ze bewaakt.
- **Wat het voor je doet:** Eén veilige ophanger: registreer gereedschap eenmaal, roep het van waar dan ook, overal bewaakt.
- **Probeer eerst:** `bun test test/caliber-tool.test.ts test/caliber-middleware.test.ts`.

### S10 · De lusdelen: denk, handel, controleer

- **Wat het is:** De agentlus, gedeeld in benoemde fasen: denken, verzamelen, uitvoeren, controleren, plus de toestand die ze delen.
- **Wat het voor je doet:** Elke fase is in Lean eigens bewezen (kern, toestand, stappen), zodat de hele lus op gekeurde delen staat.
- **Probeer eerst:** `bun test test/caliber-loop.test.ts`.

## Wat dit bestand niet dekt (met opzet)

- **De bewijzen zelf**: 556 zinnen over 38 wortels, met kwijting. Begin in `Caliber-Provider-SDK/proofs/METHOD.md`, lees dan de Lean-bestanden die de registerregels noemen. Deze Noob vertelt wat elke bekwaamheid *doet*; de bewijzen vertellen dat ze het *moet*.
- **Het geldargument**: waarom vormen echt geld bespaart. Dat is het verhaal van het hoofd-README (het Midas-bank-raam), en dit bestand weigert het tot één alinea te persen.
- **Productietuning**: de zeven instellingswaarden en hun afleidingen wonen in `TUNING_DERIVATION` (`types.ts`) met één afleiding per veld. Kopieer niets blind.

## Verrassingen (de bezochte)

Deze vertaling draagt de gedeelde figurenset (13 + 7 SVG, elk uit zijn afgedrukte commando regenereerbaar). En ergens in deze voorraad telt een bank toekomsten die jij nooit ondertekende. De verborgen verrassingen staan hier niet opgesomd. Goede jacht.

---
*Engelse meester · trouw: getallen bevroren · code bevroren · waarschuwingen precies · motto en verrassingen vrij · eenmaal per spraak onder deze regels vertaald.*
