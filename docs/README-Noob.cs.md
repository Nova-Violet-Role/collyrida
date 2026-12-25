<!--
SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>

SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2
-->

# Caliber README-Noob (čeština)

*Translation of [README-Noob.md](README-Noob.md). The numbers on this page were re-measured 2026-12-25; where this page and the English guide disagree, the English guide is canonical.*

![Caliber cover](cover/svg/caliber-cover.svg)

*Motto: «Kdo drží kormidlo, neplatí za bouři.»*

**Pro lidi zcela bez znalosti SDK či adaptérů.** Pokud vám slova „SDK", „adaptér", „dávkování" či „přetížení" nic neříkají, začněte zde. Nejprve jednou větou: **Caliber je regulátor provozu AI.** Když vaše programy mluví s AI, Caliber určuje jak rychle, kolik a v jakém pořadí. Už nikdy nebudete odmítnuti, nikdy nebudete platit za opakování a nikdy nebudete muset hlídat měřidlo.

> Pravidla věrnosti překladu (platí v každém překladu): naměřená **čísla** zůstávají totožná; **příkazy a kód** zůstávají totožné po bytech; **varování** si zachovávají přesný význam; motto a překvapení lze volně přetvořit.

## Prohlídka s průvodcem: z nuly na řízeno za deset minut

Potřebujete jen Bun (spouštěč JavaScriptu), nic víc. Každý krok níže je jeden příkaz; každý při úspěchu vytiskne řádek končící na `OK`.

**Krok 0. Vstupte do uživatelského ovladače.**

```bash
cd collyrida/Caliber-User-SDK
```

**Krok 1. Dokažte, že stroj běží (bez klíčů, bez sítě).**

```bash
bun demo/live-collyrida.mjs
```

Tím se spouští hračková baterie: osm schopností, každá ověřená vůči předem vložené odpovědi. Očekávejte `DUMMY-TOY-OK faculties=8`. Nic neopouští váš stroj. „Poskytovatel" je hraný.

**Krok 2. Spusťte všechny testovací sady (stále offline).**

```bash
bun test
```

Očekávejte `810 pass / 0 fail`. Pak ovladač poskytovatele:

```bash
cd ../Caliber-Provider-SDK && bun test
```

Očekávejte `128 pass / 0 fail`.

**Krok 3. Spusťte baterii důkazu práce poskytovatele (offline).**

```bash
for p in pow-governor pow-laws pow-fleet pow-retry pow-mcp probe-tin; do bun demo/$p.mjs; done
```

Šest běhů, šest řádků `OK`. Každý procvičuje jednu skutečnou schopnost proti odeslanému sestavení: guvernéra, zákony, flotilu, opakování, MCP a třídy provozu. Syrové protokoly ze zeleného běhu leží v `collyrida/docs/pow/`, k porovnání řádek po řádku.

**Krok 4. Otočte jedno skutečné kolo (vyžaduje dráhu `cpa-gui`).**

```bash
bun demo/live-collyrida.mjs
```

S živým klíčem to k hračkám připojí dvě skutečná kola a vytiskne `DUMMY-LIVE-OK turns=2`: naměřený účet se rovná tomu, který poslal poskytovatel. V obou kolech.

**Krok 5. Navštivte každou schopnost jednou.** Zbytek tohoto souboru je prohlídka: trojice na schopnost. Co to je, co to pro vás dělá a co zkusit nejdřív. Čtěte shora dolů, nebo skočte k tomu, co se rozbilo.

## Stroj, schopnost po schopnosti

### E1 · Guvernér: strážce účtu

- **Co to je:** Část, která počítá vaše tokeny a určuje, jak dlouho každý požadavek čeká, než vyrazí.
- **Co to pro vás dělá:** Jeden účet na kolo, rovný vlastnímu počtu poskytovatele. Nikdy dvojitý, nikdy potichu vyšší.
- **Zkuste nejdřív:** `bun demo/pow-governor.mjs`. Podívejte se, jak se `charged=604` přesně rovná známému účtu 604.

### E2 · YeahLaw: okno, které dýchá

- **Co to je:** Pravidlo, které otevírá „okno" (kolik smíte poslat), když je cesta volná, a zužuje je, když houstne.
- **Co to pro vás dělá:** Volno rychlé, husto pomalé. Automaticky, bez knoflíku k naučení.
- **Zkuste nejdřív:** `bun demo/pow-laws.mjs`. `clean=16 afterLoss=…` ukazuje okno, které se při potíži hroutí, ale drží své meze.

### E3 · CoDel: stráž fronty

- **Co to je:** Snímač, který pozná, když se požadavky začínají řadit do fronty, a přidá malé čekání *dřív*, než se fronta vytvoří.
- **Co to pro vás dělá:** Protože jste o krok dřív zpomalili, poskytovatel nikdy nedosáhne bodu odmítnutí.
- **Zkuste nejdřív:** Tentýž běh `pow-laws`. `clean=0ms busy=…ms` dokazuje, že volný provoz nečeká nic a frontový provoz čeká spravedlivě.

### E4 · Welford: měřič rozptylu

- **Co to je:** Průběžné měření toho, jak *kolísavé* jsou doby oběhu, ne jen jak pomalé v průměru.
- **Co to pro vás dělá:** Rozlišuje skutečnou frontu ve vzniku od jednoho zašuměného vzorku, takže CoDel reaguje na pravdu, ne na šum.
- **Zkuste nejdřív:** Tentýž běh `pow-laws`. `mean=50.5 var=841.67` se rovná přesné učebnicové odpovědi pro čísla 1 až 100.

### E5 · CAKE: spravedlivý dělič

- **Co to je:** Pravidlo, které dělí vaši povolenou rychlost mezi třídy provozu: popředí dostane nejvíc, pozadí polovinu, měřicí sondy nejmíň (100 / 50 / 12).
- **Co to pro vás dělá:** Vaše interaktivní povídání nikdy neumře hlady, protože je hladová úloha na pozadí.
- **Zkuste nejdřív:** Tentýž běh `pow-laws`. `shares=37037/18518/4444` je přesné dělení 60 000 tokenů na tři.

### E6 · FlowQueue: startovní rampy

- **Co to je:** Čekací fronta, kde každý tok dostane svou rampu, takže dávkované požadavky vyrážejí rozprostřené místo ve smečce.
- **Co to pro vás dělá:** Žádné hřmící stádo. Deset hotových požadavků vyráží jeden po druhém, včas.
- **Zkuste nejdřív:** `bun demo/pow-governor.mjs`. `order 12, slot 1020` ukazuje dva požadavky vyrážející v pořadí, 20 ms od sebe.

### E7 · Obálka: váš vlastní rozpočet

- **Co to je:** Vaše osobní horní mez (kolik tokenů za minutu, kolik špičky, jak dlouho čekáte), vnořená *do* horní meze poskytovatele. Vaše může být jen menší, nikdy větší.
- **Co to pro vás dělá:** Prohlásíte „to je vše, co chci utratit", a stroj vás k tomu drží. Součet poskytovatele stále omezuje vše, ale uvnitř je vaše svoboda úplná.
- **Zkuste nejdřív:** `bun demo/pow-governor.mjs`. `clamp 10000/20000/500` ukazuje hltavý požadavek, který je vrácen do své ohrady.

### E8 · Shluk: jedna střecha nad mnoha stroji

- **Co to je:** Rozpočet sdílený mnoha procesy či servery, aby deset strojů neutrácelo každý plnou rychlost (chyba „N × rozpočet").
- **Co to pro vás dělá:** Provozujte flotilu, aniž byste násobili účet počtem krabic.
- **Zkuste nejdřív:** `bun demo/pow-fleet.mjs`. `skew=37037/18518/4444` dělí 60 000 mezi tři členy, beze zbytku.

### E9 · Fond: rozdělovač úniku

- **Co to je:** Seznam serverů, kde selhávající jsou odvoláni na přestávku a pak znovu přijati. Kromě posledního zdravého, který nikdy nevystupuje z provozu.
- **Co to pro vás dělá:** Mrtvý server po 3 selháních nedostává žádný váš provoz a vy nikdy nezůstanete bez cíle.
- **Zkuste nejdřív:** Tentýž běh `pow-fleet`. `2 holds, 3 demotes, 4999 out, 5000 back` přibíjí práh a přestávku přesně.

### E10 · Zpráva: poctivá palubní deska

- **Co to je:** Snímek každého serveru plus sběr Prometheus (standardní formát, který čtou monitorovací nástroje).
- **Co to pro vás dělá:** Operátoři vidí, co se stalo. A co nemá data, to se *vynechává*, nikdy se neukazuje jako lživá nula.
- **Zkuste nejdřív:** Tentýž běh `pow-fleet`. `fresh=0 rows` dokazuje, že čerstvý fond místo falešných čísel nic nehlásí.

### E11 · Plechovky: tři druhy provozu

- **Co to je:** Každý požadavek nese jednu ze tří nálepek: *interactive* (popřední povídání, standardně bez dávkování), *bulk* (práce na pozadí, vždy dávkovaná), *probe* (drobné měřicí sondy, mnohé a tenké).
- **Co to pro vás dělá:** Jedno slovo, nálepka, spouští celý řetěz: váhu, podíl, rychlost, čekání, rampu. Řekněte, co provoz *je*, a stroj s ním tak zachází.
- **Zkuste nejdřív:** `bun demo/probe-tin.mjs` (ovladač poskytovatele). `interactive=100/4 bulk=50/8 probe=12/16` jmenuje každou třídu.

### E12 · Adaptér opakování: zdvořilý druhý pokus

- **Co to je:** Obal, který znovu odesílá selhaný požadavek právě při selháních, jež stojí za opakování (429, 500, 503, 504, 529), pokaždé čekaje dvakrát déle a vždy poslouchaje nápovědu serveru „zkus to znovu po".
- **Co to pro vás dělá:** Prchavé škytání se hojí samo; `400` (vaše chyba) se nikdy neopakuje, takže špatné požadavky selhávají rychle.
- **Zkuste nejdřív:** `bun demo/pow-retry.mjs`. `3 calls, ok` ukazuje dvě selhání, která se stávají jednou odpovědí.

### E13 · Opakování smyčky: druhé šance pro celá kola

- **Co to je:** Když agent AI točí kolo o více krocích a krok selže opakovatelně, smyčka kolo otočí znovu (až 3 pokusy).
- **Co to pro vás dělá:** 429 uprostřed těžkého přemýšlení přemýšlení nezahazuje.
- **Zkuste nejdřív:** Tentýž běh `pow-retry`. `recovered after 2 calls, wall=…ms` dokazuje, že nápověda serveru na 3 sekundy byla ctěna, ne ignorována.

### E14 · Opakování švu: druhé šance pro jednotlivá odeslání

- **Co to je:** Táž myšlenka opakování o vrstvu níž: jednotlivé odeslání, které narazí na 429/500/503/504/529, se znovu dávkuje a odešle (až 2 opakování), poté co mu byl nejprve odpuštěn rozpočet selhaného pokusu.
- **Co to pro vás dělá:** I volající bez smyčky dostávají opakování přenosu. A vrstvení je přísné (smyčka opakuje kola, šev opakuje odeslání), takže nejhorší myslitelné je 3×3 dávkovaných odeslání, nikdy kladivo.
- **Zkuste nejdřív:** Tentýž běh `pow-retry`. `429-then-200 answers in 2 attempts` proti místnímu předstíranému serveru.

### E15 · Chyby: selhání se jménem

- **Co to je:** Každá chyba nese typované jméno (`429`, `timeout`, `connection refused`…) místo záhadného řetězce.
- **Co to pro vás dělá:** Váš kód rozezná „zkus to později" od „oprav požadavek" čtením jména.
- **Zkuste nejdřív:** `bun test test/caliber-errors.test.ts` (uživatelský ovladač). 100 % souboru chyb je pokryto testy.

### E16 · Služba: dveře do strojovny

- **Co to je:** Jediný předmět, na němž visí vše ostatní, postavený na knihovně Effect (luxusní sliby se superschopnostmi).
- **Co to pro vás dělá:** Jedny dveře ke zaklepání: dávkování, zúčtování, odpuštění, statistika. Vše od E1 do E15 odpovídá jejich skrz.
- **Zkuste nejdřív:** Každá sonda výše klepe na tyto dveře; není tu žádný vlastní krok, právě v tom je vtip.

## Adaptér: kde stroj sahá na AI

### A1 · Sejmutí švu: každý požadavek, řízený

- **Co to je:** Obal běžné funkce webového požadavku: nejprve dávkování, získání rampy fronty, odeslání, měření oběhu, počítání každého odmítnutí.
- **Co to pro vás dělá:** Nasaďte jej tam, kde seděla holá funkce, a každý požadavek, který jím prochází, se tvaruje. Nic jiného se nemění.
- **Zkuste nejdřív:** První schopnost hračkové baterie. `bun demo/live-collyrida.mjs` tiskne kontrolu švu před všemi živými voláními.

### A2 · Řízený model: dozor účtu

- **Co to je:** Obal objektu modelu AI, který po každém kole čte vlastní počet tokenů poskytovatele a zúčtovává právě ten.
- **Co to pro vás dělá:** Slib „jeden účet na kolo" (E1) platí, i když byl odhad požadavku špatný. Číslo poskytovatele vítězí, vždy.
- **Zkuste nejdřív:** Obrázek účtu. Otevřete `Caliber-User-SDK/eval/svg/13-two-ledgers.svg`: charged == billed, kolo za kolem.

### A3 · Továrny: řízený klient na jednom řádku

- **Co to je:** `createCaliberProvider` a `createCaliberCompatibleProvider`: dejte jim klíč a adresu, dostanete klienta s celým strojem navěšeným.
- **Co to pro vás dělá:** Desetisekundové přijetí. Jeden import, jedno volání, řízeno.
- **Zkuste nejdřív:** `bun demo/pow-retry.mjs` staví jednoho proti místnímu předstíranému systému. Přečtěte si těch 20 řádků, to je celý návod.

### A4 · Adaptér Anthropic: druhý dialekt

- **Co to je:** Tentýž šev, který mluví formou zpráv Anthropic místo formy OpenAI.
- **Co to pro vás dělá:** Vyměňte poskytovatele, aniž byste měnili regulátor.
- **Zkuste nejdřív:** `bun demo/explore-5-fringe.mjs` (uživatelský ovladač). Kouřový test jej staví a kontroluje jeho tvar. (Zatím žádná živá kola: přímá volání Anthropic čekají na výslovné svolení.)

### A5 · Parsery proudu: čtenáři drátu

- **Co to je:** Překladače, které proměňují proudící byty poskytovatele (serverem posílané události) v čisté kousky textu, kousky myšlení a důvody konce. Pro OpenAI, OpenAI-kompatibilní a Anthropic.
- **Co to pro vás dělá:** Řetěz myšlení dorazí celý a v pořádku (holá cesta OpenAI jej ztrácí cele. 0 ze 2 kol v našich měřeních).
- **Zkuste nejdřív:** `bun test test/caliber-wire.test.ts`. Formát drátu, přibitý kousek po kousku.

### A6 · Řízená smyčka: agent s vlastním dávkováním

- **Co to je:** Smyčka agenta AI (mysli → jednej → pozoruj, opakuj) s guvernérem uvnitř: každý krok dávkovaný, každé selhání odpuštěné či opakované.
- **Co to pro vás dělá:** Dlouhé běhy agentů, které netlučou do poskytovatele ani neumírají na první 429.
- **Zkuste nejdřív:** `bun demo/explore-R2-loop-reducer.mjs`. Sedm skutečných událostí smyčky složených do viditelného stavu.

### A7 · Řízený adaptér LLM: účetní smyčky

- **Co to je:** Kousek uvnitř smyčky, který dávkuje před každým krokem, odpouští selhané kroky a pro měření se dotýká proudu.
- **Co to pro vás dělá:** Kroky, které nic nekoupily, nic nestojí.
- **Zkuste nejdřív:** `bun test test/caliber-governed-llm-adapter.test.ts`. Dávkování, odpuštění, dotyk, každé přibité.

### A8 · Reduktor chatu: rozhovor jako čistý stav

- **Co to je:** Malý stavový stroj, který skládá proud událostí chatu (text, myšlenky, volání nástrojů, konec) do jednoho pěkného objektu rozhovoru.
- **Co to pro vás dělá:** Ten, kdo chat zobrazuje, čte jeden objekt, ne bouři událostí. (Dokázáno správně v Leanu, všech 20 vět.)
- **Zkuste nejdřív:** Sonda R2 výše končí s přítomným textem, spotřebou přesně 10 dovnitř / 20 ven, stavem klidným-a-hotový.

### A9 · MCP přes stdio: nástroje na vašem stroji

- **Co to je:** Klient protokolu kontextu modelu, který mluví s nástrojovými servery přes standardní vstup/výstup (klasický způsob, jak spolu programy mluví).
- **Co to pro vás dělá:** Váš agent může volat místní nástroje. A klient krčí rameny nad řádky odpadu, i nad 50 uprostřed rozhovoru.
- **Zkuste nejdřív:** `bun demo/pow-mcp.mjs`. `call(20,22)=42` skrze záměrný šum.

### A10 · MCP přes HTTP: nástroje na síti

- **Co to je:** Tentýž protokol přes webové požadavky, se sezeními: server vydává odznak sezení, klient jej nese, rotace se přijímají přesně.
- **Co to pro vás dělá:** Vzdálené nástroje. A zapomene-li server vaše sezení, klient se jednou znovu připojí a jednou znovu přehraje, pak odpoví nebo to poctivě řekne. (Dokázáno v Leanu, 11 vět.)
- **Zkuste nejdřív:** Tentýž běh `pow-mcp`. `404 once → recovered 39+3=42`.

### A11 · JSON-RPC: obálka pod MCP

- **Co to je:** Formát zpráv, ve kterém je MCP napsáno: každá zpráva má id, metodu a argumenty a odpovědi se párují na id.
- **Co to pro vás dělá:** Nic přímého. Je to papír, na němž jsou dopisy napsány. Pokryto zde, aby byla prohlídka úplná.
- **Zkuste nejdřív:** `bun test test/caliber-mcp.test.ts`, oddíl `JsonRpcClient`.

### A12 · Most MCP: serverové nástroje jako nástroje agenta

- **Co to je:** Spojení obou světů: objevuje nástroje serveru MCP a každý představuje jako jednoduchý nástroj agenta se jménem, popisem a tlačítkem `execute`.
- **Co to pro vás dělá:** Ukažte na nástrojový server, dostanete použitelné nástroje. Bez lepicího kódu.
- **Zkuste nejdřív:** Tentýž běh `pow-mcp`. `discovered toy_add, executed 40+2=42` od konce ke konci.

## Podsystémy: zadní místnosti stroje

Těchto deset dělá tichou práci. Každý je otestovaný, několik je dokázáno v Leanu a žádný nevyžaduje vaši pozornost, dokud ji nevyžaduje.

### S1 · Nastavení agenta a oprávnění: kdo smí co

- **Co to je:** Identity agentů plus systém oprávnění (přesné a zástupné shody), který určuje, který agent smí volat který nástroj.
- **Co to pro vás dělá:** Mnoho agentů, jeden věšák nástrojů, žádné nehody.
- **Zkuste nejdřív:** `bun test test/caliber-agent.test.ts`.

### S2 · Kontext: vměstnat minulost do okna

- **Co to je:** Stavitelé, zhušťovače, odhadovače a stříhače, kteří měří text rozhovoru a lisují jej, aby se vešel do mezí modelu.
- **Co to pro vás dělá:** Dlouhá sezení nepraskají. Minulost se zhušťuje podle míry, nestříhá se v panice.
- **Zkuste nejdřív:** `bun test test/caliber-estimator.test.ts`.

### S3 · Háky: nástražné dráty na událostech

- **Co to je:** Malé funkce, které se spouštějí, když se věci dějí (nástroj volán, kolo hotovo), a které mohou povolit, změnit či zastavit.
- **Co to pro vás dělá:** Zábradlí napsaná jednou a zapomenutá.
- **Zkuste nejdřív:** `bun test test/caliber-hook.test.ts`.

### S4 · Proud LLM a typy: tvary odpovědí

- **Co to je:** Sdílená slovní zásoba pro „jak vypadá odpověď AI" (kousky textu, kousky myšlení, počty spotřeby).
- **Co to pro vás dělá:** Každý adaptér mluví stejným jazykem odpovědí, takže výměna poskytovatele nikdy nepřepisuje váš kód.
- **Zkuste nejdřív:** Běží uvnitř každého streamovaného vyhodnocení. Nic vlastního ke zkoušení, právě v tom je vtip.

### S5 · Paměť: co si agent pamatuje

- **Co to je:** Úložiště (soubory či Postgres) plus vyhledávání relevance, aby agent mohl archivovat vzpomínky a tu pravou pak najít.
- **Co to pro vás dělá:** Včerejší těžce vydobytý fakt je dnešní jednořádkové hledání.
- **Zkuste nejdřív:** `bun test test/caliber-memory.test.ts`.

### S6 · Schéma: tvar tvarů

- **Co to je:** Čisté definice typů. Žádné chování, nic ke spuštění.
- **Co to pro vás dělá:** Zbytek kódu se shoduje na tom, jak věc vypadá. Uvedeno, aby prohlídka nic nevynechala.

### S7 · Dovednosti: vědět, který talent sedí

- **Co to je:** Detektor, který páruje úkol se správným talentem, a registr, který drží všechny talenty.
- **Co to pro vás dělá:** Agent volí úkolu správný talent místo jednoho kladiva na každý hřebík.
- **Zkuste nejdřív:** `bun test test/caliber-skill.test.ts`.

### S8 · Ukládání: nástroje s vlastní pamětí

- **Co to je:** Nástroje souborů a úkolů na skutečném úložišti, plus stěhování starých vzpomínek do nových tvarů.
- **Co to pro vás dělá:** Výsledky nástrojů trvají a přežívají upgrady.
- **Zkuste nejdřív:** `bun test test/caliber-storage.test.ts`.

### S9 · Nástroje: věšák, na němž vše visí

- **Co to je:** Vykonavatel, který nástroje spouští, registr, který je vypisuje, a middleware (oprávnění, bílé seznamy), které je střeží.
- **Co to pro vás dělá:** Jeden bezpečný věšák: zaregistrujte nástroj jednou, volejte jej odkudkoli, střežený všude.
- **Zkuste nejdřív:** `bun test test/caliber-tool.test.ts test/caliber-middleware.test.ts`.

### S10 · Díly smyčky: mysli, jednej, zkontroluj

- **Co to je:** Smyčka agenta rozdělená do pojmenovaných fází: myslet, sbírat, provádět, kontrolovat, plus stav, který sdílejí.
- **Co to pro vás dělá:** Každá fáze je dokázána zvlášť v Leanu (jádro, stav, kroky), takže celá smyčka stojí na odzkoušených dílech.
- **Zkuste nejdřív:** `bun test test/caliber-loop.test.ts`.

## Co tento soubor nepokrývá (záměrně)

- **Samotné důkazy**: 556 vět nad 38 kořeny, s účtenkou. Začněte v `Caliber-Provider-SDK/proofs/METHOD.md`, pak čtěte Lean soubory, které jmenují řádky registru. Tento Noob říká, co každá schopnost *dělá*; důkazy říkají, že to *musí*.
- **Peněžní argument**: proč tvarování šetří skutečné peníze. To je příběh hlavního README (rámec banky Midas) a tento soubor odmítá stlačit jej do jednoho odstavce.
- **Ladění produkce**: sedm hodnot nastavení a jejich odvození bydlí v `TUNING_DERIVATION` (`types.ts`) s jedním odvozením na pole. Nic nekopírujte naslepo.

## Překvapení (ta navštívená)

Tento překlad nese sdílenou sadu obrázků (13 + 7 SVG, každý regenerovatelný ze svého tištěného příkazu). A kdesi v tomto skladu počítá banka budoucnosti, které jste nikdy nepodepsali. Skrytá překvapení tu nejsou uvedena. Dobrý lov.

---
*Anglický mistr · věrnost: čísla zmrazená · kód zmrazený · varování přesná · motto a překvapení volná · přeloženo jednou na mluvu pod těmito pravidly.*
