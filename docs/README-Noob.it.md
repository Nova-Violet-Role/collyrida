<!--
SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>

SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2
-->

# Caliber README-Noob (italiano)

*Translation of [README-Noob.md](README-Noob.md). The numbers on this page were re-measured 2026-12-25; where this page and the English guide disagree, the English guide is canonical.*

![Caliber cover](cover/svg/caliber-cover.svg)

*Motto: « Chi tiene il timone non paga la tempesta. »*

**Per persone senza alcuna conoscenza di SDK o adattatori.** Se le
parole «SDK», «adattatore», «cadenzamento» o «congestione» non vi
dicono nulla, cominciate qui. In breve: **Caliber è un regolatore
del traffico IA.** Quando i vostri programmi parlano con un'IA,
Caliber decide a che velocità, in che quantità e in che ordine. Per
non essere mai rifiutati, non pagare mai tentativi ripetuti e non
sorvegliare mai un contatore.

> Regole di fedeltà (valgono in ogni traduzione): i **numeri**
> misurati restano identici; i **comandi e il codice** restano
> identici al byte; gli **avvisi** conservano il loro senso esatto;
> motto e sorprese possono essere ricreati liberamente.

## La visita guidata: da zero a regolati in dieci minuti

Serve solo Bun (il lanciatore JavaScript), nient'altro. Ogni passo qui
sotto è un comando; ciascuno stampa una riga che termina con `OK`
quando riesce.

**Passo 0. Entrare nel pilota utente.**

```bash
cd collyrida/Caliber-User-SDK
```

**Passo 1. Provare che il motore gira (né chiavi, né rete).**

```bash
bun demo/live-collyrida.mjs
```

Questo lancia la batteria giocattolo: otto facoltà, ciascuna
verificata contro una risposta nota in anticipo. Aspettatevi
`DUMMY-TOY-OK faculties=8`. Nulla lascia la vostra macchina. Il
«fornitore» è finto.

**Passo 2. Lanciare tutte le suite di test (ancora offline).**

```bash
bun test
```

Aspettatevi `810 pass / 0 fail`. Poi il pilota fornitore:

```bash
cd ../Caliber-Provider-SDK && bun test
```

Aspettatevi `128 pass / 0 fail`.

**Passo 3. Lanciare la batteria di prove di lavoro (offline).**

```bash
for p in pow-governor pow-laws pow-fleet pow-retry pow-mcp probe-tin; do bun demo/$p.mjs; done
```

Sei lanci, sei righe `OK`. Ciascuno esercita una vera facoltà contro
la versione pubblicata: il governatore, le leggi, la flotta, i
tentativi, MCP e le classi di traffico. I registri grezzi di un
lancio verde vivono in `collyrida/docs/pow/`, per confrontare riga
per riga.

**Passo 4. Fare un giro vero (serve il canale `cpa-gui`).**

```bash
bun demo/live-collyrida.mjs
```

Con una chiave live, questo aggiunge due giri veri dopo i giocattoli
e stampa `DUMMY-LIVE-OK turns=2`: la fattura misurata eguaglia la
fattura inviata dal fornitore, due volte.

**Passo 5. Visitare ogni facoltà una volta.** Il resto di questo file
è la visita: una tripla per facoltà: cos'è, cosa fa per voi e la
prima cosa da provare. Leggete dall'alto in basso, o saltate a ciò
che si è rotto.

## Il motore, facoltà per facoltà

### E1 · Il Governatore: il guardiano della fattura

- **Cos'è:** la parte che conta i vostri gettoni e decide quanto ogni
  richiesta attende prima di partire.
- **Cosa fa per voi:** una fattura per giro, uguale al conteggio del
  fornitore. Mai doppia, mai di più in silenzio.
- **Provate prima:** `bun demo/pow-governor.mjs`. Guardate
  `charged=604` eguagliare una fattura nota di 604, esattamente.

### E2 · YeahLaw: la finestra che respira

- **Cos'è:** una regola che apre una «finestra» (quanto potete
  inviare) quando la strada è libera e la stringe quando si riempie.
- **Cosa fa per voi:** svelti se libero e lenti se denso,
  automaticamente, senza pulsante da imparare.
- **Provate prima:** `bun demo/pow-laws.mjs`: `clean=16
  afterLoss=…` mostra la finestra che crolla di fronte al problema e
  tiene i suoi limiti.

### E3 · CoDel: il guardiano della coda

- **Cos'è:** un sensore che nota quando le richieste cominciano a
  fare coda e inserisce una piccola attesa *prima* che la coda si
  formi.
- **Cosa fa per voi:** il fornitore non arriva mai al punto di
  rifiuto, perché avete rallentato un passo prima.
- **Provate prima:** lo stesso lancio `pow-laws`: `clean=0ms
  busy=…ms` prova che il traffico libero non attende nulla e il
  traffico in coda attende con giustizia.

### E4 · Welford: il misuratore di dispersione

- **Cos'è:** una misura continua di quanto *variabili* sono i tempi
  di andata e ritorno, non solo di quanto lenti in media.
- **Cosa fa per voi:** distingue una vera coda in formazione da un
  singolo campione rumoroso, perché CoDel reagisca al vero, non al
  rumore.
- **Provate prima:** lo stesso lancio `pow-laws`: `mean=50.5
  var=841.67` eguaglia la risposta esatta da manuale per i numeri da
  1 a 100.

### E5 · CAKE: il divisore equo

- **Cos'è:** la regola che divide la vostra velocità permessa tra
  classi di traffico: il primo piano riceve di più, lo sfondo la
  metà, le sonde di misura il meno (100 / 50 / 12).
- **Cosa fa per voi:** la vostra chat interattiva non muore mai di
  fame perché un lavoro di sfondo è affamato.
- **Provate prima:** lo stesso lancio `pow-laws`:
  `shares=37037/18518/4444`, la divisione esatta di 60 000 gettoni
  in tre.

### E6 · FlowQueue: le finestre di partenza

- **Cos'è:** una coda dove ogni flusso riceve la sua finestra, perché
  le richieste cadenzate partano distanziate invece che in branco.
- **Cosa fa per voi:** niente mandrie tonanti. Dieci richieste
  pronte partono una per una, puntuali.
- **Provate prima:** `bun demo/pow-governor.mjs`: `order 12, slot
  1020` mostra due richieste che partono in ordine, a 20 ms l'una
  dall'altra.

### E7 · La Busta: il vostro budget

- **Cos'è:** il vostro tetto personale (quanti gettoni al minuto,
  quanta raffica, quanto attendere), annidato *dentro* il tetto del
  fornitore. Il vostro può solo essere minore, mai maggiore.
- **Cosa fa per voi:** dichiarate «questo è tutto ciò che voglio
  spendere» e il motore ve lo fa rispettare. Il totale del
  fornitore limita sempre la somma, ma dentro la vostra libertà è
  completa.
- **Provate prima:** `bun demo/pow-governor.mjs`: `clamp
  10000/20000/500` mostra una richiesta avida riportata nel suo
  recinto.

### E8 · Il Cluster: un tetto su molte macchine

- **Cos'è:** un budget unico condiviso da molti processi o server,
  perché dieci macchine non spendano ciascuna la velocità completa
  (l'errore «N × budget»).
- **Cosa fa per voi:** gestite una flotta senza moltiplicare la
  fattura per il numero di casse.
- **Provate prima:** `bun demo/pow-fleet.mjs`:
  `skew=37037/18518/4444` divide 60 000 tra tre membri, senza resto.

### E9 · Il Bacino: l'instradatore di riserva

- **Cos'è:** una lista di server dove i guasti vengono esclusi per
  una pausa e poi riammessi, tranne l'ultimo sano, che non esce mai
  dal servizio.
- **Cosa fa per voi:** un server morto smette di ricevere il vostro
  traffico in 3 guasti, e non restate mai senza destinazione.
- **Provate prima:** lo stesso lancio `pow-fleet`: `2 holds, 3
  demotes, 4999 out, 5000 back` fissa soglia e pausa esatte.

### E10 · Il Rapporto: il cruscotto onesto

- **Cos'è:** un'istantanea di ogni server più un rilevamento
  Prometheus (il formato standard che leggono gli strumenti di
  supervisione).
- **Cosa fa per voi:** gli operatori vedono cos'è successo. E ciò
  che non ha dati viene *omesso*, mai mostrato come uno zero
  bugiardo.
- **Provate prima:** lo stesso lancio `pow-fleet`: `fresh=0 rows`
  prova che un bacino fresco non riporta nulla invece di cifre
  false.

### E11 · Le Latte: tre classi di traffico

- **Cos'è:** ogni richiesta porta una di tre etichette: *interactive*
  (chat di primo piano, libera da cadenza per default), *bulk*
  (lavoro di sfondo, sempre cadenzato), *probe* (minuscole sonde di
  misura, molte e sottili).
- **Cosa fa per voi:** una parola, l'etichetta, scatena tutta la
  catena: peso, quota, velocità, attesa, finestra. Dite cos'è il
  traffico e il motore lo tratta di conseguenza.
- **Provate prima:** `bun demo/probe-tin.mjs` (pilota fornitore):
  `interactive=100/4 bulk=50/8 probe=12/16` nomina ogni classe.

### E12 · L'Adattatore di riprova: il gentile secondo tentativo

- **Cos'è:** un involucro che rinvia una richiesta fallita
  esattamente sui fallimenti che valgono una riprova (429, 500, 503,
  504, 529), aspettando il doppio ogni volta e obbedendo sempre
  all'indicazione «riprova dopo» del server.
- **Cosa fa per voi:** i singhiozzi passeggeri si curano da soli; un
  `400` (vostro errore) non viene mai riprovato, per fallire in
  fretta.
- **Provate prima:** `bun demo/pow-retry.mjs`: `3 calls, ok` mostra
  due fallimenti che diventano una risposta.

### E13 · Riprova di ciclo: seconde chance per giri interi

- **Cos'è:** quando un agente IA guida un giro in più passi e un
  passo fallisce in modo riprovabile, il ciclo rigioca il giro
  (fino a 3 tentativi).
- **Cosa fa per voi:** un 429 nel mezzo di una dura riflessione non
  butta la riflessione.
- **Provate prima:** lo stesso lancio `pow-retry`: `recovered after
  2 calls, wall=…ms` prova che un'indicazione del server di 3
  secondi è stata onorata, non ignorata.

### E14 · Riprova di giunta: seconde chance per invii singoli

- **Cos'è:** la stessa idea di riprova uno strato più in basso: un
  invio singolo che urta 429/500/503/504/529 viene ricadenzato e
  rispedito (fino a 2 riprove), dopo aver perdonato prima il budget
  del tentativo fallito.
- **Cosa fa per voi:** anche i chiamanti senza ciclo hanno una
  riprova di trasporto. E gli strati sono severi (il ciclo riprova
  i giri, la giunta riprova gli invii), così il caso peggiore è 3×3
  invii cadenzati, mai un martello.
- **Provate prima:** lo stesso lancio `pow-retry`: `429-then-200
  answers in 2 attempts` contro un finto server locale.

### E15 · Gli Errori: fallimenti con nome

- **Cos'è:** ogni fallimento porta un nome tipizzato (`429`, `tempo
  scaduto`, `connessione rifiutata`…) invece di una stringa
  misteriosa.
- **Cosa fa per voi:** il vostro codice distingue «riprova più tardi»
  da «correggi la richiesta» leggendo il nome.
- **Provate prima:** `bun test test/caliber-errors.test.ts` (pilota
  utente). Il 100% del file errori è coperto.

### E16 · Il Servizio: la porta della sala macchine

- **Cos'è:** l'unico oggetto a cui tutto il resto si appende,
  costruito sulla libreria Effect (promesse di lusso con
  superpoteri).
- **Cosa fa per voi:** una porta a cui bussare: cadenza, regolamento,
  perdono, statistiche. Tutto E1–E15 risponde attraverso essa.
- **Provate prima:** ogni sonda qui sopra bussa a questa porta; non
  c'è passo separato, ed è proprio l'idea.

## L'adattatore: dove il motore tocca l'IA

### A1 · La giunta: ogni richiesta, regolata

- **Cos'è:** un involucro della normale funzione di richiesta web:
  cadenza prima, finestra di coda, invio, misura del viaggio,
  conteggio di ogni rifiuto.
- **Cosa fa per voi:** mettetelo dove stava la funzione nuda e ogni
  richiesta che lo attraversa è modellata. Nient'altro cambia.
- **Provate prima:** la prima facoltà della batteria giocattolo:
  `bun demo/live-collyrida.mjs` mostra il controllo di giunta prima
  di ogni chiamata live.

### A2 · Il modello governato: il guardiano della fattura

- **Cos'è:** un involucro di un oggetto modello IA che legge il
  conteggio gettoni proprio del fornitore dopo ogni giro e regola
  giusto quello.
- **Cosa fa per voi:** la promessa «una fattura per giro» (E1) vale
  anche quando la stima della richiesta era sbagliata. Il numero
  del fornitore vince, sempre.
- **Provate prima:** la figura di fatturazione. Aprite
  `Caliber-User-SDK/eval/svg/13-two-ledgers.svg`: addebitato ==
  dovuto, giro dopo giro.

### A3 · Le fabbriche: un cliente governato in una riga

- **Cos'è:** `createCaliberProvider` e
  `createCaliberCompatibleProvider`: dategli chiave e indirizzo,
  ricevete un cliente con tutto il motore attaccato.
- **Cosa fa per voi:** la via dei dieci secondi. Un import, una
  chiamata, governato.
- **Provate prima:** `bun demo/pow-retry.mjs` ne costruisce uno
  contro un finto locale. Leggete quelle 20 righe. È tutto il
  tutoriale.

### A4 · L'adattatore Anthropic: un secondo dialetto

- **Cos'è:** la stessa giunta, che parla la forma di messaggi
  Anthropic invece della forma OpenAI.
- **Cosa fa per voi:** cambiate fornitore senza cambiare regolatore.
- **Provate prima:** `bun demo/explore-5-fringe.mjs` (pilota utente). Il test di fumo lo costruisce e ne verifica la forma. (Ancora
  nessun giro live: le chiamate dirette Anthropic attendono un via
  esplicito.)

### A5 · I lettori di flusso: lettori del filo

- **Cos'è:** traduttori che convertono i byte diffusi del fornitore
  (eventi inviati dal server) in pezzi puliti di testo, pezzi di
  riflessione e motivi di fine per OpenAI, OpenAI-compatibile e
  Anthropic.
- **Cosa fa per voi:** la catena di riflessione arriva intera e in
  ordine (il percorso OpenAI nudo la perde intera: 0 giri su 2 nelle
  nostre misure).
- **Provate prima:** `bun test test/caliber-wire.test.ts`. Il
  formato del filo, fissato pezzo per pezzo.

### A6 · Il ciclo governato: un agente col suo ritmo

- **Cos'è:** un ciclo di agente IA (pensare → agire → osservare,
  ripetere) col governatore dentro: ogni passo cadenzato, ogni
  fallimento perdonato o riprovato.
- **Cosa fa per voi:** lunghe corse di agente che né martellano il
  fornitore né muoiono al primo 429.
- **Provate prima:** `bun demo/explore-R2-loop-reducer.mjs`. Sette
  veri eventi di ciclo che si piegano in stato visibile.

### A7 · L'adattatore LLM governato: il contabile del ciclo

- **Cos'è:** il pezzo dentro il ciclo che cadenza prima di ogni
  passo, perdona i passi falliti e campiona il flusso per misurare.
- **Cosa fa per voi:** i passi che nulla comprarono nulla costano.
- **Provate prima:** `bun test
  test/caliber-governed-llm-adapter.test.ts`. Cadenza, perdono,
  campionamento, ciascuno fissato.

### A8 · Il riduttore di chat: conversazione in stato pulito

- **Cos'è:** una minuscola macchina a stati che piega un flusso di
  eventi di chat (testo, riflessione, chiamate, fine) in un solo
  oggetto di conversazione ordinato.
- **Cosa fa per voi:** chi mostra la chat legge un oggetto, non una
  tempesta di eventi. (Provato corretto in Lean, i 20 teoremi.)
- **Provate prima:** la sonda R2 qui sopra finisce con testo
  presente, uso esattamente 10 entrati / 20 usciti, stato
  inattivo-e-finito.

### A9 · MCP su stdio: attrezzi sulla vostra macchina

- **Cos'è:** un cliente del Protocollo di Contesto di Modello che
  parla coi server di attrezzi via ingresso/uscita standard (il modo
  classico in cui i programmi si parlano).
- **Cosa fa per voi:** il vostro agente può chiamare attrezzi locali. E il cliente ignora le righe spazzatura, anche 50 in mezzo a una
  conversazione.
- **Provate prima:** `bun demo/pow-mcp.mjs`: `call(20,22)=42`
  attraverso rumore deliberato.

### A10 · MCP su HTTP: attrezzi in rete

- **Cos'è:** lo stesso protocollo in richieste web, con sessioni: il
  server consegna un identificativo di sessione, il cliente lo porta,
  le rotazioni sono adottate esatte.
- **Cosa fa per voi:** attrezzi remoti. E se il server dimentica la
  vostra sessione, il cliente riconnette una volta e rigioca una
  volta, poi risponde o ve lo dice onestamente. (Provato in Lean, 11
  teoremi.)
- **Provate prima:** lo stesso lancio `pow-mcp`: `404 once →
  recovered 39+3=42`.

### A11 · JSON-RPC: la busta sotto MCP

- **Cos'è:** il formato di messaggi in cui MCP è scritto: ogni
  messaggio ha identificativo, metodo e parametri; le risposte si
  accoppiano per identificativo.
- **Cosa fa per voi:** nulla di diretto. È la carta su cui le
  lettere sono scritte. È coperto qui perché la visita sia completa.
- **Provate prima:** `bun test test/caliber-mcp.test.ts`, la sezione
  `JsonRpcClient`.

### A12 · Il ponte MCP: attrezzi server come attrezzi agente

- **Cos'è:** la giuntura dei due mondi: scopre gli attrezzi di un
  server MCP e presenta ciascuno come semplice attrezzo di agente
  con nome, descrizione e pulsante `esegui`.
- **Cosa fa per voi:** puntate un server di attrezzi, ricevete
  attrezzi usabili. Senza codice colla.
- **Provate prima:** lo stesso lancio `pow-mcp`: `discovered
  toy_add, executed 40+2=42` da capo a fondo.

## I sottosistemi: i retroscena del motore

Questi dieci fanno il lavoro silenzioso. Ciascuno è testato, vari
sono provati in Lean, e nessuno ha bisogno della vostra attenzione
finché non ne ha bisogno.

### S1 · Configurazione agente e permessi: chi può cosa

- **Cos'è:** identità di agente più un sistema di permessi
  (corrispondenze esatte e jolly) che decide quale agente può
  chiamare quale attrezzo.
- **Cosa fa per voi:** molti agenti, una rastrelliera di attrezzi,
  nessun incidente.
- **Provate prima:** `bun test test/caliber-agent.test.ts`.

### S2 · Contesto: far stare il passato nella finestra

- **Cos'è:** costruttori, compattatori, stimatori e potatori che
  misurano il testo di conversazione e lo pressano perché stia nei
  limiti del modello.
- **Cosa fa per voi:** le sessioni lunghe non esplodono. Il passato
  è compresso per misura, non tritato per panico.
- **Provate prima:** `bun test test/caliber-estimator.test.ts`.

### S3 · Ganci: fili tesi sugli eventi

- **Cos'è:** piccole funzioni che scattano quando accadono cose (un
  attrezzo chiamato, un giro finito) e possono permetterle,
  modificarle o fermarle.
- **Cosa fa per voi:** parapetti che scrivete una volta e dimenticate.
- **Provate prima:** `bun test test/caliber-hook.test.ts`.

### S4 · Flusso e tipi LLM: le forme delle risposte

- **Cos'è:** il vocabolario condiviso di «com'è una risposta di IA»
  (pezzi di testo, pezzi di riflessione, conteggi d'uso).
- **Cosa fa per voi:** ogni adattatore parla la stessa lingua di
  risposta, così cambiare fornitore non riscrive mai il vostro
  codice.
- **Provate prima:** gira dentro ogni valutazione diffusa. Nulla di
  separato da provare, ed è proprio l'idea.

### S5 · Memoria: ciò che l'agente trattiene

- **Cos'è:** depositi (file o Postgres) più ricerca per pertinenza,
  perché un agente archivi ricordi e ritrovi il giusto dopo.
- **Cosa fa per voi:** il dato duramente guadagnato ieri è la ricerca
  di una riga di oggi.
- **Provate prima:** `bun test test/caliber-memory.test.ts`.

### S6 · Schema: la forma delle forme

- **Cos'è:** solo definizioni di tipi. Nessun comportamento, nulla da
  lanciare.
- **Cosa fa per voi:** il resto del codice concorda su com'è una cosa.
  Elencato perché la visita nulla ometta.

### S7 · Talenti: sapere quale dono conviene

- **Cos'è:** un rilevatore che abbina un compito al talento giusto, e
  un registro che tiene tutti i talenti.
- **Cosa fa per voi:** l'agente sceglie il talento giusto per il
  lavoro invece di un martello per ogni chiodo.
- **Provate prima:** `bun test test/caliber-skill.test.ts`.

### S8 · Magazzino: attrezzi con memoria propria

- **Cos'è:** attrezzi di file e compiti su magazzino vero, più
  migrazione di vecchi ricordi alle nuove forme.
- **Cosa fa per voi:** i risultati di attrezzi persistono e
  sopravvivono agli aggiornamenti.
- **Provate prima:** `bun test test/caliber-storage.test.ts`.

### S9 · Attrezzi: la rastrelliera dove tutto pende

- **Cos'è:** l'esecutore che lancia gli attrezzi, il registro che li
  elenca, e i middleware (permessi, liste bianche) che li custodiscono.
- **Cosa fa per voi:** una sola rastrelliera sicura: registrate un
  attrezzo una volta, chiamatelo da ovunque, custodito ovunque.
- **Provate prima:** `bun test test/caliber-tool.test.ts
  test/caliber-middleware.test.ts`.

### S10 · I pezzi del ciclo: pensare, agire, verificare

- **Cos'è:** il ciclo di agente diviso in fasi nominate: pensare,
  raccogliere, eseguire, verificare, più lo stato che condividono.
- **Cosa fa per voi:** ogni fase provata a parte in Lean (nucleo,
  stato, passi), così tutto il ciclo si regge su parti verificate.
- **Provate prima:** `bun test test/caliber-loop.test.ts`.

## Cosa questo file non copre (apposta)

- **Le prove stesse**: 556 teoremi su 38 radici, con ricevuta.
  Cominciate da `Caliber-Provider-SDK/proofs/METHOD.md`, poi leggete
  i file Lean che citano le righe del registro. Questo Noob vi dice
  cosa ogni facoltà *fa*; le prove vi dicono che lo *deve*.
- **L'argomento del denaro**: perché il modellamento risparmia
  denaro vero. È la storia del README principale (la cornice della
  Banca Midas), e questo file si rifiuta di comprimerla in un
  paragrafo.
- **La taratura di produzione**: i sette valori di configurazione e
  le loro derivazioni vivono in `TUNING_DERIVATION` (`types.ts`) con
  una derivazione per campo. Non copiate nulla alla cieca.

## Sorprese (quelle visitate)

Questa traduzione porta il gioco condiviso di figure (13 + 7 SVG,
ciascuno rigenerabile dal suo comando stampato). E da qualche parte
in questo deposito una banca conta futuri che non avete mai firmato.
Le sorprese nascoste non sono elencate qui. Buona caccia.

---
*Master inglese · fedeltà: numeri congelati · codice congelato ·
avvisi esatti · motto e sorprese liberi · tradotto una volta per
lingua sotto queste regole.*
