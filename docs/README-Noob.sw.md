<!--
SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>

SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2
-->

# Caliber README-Noob (Kiswahili)

*Translation of [README-Noob.md](README-Noob.md). The numbers on this page were re-measured 2026-12-25; where this page and the English guide disagree, the English guide is canonical.*

![Caliber cover](cover/svg/caliber-cover.svg)

*Kauli: «Anayeshika usukani hailipii dhoruba.»*

**Kwa watu wasio na maarifa yoyote ya SDK au adapta.** Kama maneno "SDK", "adapta", "mwendo" au "msongamano" hayakwambii kitu, anzia hapa. Kwanza kwa sentensi moja: **Caliber ni kidhibiti cha trafiki ya AI.** Programu zako zinapozungumza na AI, Caliber huamua kwa kasi gani, kiasi gani, na kwa mpangilio upi. Hutakataliwa tena kamwe, hutalipia tena majaribio, wala hutalinda tena mita.

> Sheria za uaminifu wa tafsiri (zinatumika kwa kila tafsiri): **nambari** zilizopimwa zinabaki vile vile; **amri na msimbo** zinabaki sawa baiti kwa baiti; **maonyo** yanahifadhi maana yake kamili; kauli na mizaha ya siri vinaweza kuumbwa upya kwa uhuru.

## Ziara ya kuongozwa: kutoka sifuri hadi kudhibitiwa kwa dakika kumi

Unahitaji Bun (kianzishi cha JavaScript) tu, wala kitu kingine. Kila hatua hapa chini ni amri moja; kila moja ikifanikiwa huchapisha mstari unaoishia na `OK`.

**Hatua 0. Ingia kwenye kiendeshi cha mtumiaji.**

```bash
cd collyrida/Caliber-User-SDK
```

**Hatua 1. Thibitisha injini inakwenda (bila funguo, bila mtandao).**

```bash
bun demo/live-collyrida.mjs
```

Hii huwasha betri ya vichezeo: uwezo nane, kila mmoja hukaguliwa dhidi ya jibu lililopandikizwa awali. Tarajia `DUMMY-TOY-OK faculties=8`. Hakuna chochote kinachoacha mashine yako. "Mtoa huduma" ni bandia.

**Hatua 2. Endesha makundi yote ya majaribio (bado nje ya mtandao).**

```bash
bun test
```

Tarajia `810 pass / 0 fail`. Kisha kiendeshi cha mtoa huduma:

```bash
cd ../Caliber-Provider-SDK && bun test
```

Tarajia `128 pass / 0 fail`.

**Hatua 3. Endesha betri ya uthibitisho wa kazi ya mtoa huduma (nje ya mtandao).**

```bash
for p in pow-governor pow-laws pow-fleet pow-retry pow-mcp probe-tin; do bun demo/$p.mjs; done
```

Mbio sita, mistari sita ya `OK`. Kila mbio huimarisha uwezo mmoja wa kweli dhidi ya jengo lililosafirishwa: gavana, sheria, meli, majaribio, MCP na madaraja ya trafiki. Kumbukumbu mbichi za mbio ya kijani zinakaa `collyrida/docs/pow/`, ili kulinganisha mstari kwa mstari.

**Hatua 4. Zungusha raundi moja ya moja (`cpa-gui` inahitajika).**

```bash
bun demo/live-collyrida.mjs
```

Ukiwa na ufunguo wa moja, hii huambatanisha raundi mbili za kweli baada ya vichezeo na kuchapisha `DUMMY-LIVE-OK turns=2`: bili iliyopimwa inalingana na bili iliyotumwa na mtoa huduma, mara zote mbili.

**Hatua 5. Tembelea kila uwezo mara moja.** Kilichobaki cha faili hii ni ziara: kwa kila uwezo utatu. Ni nini, unakufanyia nini, na cha kwanza cha kujaribu. Soma kutoka juu hadi chini, au ruka hadi kilichovunjika.

## Injini, uwezo kwa uwezo

### E1 · Gavana: mlinzi wa bili

- **Ni nini:** Sehemu inayohesabu tokeni zako na kuamua kila ombi linasubiri kiasi gani kabla ya kuondoka.
- **Unakufanyia nini:** Bili moja kwa raundi, inayolingana na hesabu ya mtoa huduma mwenyewe. Kamwe mara mbili, kamwe zaidi kwa siri.
- **Jaribu kwanza:** `bun demo/pow-governor.mjs`. Tazama jinsi `charged=604` inalingana na bili inayojulikana ya 604, kikamilifu.

### E2 · YeahLaw: dirisha linalopumua

- **Ni nini:** Sheria inayofungua "dirisha" (unaweza kutuma kiasi gani) njia ikiwa wazi na kulibana njia ikijaa.
- **Unakufanyia nini:** Haraka njia ikiwa wazi, polepole ikijaa. Kiotomatiki, bila kitufe cha kujifunza.
- **Jaribu kwanza:** `bun demo/pow-laws.mjs`. `clean=16 afterLoss=…` inaonyesha dirisha linaloanguka kwa shida lakini linashika mipaka yake.

### E3 · CoDel: mlinzi wa foleni

- **Ni nini:** Kihisi kinachogundua maombi yanapoanza kupanga foleni na kuongeza kusubiri kidogo *kabla* foleni haijaundwa.
- **Unakufanyia nini:** Kwa sababu ulipunguza mwendo hatua moja mapema, mtoa huduma haufikii kamwe mahali pa kukataa.
- **Jaribu kwanza:** Mbio ile ile ya `pow-laws`. `clean=0ms busy=…ms` inathibitisha trafiki iliyo wazi haisubiri chochote na trafiki ya foleni inasubiri kwa haki.

### E4 · Welford: kipimo cha mtawanyiko

- **Ni nini:** Kipimo endelevu cha jinsi nyakati za kwenda na kurudi *zinavyobadilikabadilika*, si jinsi zinavyokawia kwa wastani tu.
- **Unakufanyia nini:** Hutenganisha foleni ya kweli inayoundwa na sampuli moja ya kelele, ili CoDel ijibu ukweli si kelele.
- **Jaribu kwanza:** Mbio ile ile ya `pow-laws`. `mean=50.5 var=841.67` inalingana na jibu kamili la kiada la nambari 1 hadi 100.

### E5 · CAKE: mgawanyi wa haki

- **Ni nini:** Sheria inayogawa kasi inayoruhusiwa kwa madaraja ya trafiki: mbele hupata zaidi, nyuma nusu, vichunguzi vya kipimo kidogo zaidi (100 / 50 / 12).
- **Unakufanyia nini:** Kazi ya nyuma ikiwa na njaa hataje, gumzo lako la moja kwa moja halifi kwa njaa.
- **Jaribu kwanza:** Mbio ile ile ya `pow-laws`. `shares=37037/18518/4444` ni mgawanyo kamili wa tokeni 60,000 kwa watatu.

### E6 · FlowQueue: nafasi za kuondokea

- **Ni nini:** Foleni ya kusubiri ambapo kila mtiririko hupata nafasi yake, ili maombi ya mwendo yaondoke yakiwa yametawanywa si kundi.
- **Unakufanyia nini:** Hakuna kundi linalonguruma. Maombi kumi yaliyo tayari huondoka moja moja, kwa wakati.
- **Jaribu kwanza:** `bun demo/pow-governor.mjs`. `order 12, slot 1020` inaonyesha maombi mawili yakiondoka kwa mpangilio, yakiwa 20 ms mbalimbali.

### E7 · Bahasha: bajeti yako mwenyewe

- **Ni nini:** Kikomo chako cha kibinafsi (tokeni ngapi kwa dakika, mlipuko kiasi gani, kusubiri kiasi gani), kilichowekwa *ndani* ya kikomo cha mtoa huduma. Chako kinaweza kuwa kidogo tu, kamwe kikubwa.
- **Unakufanyia nini:** Unatangaza "hii ndiyo yote ninayotaka kutumia" na injini inakushika kwayo. Jumla ya mtoa huduma bado inafunga jumla, lakini ndani yake uhuru wako ni kamili.
- **Jaribu kwanza:** `bun demo/pow-governor.mjs`. `clamp 10000/20000/500` inaonyesha ombi la pupa likirudishwa ndani ya uzio wake.

### E8 · Kundi: dari moja juu ya mashine nyingi

- **Ni nini:** Bajeti moja inayoshirikiwa na michakato au seva nyingi, ili mashine kumi kila moja isitumie kasi kamili (kosa la "N × bajeti").
- **Unakufanyia nini:** Endesha meli bila kuzidisha bili yako kwa idadi ya masanduku.
- **Jaribu kwanza:** `bun demo/pow-fleet.mjs`. `skew=37037/18518/4444` inagawa 60,000 kwa wanachama watatu, bila baki.

### E9 · Bwawa: kipanga njia cha akiba

- **Ni nini:** Orodha ya seva: zilizovunjika hutolewa kwa kipindi cha kupoa kisha hurudishwa, lakini ya mwisho iliyo salama haiachi huduma kamwe.
- **Unakufanyia nini:** Seva iliyokufa huacha kupokea trafiki yako ndani ya makosa 3, nawe hubaki kamwe bila pa kutuma.
- **Jaribu kwanza:** Mbio ile ile ya `pow-fleet`. `2 holds, 3 demotes, 4999 out, 5000 back` inabandika kizingiti na kipindi cha kupoa kwa usahihi.

### E10 · Ripoti: dashibodi ya uaminifu

- **Ni nini:** Picha ya kila ncha pamoja na mchujo wa Prometheus (umbizo la kawaida linalosomwa na zana za ufuatiliaji).
- **Unakufanyia nini:** Waendeshaji huona kilichotokea. Na kisicho na data *hurukwa*, kamwe hakionyeshwi kama sifuri ya uongo.
- **Jaribu kwanza:** Mbio ile ile ya `pow-fleet`. `fresh=0 rows` inathibitisha bwawa jipya hupendelea kimya kuliko nambari za uongo.

### E11 · Bati: madaraja matatu ya trafiki

- **Ni nini:** Kila ombi hubeba mojawapo ya lebo tatu: *interactive* (gumzo la mbele, huru na mwendo kwa chaguo msingi), *bulk* (kazi ya nyuma, ya mwendo siku zote), *probe* (vichunguzi vidogo vya kipimo, vingi na vyembamba).
- **Unakufanyia nini:** Neno moja, lebo, huteremsha mnyororo wote: uzito, sehemu, kasi, kusubiri, nafasi. Sema trafiki *ni* nini na injini huitendea ipasavyo.
- **Jaribu kwanza:** `bun demo/probe-tin.mjs` (kiendeshi cha mtoa huduma). `interactive=100/4 bulk=50/8 probe=12/16` hutaja kila daraja.

### E12 · Adapta ya kujaribu tena: jaribio la pili la adabu

- **Ni nini:** Kifuniko kinachotuma upya ombi lililoshindwa kwa makosa yanayostahili tu (429, 500, 503, 504, 529), kikisubiri mara mbili kila wakati, na kikitii sikuzote kidokezo cha seva "jaribu tena baada ya".
- **Unakufanyia nini:** Vikwambo vya kupita hujiponya vyenyewe. `400` (kosa lako) haijaribiwi tena kamwe, ili maombi mabaya yashindwe haraka.
- **Jaribu kwanza:** `bun demo/pow-retry.mjs`. `3 calls, ok` inaonyesha makosa mawili yakigeuka jibu moja.

### E13 · Kujaribu tena kwa mzunguko: nafasi za pili kwa raundi nzima

- **Ni nini:** Wakala wa AI anapoendesha raundi ya hatua nyingi na hatua ikashindwa kwa kushindwa kunakoweza kujaribiwa, mzunguko hurudia raundi (hadi majaribio 3).
- **Unakufanyia nini:** 429 katikati ya fikra nzito haitupi fikra.
- **Jaribu kwanza:** Mbio ile ile ya `pow-retry`. `recovered after 2 calls, wall=…ms` inathibitisha kidokezo cha seva cha sekunde 3 kiliheshimiwa wala hakikupuuzwa.

### E14 · Kujaribu tena kwa mshono: nafasi za pili kwa utumaji mmoja

- **Ni nini:** Wazo lile lile la kujaribu tabaka moja chini: utumaji mmoja unaogonga 429/500/503/504/529 husamehewa kwanza bajeti ya jaribio lililoshindwa kisha huwekwa mwendo upya na kutumwa (hadi majaribio 2).
- **Unakufanyia nini:** Hata waombaji bila mzunguko hupata kujaribu kwa usafiri. Na tabaka ni kali (mzunguko hurudia raundi, mshono hurudia utumaji), kwa hivyo hali mbaya zaidi ni utumaji 3×3 wa mwendo, kamwe nyundo.
- **Jaribu kwanza:** Mbio ile ile ya `pow-retry`. `429-then-200 answers in 2 attempts` dhidi ya seva bandia ya hapa.

### E15 · Makosa: kushindwa kuna majina

- **Ni nini:** Kila kushindwa hubeba jina lenye aina (`429`, `timeout`, `connection refused` na vingine) si mfuatano wa fumbo.
- **Unakufanyia nini:** Msimbo wako husoma jina na kutenganisha "jaribu tena baadaye" na "rekebisha ombi".
- **Jaribu kwanza:** `bun test test/caliber-errors.test.ts` (kiendeshi cha mtumiaji). Faili ya makosa imefunikwa na majaribio 100%.

### E16 · Huduma: mlango wa chumba cha injini

- **Ni nini:** Kitu kimoja ambacho kila kilichotangulia kining'inia, kilichojengwa juu ya maktaba ya Effect (ahadi za kifahari zenye uwezo wa ajabu).
- **Unakufanyia nini:** Mlango mmoja wa kubisha: mwendo, malipo, msamaha, takwimu. Kila E1 hadi E15 hujibu kupitia huo.
- **Jaribu kwanza:** Kila kichunguzi hapo juu hunabisha mlango huu. Hakuna hatua ya pekee, huo ndio mzaha.

## Adapta: mahali injini inapogusa AI

### A1 · Kupata mshono: kila ombi, kudhibitiwa

- **Ni nini:** Kifuniko cha kitendaji cha kawaida cha ombi la wavuti: mwendo kwanza, kisha kushika nafasi ya foleni, kisha kutuma, kisha kupima kwenda na kurudi, kisha kuhesabu kila kukataa.
- **Unakufanyia nini:** Kiweke mahali kilipokuwa kitendaji tupu na kila ombi linalopitia huumbwa. Na hakuna kingine kinachobadilika.
- **Jaribu kwanza:** Uwezo wa kwanza wa betri ya vichezeo. `bun demo/live-collyrida.mjs` huchapisha ukaguzi wa mshono kabla ya wito wowote wa moja.

### A2 · Muundo unaodhibitiwa: mlinzi wa bili

- **Ni nini:** Kifuniko cha kitu cha muundo wa AI kinachosoma hesabu ya mtoa huduma yenyewe ya tokeni baada ya kila raundi na kulipa hicho hasa.
- **Unakufanyia nini:** Ahadi ya "bili moja kwa raundi" (E1) hutimia hata makisio ya ombi yakikosea. Nambari ya mtoa huduma hushinda sikuzote.
- **Jaribu kwanza:** Mchoro wa bili. Fungua `Caliber-User-SDK/eval/svg/13-two-ledgers.svg`: charged == billed, raundi kwa raundi.

### A3 · Viwanda: mteja anayedhibitiwa kwa mstari mmoja

- **Ni nini:** `createCaliberProvider` na `createCaliberCompatibleProvider`: wape ufunguo na anwani na unapata mteja aliyening'iniziwa injini nzima.
- **Unakufanyia nini:** Njia ya kuchukua ya sekunde kumi. Uingizaji mmoja, wito mmoja, umedhibitiwa.
- **Jaribu kwanza:** `bun demo/pow-retry.mjs` hujenga mmoja dhidi ya bandia ya hapa. Soma mistari ile 20, ndicho funzo lote.

### A4 · Adapta ya Anthropic: lahaja ya pili

- **Ni nini:** Mshono ule ule, unaosema umbo la jumbe la Anthropic si la OpenAI.
- **Unakufanyia nini:** Badilisha mtoa huduma bila kubadilisha kidhibiti.
- **Jaribu kwanza:** `bun demo/explore-5-fringe.mjs` (kiendeshi cha mtumiaji). Jaribio la moshi huijenga na kukagua umbo lake. (Bado hakuna raundi za moja: miito ya moja kwa moja ya Anthropic inasubiri idhini ya wazi.)

### A5 · Vichanganuzi vya mtiririko: wasomaji wa waya

- **Ni nini:** Watafsiri wanaogeuza baiti za mtiririko za mtoa huduma (matukio yanayotumwa na seva) kuwa vipande safi vya maandishi, vipande vya fikra, na sababu za kumaliza. Kwa OpenAI, sambamba na OpenAI, na Anthropic.
- **Unakufanyia nini:** Mnyororo wa fikra hufika mzima kwa mpangilio (njia tupu ya OpenAI huupoteza wote: 0 kati ya 2 kwenye vipimo vyetu).
- **Jaribu kwanza:** `bun test test/caliber-wire.test.ts`. Umbizo la waya limebandikwa kipande kipande.

### A6 · Mzunguko unaodhibitiwa: wakala anayejiendesha mwendo

- **Ni nini:** Mzunguko wa wakala wa AI (fikiri → tenda → tazama, rudia) na gavana ndani yake: kila hatua ya mwendo, kila kushindwa kusamehewa au kujaribiwa.
- **Unakufanyia nini:** Mbio ndefu za wakala zisizopiga mtoa huduma wala kufa kwa 429 ya kwanza.
- **Jaribu kwanza:** `bun demo/explore-R2-loop-reducer.mjs`. Matukio saba ya kweli ya mzunguko yanayokunjwa katika hali inayoonekana.

### A7 · Adapta ya LLM inayodhibitiwa: mhasibu wa mzunguko

- **Ni nini:** Kipande ndani ya mzunguko kinachoweka mwendo kabla ya kila hatua na kusamehe hatua zilizoshindwa na kugusa mtiririko ili kupima.
- **Unakufanyia nini:** Hatua zisizonunua chochote hazigharimu chochote.
- **Jaribu kwanza:** `bun test test/caliber-governed-llm-adapter.test.ts`. Mwendo, msamaha, mguso, kila kimebandikwa.

### A8 · Kipunguza gumzo: mazungumzo kama hali safi

- **Ni nini:** Mashine ndogo ya hali inayokunja mtiririko wa matukio ya gumzo (maandishi, fikra, miito ya zana, mwisho) katika kitu kimoja safi cha mazungumzo.
- **Unakufanyia nini:** Anayeonyesha gumzo husoma kitu kimoja si dhoruba ya matukio. (Imethibitishwa sahihi kwenye Lean, nadharia zote 20.)
- **Jaribu kwanza:** Kichunguzi cha R2 hapo juu huishia na maandishi yamo, matumizi 10 ndani / 20 nje kikamilifu, hali imetulia na imekwisha.

### A9 · MCP kwa stdio: zana kwenye mashine yako

- **Ni nini:** Mteja wa itifaki ya muktadha wa muundo anayezungumza na seva za zana kwa ingizo/towe la kawaida (njia ya kale ambayo programu huzungumza).
- **Unakufanyia nini:** Wakala wako anaweza kuita zana za hapa. Na mteja hupuuza mistari ya takataka, hata 50 katikati ya mazungumzo.
- **Jaribu kwanza:** `bun demo/pow-mcp.mjs`. `call(20,22)=42` kupitia kelele ya makusudi.

### A10 · MCP kwa HTTP: zana mtandaoni

- **Ni nini:** Itifaki ile ile kwa maombi ya wavuti, yenye vikao: seva hutoa beji ya kikao, mteja hubeba, mzunguko hukubaliwa kwa usahihi.
- **Unakufanyia nini:** Zana za mbali. Na seva ikisahau kikao chako, mteja huunganisha tena mara moja na kucheza tena mara moja, kisha hujibu au kukuambia kwa uaminifu. (Imethibitishwa kwenye Lean, nadharia 11.)
- **Jaribu kwanza:** Mbio ile ile ya `pow-mcp`. `404 once → recovered 39+3=42`.

### A11 · JSON-RPC: bahasha chini ya MCP

- **Ni nini:** Umbizo la jumbe ambalo MCP imeandikwa: kila jumbe ina beji, njia, na vigezo; majibu hulinganishwa kwa beji.
- **Unakufanyia nini:** Hakuna cha moja. Ni karatasi ambayo barua zimeandikwa. Imefunikwa hapa ili ziara ikamilike.
- **Jaribu kwanza:** `bun test test/caliber-mcp.test.ts`, sehemu ya `JsonRpcClient`.

### A12 · Daraja la MCP: zana za seva kama zana za wakala

- **Ni nini:** Kiungo cha dunia mbili: hugundua zana za seva ya MCP na kuonyesha upya kila moja kama zana rahisi ya wakala yenye jina, maelezo, na kitufe cha `execute`.
- **Unakufanyia nini:** Elekeza kwenye seva ya zana unapata zana zinazoweza kutumika. Bila msimbo wa gundi.
- **Jaribu kwanza:** Mbio ile ile ya `pow-mcp`. `discovered toy_add, executed 40+2=42` kutoka ncha hadi ncha.

## Mifumo midogo: vyumba vya nyuma vya injini

Hizi kumi hufanya kazi ya kimya. Kila moja imejaribiwa, chache zimethibitishwa kwenye Lean, na hakuna inayohitaji uangalifu wako hadi ihitaji.

### S1 · Usanidi wa wakala na ruhusa: nani anaweza nini

- **Ni nini:** Vitambulisho vya wakala pamoja na mfumo wa ruhusa (ulinganifu kamili na wa jumla) unaoamua wakala upi unaweza kuita zana ipi.
- **Unakufanyia nini:** Mawakala wengi, kitango kimoja cha zana, hakuna ajali.
- **Jaribu kwanza:** `bun test test/caliber-agent.test.ts`.

### S2 · Muktadha: kuingiza yaliyopita dirishani

- **Ni nini:** Wajenzi, wabanaji, wakadiriaji na wakataji wanaopima maandishi ya mazungumzo na kuyaminya ili yaingie mipaka ya muundo.
- **Unakufanyia nini:** Vikao virefu havilipuki. Yaliyopita hubanwa kwa kipimo, hayakatwi kwa hofu.
- **Jaribu kwanza:** `bun test test/caliber-estimator.test.ts`.

### S3 · Kulabu: nyaya za mitego kwenye matukio

- **Ni nini:** Vitendaji vidogo vinavyowaka mambo yanapotokea (zana inaitwa, raundi inakwisha) na vinaweza kuruhusu, kurekebisha au kusimamisha.
- **Unakufanyia nini:** Vizuizi vinavyoandikwa mara moja na kusahaulika.
- **Jaribu kwanza:** `bun test test/caliber-hook.test.ts`.

### S4 · Mtiririko na aina za LLM: maumbo ya majibu

- **Ni nini:** Msamiati wa pamoja wa "jibu la AI linaonekanaje" (vipande vya maandishi, vipande vya fikra, hesabu za matumizi).
- **Unakufanyia nini:** Kila adapta husema lugha ile ile ya jibu, kwa hivyo kubadilisha mtoa huduma hakuiandiki upya msimbo wako kamwe.
- **Jaribu kwanza:** Hukimbia ndani ya kila tathmini ya mtiririko. Hakuna cha pekee cha kujaribu, huo ndio mzaha.

### S5 · Kumbukumbu: wakala anakumbuka nini

- **Ni nini:** Maghala (faili au Postgres) pamoja na utafutaji wa umuhimu, ili wakala ahifadhi kumbukumbu na kupata sahihi baadaye.
- **Unakufanyia nini:** Ukweli wa jana uliopatikana kwa shida ni utafutaji wa leo wa mstari mmoja.
- **Jaribu kwanza:** `bun test test/caliber-memory.test.ts`.

### S6 · Skima: umbo la maumbo

- **Ni nini:** Ufafanuzi wa aina tu. Hakuna tabia, hakuna cha kuendesha.
- **Unakufanyia nini:** Msimbo uliobaki hukubaliana kitu kinaonekanaje. Imeorodheshwa ili ziara isiachie chochote.

### S7 · Stadi: kujua kipaji kipi kinafaa

- **Ni nini:** Kitambuzi kinachooanisha kazi na kipaji sahihi, na sajili inayoshika stadi zote.
- **Unakufanyia nini:** Wakala huchagua kazi kipaji sahihi si nyundo moja kwa kila msumari.
- **Jaribu kwanza:** `bun test test/caliber-skill.test.ts`.

### S8 · Hifadhi: zana zenye kumbukumbu zake

- **Ni nini:** Zana za faili na kazi zinazoungwa mkono na hifadhi ya kweli, pamoja na uhamiaji wa kumbukumbu za kale kwenye maumbo mapya.
- **Unakufanyia nini:** Matokeo ya zana hubaki na kunusurika uboreshaji.
- **Jaribu kwanza:** `bun test test/caliber-storage.test.ts`.

### S9 · Zana: kitango ambacho kila kitu kining'inia

- **Ni nini:** Mtekelezaji anayeendesha zana, sajili inayoorodhesha, na middleware (ruhusa, orodha nyeupe) zinazolinda.
- **Unakufanyia nini:** Kitango kimoja salama: sajili zana moja mara moja, iite kutoka popote, imelindwa kila mahali.
- **Jaribu kwanza:** `bun test test/caliber-tool.test.ts test/caliber-middleware.test.ts`.

### S10 · Vipande vya mzunguko: fikiri, tenda, kagua

- **Ni nini:** Mzunguko wa wakala uliogawanywa katika hatua zenye majina: kufikiri, kukusanya, kutekeleza, kukagua, pamoja na hali inayoshirikiwa.
- **Unakufanyia nini:** Kila hatua imethibitishwa pekee kwenye Lean (kiini, hali, hatua), kwa hivyo mzunguko mzima unasimama juu ya vipande vilivyokaguliwa.
- **Jaribu kwanza:** `bun test test/caliber-loop.test.ts`.

## Faili hii haifunikii nini (kwa makusudi)

- **Uthibitisho wenyewe**: nadharia 556 juu ya mizizi 38, na risiti. Anzia `Caliber-Provider-SDK/proofs/METHOD.md` kisha soma faili za Lean zinazotajwa na mistari ya sajili. Noob hii inakuambia kila uwezo *unafanya* nini; uthibitisho unakuambia *lazima*.
- **Hoja ya pesa**: kwa nini kuumba huokoa pesa za kweli. Hiyo ni hadithi ya README kuu (fremu ya Benki ya Midas), na faili hii hukataa kuibana katika aya.
- **Urekebishaji wa uzalishaji**: thamani saba za usanidi na michanganuo yake zinakaa `TUNING_DERIVATION` (`types.ts`) na mchanganuo kwa sehemu. Usinakili chochote upofu.

## Mizaha ya siri (iliyotembelewa)

Tafsiri hii hubeba seti ya pamoja ya michoro (13 + 7 SVG, kila moja inaweza kuzalishwa upya kutoka amri yake iliyochapishwa). Na mahali fulani kwenye ghala hii benki inahesabu siku zijazo ambazo hukuzitia sahihi kamwe. Mizaha iliyofichwa haijaorodheshwa hapa. Uwindaji mwema.

---
*Bwana Kiingereza · uaminifu: nambari zilizoganda · msimbo ulioganda · maonyo sahihi · kauli na mizaha huru · imetafsiriwa mara moja kwa lugha kwa sheria hizi.*
