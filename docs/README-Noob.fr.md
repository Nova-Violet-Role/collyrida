<!--
SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>

SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2
-->

# Caliber README-Noob (français)

*Translation of [README-Noob.md](README-Noob.md). The numbers on this page were re-measured 2026-12-25; where this page and the English guide disagree, the English guide is canonical.*

![Caliber cover](cover/svg/caliber-cover.svg)

*Devise : « Qui tient le gouvernail ne paie pas la tempête. »*

**Pour les personnes sans aucune connaissance des SDK ou des
adaptateurs.** Si les mots « SDK », « adaptateur », « cadencement » ou
« congestion » ne vous disent rien, commencez ici. En bref :
**Caliber est un régulateur pour le trafic IA.** Quand vos programmes
parlent à une IA, Caliber décide à quelle vitesse, en quelle quantité
et dans quel ordre. Pour ne jamais être refusé, ne jamais payer des
relances et ne jamais surveiller un compteur.

> Règles de fidélité (valables dans chaque traduction) : les **nombres**
> mesurés restent identiques ; les **commandes et le code** restent
> identiques à l'octet près ; les **avertissements** gardent leur sens
> exact ; devise et surprises peuvent être librement recréés.

## La visite guidée : de zéro à régulé en dix minutes

Il suffit de Bun (le lanceur JavaScript), rien d'autre. Chaque étape
ci-dessous est une commande ; chacune affiche une ligne se terminant
par `OK` quand elle réussit.

**Étape 0. Entrer dans le pilote utilisateur.**

```bash
cd collyrida/Caliber-User-SDK
```

**Étape 1. Prouver que le moteur tourne (ni clés, ni réseau).**

```bash
bun demo/live-collyrida.mjs
```

Ceci lance la batterie jouet : huit facultés, chacune vérifiée contre
une réponse connue d'avance. Attendez `DUMMY-TOY-OK faculties=8`.
Rien ne quitte votre machine. Le « fournisseur » n'est pas un vrai.

**Étape 2. Lancer toutes les suites de tests (toujours hors ligne).**

```bash
bun test
```

Attendez `810 pass / 0 fail`. Puis le pilote fournisseur :

```bash
cd ../Caliber-Provider-SDK && bun test
```

Attendez `128 pass / 0 fail`.

**Étape 3. Lancer la batterie de preuves fournisseur (hors ligne).**

```bash
for p in pow-governor pow-laws pow-fleet pow-retry pow-mcp probe-tin; do bun demo/$p.mjs; done
```

Six lancements, six lignes `OK`. Chacun exerce une vraie faculté
contre la version livrée : le gouverneur, les lois, la flotte, les
relances, MCP et les classes de trafic. Les journaux bruts d'un
lancement vert vivent dans `collyrida/docs/pow/` pour comparer ligne
par ligne.

**Étape 4. Faire un vrai tour (nécessite la voie `cpa-gui`).**

```bash
bun demo/live-collyrida.mjs
```

Avec une clé live, ceci ajoute deux vrais tours après les jouets et
affiche `DUMMY-LIVE-OK turns=2` : la facture mesurée égale la facture
envoyée par le fournisseur, deux fois.

**Étape 5. Visiter chaque faculté une fois.** Le reste de ce fichier
est la visite : un triple par faculté : ce que c'est, ce que ça fait
pour vous et la première chose à essayer. Lisez de haut en bas, ou
sautez à ce qui a cassé.

## Le moteur, faculté par faculté

### E1 · Le Gouverneur : le gardien de la facture

- **Ce que c'est :** la partie qui compte vos jetons et décide combien
  de temps chaque requête attend avant de partir.
- **Ce que ça fait pour vous :** une facture par tour, égale au
  décompte du fournisseur. Jamais double, jamais plus en silence.
- **Essayez d'abord :** `bun demo/pow-governor.mjs`. Regardez
  `charged=604` égaler une facture connue de 604, exactement.

### E2 · YeahLaw : la fenêtre qui respire

- **Ce que c'est :** une règle qui ouvre une « fenêtre » (combien vous
  pouvez envoyer) quand la route est libre et la rétrécit quand elle
  s'encombre.
- **Ce que ça fait pour vous :** vite quand c'est libre et lentement
  quand c'est dense, automatiquement, sans bouton à apprendre.
- **Essayez d'abord :** `bun demo/pow-laws.mjs` : `clean=16
  afterLoss=…` montre la fenêtre qui s'effondre sur incident tout en
  gardant ses bornes.

### E3 · CoDel : le guetteur de file

- **Ce que c'est :** un capteur qui remarque que les requêtes
  commencent à faire la queue et ajoute une petite attente *avant*
  que la file ne se forme.
- **Ce que ça fait pour vous :** le fournisseur n'atteint jamais le
  point de refus, parce que vous avez ralenti une étape plus tôt.
- **Essayez d'abord :** même lancement `pow-laws` : `clean=0ms
  busy=…ms` prouve que le trafic libre n'attend rien et le trafic en
  file attend justement.

### E4 · Welford : le mesureur d'écart

- **Ce que c'est :** une mesure continue de la *variabilité* des
  allers-retours, pas seulement de leur lenteur moyenne.
- **Ce que ça fait pour vous :** distingue une vraie file qui se
  forme d'un simple échantillon bruyant, pour que CoDel réagisse au
  vrai, pas au parasite.
- **Essayez d'abord :** même lancement `pow-laws` : `mean=50.5
  var=841.67` égale la réponse exacte des manuels pour les nombres
  de 1 à 100.

### E5 · CAKE : le diviseur équitable

- **Ce que c'est :** la règle qui partage votre débit autorisé entre
  classes de trafic : l'avant-plan reçoit le plus, l'arrière-plan la
  moitié, les sondes de mesure le moins (100 / 50 / 12).
- **Ce que ça fait pour vous :** votre discussion interactive ne meurt
  jamais de faim parce qu'une tâche de fond est affamée.
- **Essayez d'abord :** même lancement `pow-laws` :
  `shares=37037/18518/4444`, le partage exact de 60 000 jetons en
  trois.

### E6 · FlowQueue : les créneaux de départ

- **Ce que c'est :** une file d'attente où chaque flux reçoit son
  créneau, pour que les requêtes cadencées partent espacées au lieu
  de partir en troupeau.
- **Ce que ça fait pour vous :** pas de ruée. Dix requêtes prêtes
  partent une par une, à l'heure.
- **Essayez d'abord :** `bun demo/pow-governor.mjs` : `order 12, slot
  1020` montre deux requêtes partant en ordre, à 20 ms d'intervalle.

### E7 · L'Enveloppe : votre propre budget

- **Ce que c'est :** votre plafond personnel (combien de jetons par
  minute, quelle rafale, combien de temps attendre), niché *dans* le
  plafond du fournisseur. Le vôtre ne peut être que plus petit.
- **Ce que ça fait pour vous :** vous déclarez « voici tout ce que je
  veux dépenser » et le moteur vous y tient. Le total du fournisseur
  borne toujours la somme, mais à l'intérieur votre liberté est
  complète.
- **Essayez d'abord :** `bun demo/pow-governor.mjs` : `clamp
  10000/20000/500` montre une demande gourmande ramenée dans sa
  clôture.

### E8 · Le Cluster : un plafond pour plusieurs machines

- **Ce que c'est :** un budget unique partagé par plusieurs processus
  ou serveurs, pour que dix machines ne dépensent pas chacune le
  débit complet (l'erreur « N × budget »).
- **Ce que ça fait pour vous :** exploitez une flotte sans multiplier
  votre facture par le nombre de boîtes.
- **Essayez d'abord :** `bun demo/pow-fleet.mjs` :
  `skew=37037/18518/4444` partage 60 000 entre trois membres, sans
  reste perdu.

### E9 · Le Bassin : le routeur de bascule

- **Ce que c'est :** une liste de serveurs où les défaillants sont
  exclus pour une pause, puis réadmis. Sauf le dernier sain, qui ne
  quitte jamais le service.
- **Ce que ça fait pour vous :** un serveur mort cesse de recevoir
  votre trafic en 3 échecs, et vous ne vous retrouvez jamais sans destination.
- **Essayez d'abord :** même lancement `pow-fleet` : `2 holds, 3
  demotes, 4999 out, 5000 back` fige le seuil et la pause exacts.

### E10 · Le Rapport : le tableau de bord honnête

- **Ce que c'est :** un instantané de chaque serveur plus un relevé
  Prometheus (le format standard que lisent les outils de
  supervision).
- **Ce que ça fait pour vous :** les opérateurs voient ce qui s'est
  passé. Et ce qui n'a pas de données est *omis*, jamais affiché
  comme un zéro menteur.
- **Essayez d'abord :** même lancement `pow-fleet` : `fresh=0 rows`
  prouve qu'un bassin neuf ne rapporte rien plutôt que de faux
  chiffres.

### E11 · Les Boîtes : trois classes de trafic

- **Ce que c'est :** chaque requête porte l'une des trois étiquettes :
  *interactive* (discussion d'avant-plan, libre de cadence par
  défaut), *bulk* (travail de fond, toujours cadencé), *probe*
  (minuscules sondes de mesure, nombreuses et fines).
- **Ce que ça fait pour vous :** un mot, l'étiquette, déclenche
  toute la chaîne : poids, part, débit, attente, créneau. Dites ce
  qu'est le trafic et le moteur le traite en conséquence.
- **Essayez d'abord :** `bun demo/probe-tin.mjs` (pilote fournisseur)
  : `interactive=100/4 bulk=50/8 probe=12/16` nomme chaque classe.

### E12 · L'Adaptateur de relance : le poli second essai

- **Ce que c'est :** une enveloppe qui renvoie une requête échouée
  exactement sur les échecs qui valent une relance (429, 500, 503,
  504, 529), en attendant deux fois plus longtemps chaque fois, et
  en obéissant toujours à l'indication « réessayer après » du
  serveur.
- **Ce que ça fait pour vous :** les hoquets passagers se guérissent
  seuls ; un `400` (votre erreur) n'est jamais relancé, pour échouer
  vite.
- **Essayez d'abord :** `bun demo/pow-retry.mjs` : `3 calls, ok`
  montre deux échecs devenant une réponse.

### E13 · Relance de boucle : secondes chances pour tours entiers

- **Ce que c'est :** quand un agent IA mène un tour en plusieurs
  étapes et qu'une étape subit un échec relançable, la boucle rejoue
  le tour (jusqu'à 3 essais).
- **Ce que ça fait pour vous :** un 429 au milieu d'une dure réflexion
  ne jette pas la réflexion.
- **Essayez d'abord :** même lancement `pow-retry` : `recovered after
  2 calls, wall=…ms` prouve qu'une indication serveur de 3 secondes
  a été honorée, pas ignorée.

### E14 · Relance de joint : secondes chances pour envois uniques

- **Ce que c'est :** la même idée de relance une couche plus bas : un
  envoi unique frappant 429/500/503/504/529 est re-cadencé et renvoyé
  (jusqu'à 2 relances), après avoir pardonné le budget de l'essai
  manqué.
- **Ce que ça fait pour vous :** même les appelants sans boucle ont
  une relance de transport. Et l'étagement est strict (la boucle
  relance les tours, le joint relance les envois), donc le pire des
  cas est 3×3 envois cadencés, jamais un marteau.
- **Essayez d'abord :** même lancement `pow-retry` : `429-then-200
  answers in 2 attempts` contre un faux serveur local.

### E15 · Les Erreurs : des échecs avec des noms

- **Ce que c'est :** chaque échec porte un nom typé (`429`,
  `délai dépassé`, `connexion refusée`…) au lieu d'une chaîne
  mystérieuse.
- **Ce que ça fait pour vous :** votre code distingue « réessayez plus
  tard » de « corrigez votre requête » en lisant le nom.
- **Essayez d'abord :** `bun test test/caliber-errors.test.ts`
  (pilote utilisateur). 100 % du fichier d'erreurs est couvert.

### E16 · Le Service : la porte de la salle des machines

- **Ce que c'est :** l'objet unique auquel tout le reste se rattache,
  bâti sur la bibliothèque Effect (des promesses de luxe aux
  super-pouvoirs).
- **Ce que ça fait pour vous :** une porte où frapper : cadence,
  règlement, pardon, statistiques. Tout E1–E15 répond à travers
  elle.
- **Essayez d'abord :** chaque sonde ci-dessus frappe à cette porte ;
  il n'y a pas d'étape séparée, c'est bien l'idée.

## L'adaptateur : où le moteur rencontre l'IA

### A1 · La jointure : chaque requête, régulée

- **Ce que c'est :** un habillage de la fonction ordinaire de requête
  web : cadence d'abord, créneau de file, envoi, mesure de
  l'aller-retour, comptage de tout refus.
- **Ce que ça fait pour vous :** posez-le où était la fonction nue et
  chaque requête qui le traverse est façonnée. Rien d'autre ne
  change.
- **Essayez d'abord :** la première faculté de la batterie jouet :
  `bun demo/live-collyrida.mjs` affiche le contrôle du joint avant
  tout appel live.

### A2 · Le modèle gouverné : le guetteur de facture

- **Ce que c'est :** un habillage d'un objet modèle IA qui lit le
  décompte de jetons du fournisseur après chaque tour et règle
  exactement cela.
- **Ce que ça fait pour vous :** la promesse « une facture par tour »
  (E1) tient même quand l'estimation de la requête était fausse. Le
  chiffre du fournisseur gagne, toujours.
- **Essayez d'abord :** la figure de facturation. Ouvrez
  `Caliber-User-SDK/eval/svg/13-two-ledgers.svg` : facturé == dû,
  tour après tour.

### A3 · Les fabriques : un client gouverné en une ligne

- **Ce que c'est :** `createCaliberProvider` et
  `createCaliberCompatibleProvider` : donnez-leur une clé et une
  adresse, recevez un client avec tout le moteur attaché.
- **Ce que ça fait pour vous :** l'adoption en dix secondes. Un
  import, un appel, gouverné.
- **Essayez d'abord :** `bun demo/pow-retry.mjs` en construit un
  contre un faux local. Lisez ces 20 lignes. C'est tout le tutoriel.

### A4 · L'adaptateur Anthropic : un second dialecte

- **Ce que c'est :** le même joint, parlant la forme de messages
  Anthropic au lieu de la forme OpenAI.
- **Ce que ça fait pour vous :** changez de fournisseur sans changer
  de régulateur.
- **Essayez d'abord :** `bun demo/explore-5-fringe.mjs` (pilote
  utilisateur). Le test de fumée le construit et vérifie sa forme.
  (Aucun tour live pour l'instant : les appels Anthropic directs
  attendent un feu vert explicite.)

### A5 · Les analyseurs de flux : lecteurs du fil

- **Ce que c'est :** des traducteurs qui transforment les octets
  diffusés du fournisseur (événements envoyés par le serveur) en
  morceaux de texte propres, morceaux de réflexion et raisons de fin, pour OpenAI, OpenAI-compatible et Anthropic.
- **Ce que ça fait pour vous :** la chaîne de réflexion arrive entière
  et en ordre (le chemin OpenAI nu la perd entièrement : 0 tours sur
  2 dans nos mesures).
- **Essayez d'abord :** `bun test test/caliber-wire.test.ts`. Le
  format du fil figé morceau par morceau.

### A6 · La boucle gouvernée : un agent qui se cadence

- **Ce que c'est :** une boucle d'agent IA (réfléchir → agir →
  observer, répéter) avec le gouverneur dedans : chaque étape
  cadencée, chaque échec pardonné ou relancé.
- **Ce que ça fait pour vous :** de longs tours d'agent qui ne
  martèlent pas le fournisseur et ne meurent pas au premier 429.
- **Essayez d'abord :** `bun demo/explore-R2-loop-reducer.mjs`. Sept
  vrais événements de boucle se pliant en état visible.

### A7 · L'adaptateur LLM gouverné : le comptable de la boucle

- **Ce que c'est :** la pièce dans la boucle qui cadence avant chaque
  étape, pardonne les étapes manquées et sonde le flux pour mesure.
- **Ce que ça fait pour vous :** les étapes qui n'ont rien acheté ne
  coûtent rien.
- **Essayez d'abord :** `bun test
  test/caliber-governed-llm-adapter.test.ts`. Cadence, pardon,
  sondage, chacun figé.

### A8 · Le réducteur de discussion : la conversation en état propre

- **Ce que c'est :** une minuscule machine à états qui plie un flux
  d'événements de discussion (texte, réflexion, appels d'outils,
  fin) en un seul objet de conversation rangé.
- **Ce que ça fait pour vous :** qui affiche la discussion lit un
  objet, pas une tempête d'événements. (Prouvé correct en Lean, les
  20 théorèmes.)
- **Essayez d'abord :** la sonde R2 ci-dessus finit avec texte
  présent, usage exactement 10 entrés / 20 sortis, état inactif-et-
  fini.

### A9 · MCP sur stdio : des outils sur votre machine

- **Ce que c'est :** un client pour le Protocole de Contexte de
  Modèle qui parle aux serveurs d'outils par l'entrée/sortie
  standard (la façon classique dont les programmes se parlent).
- **Ce que ça fait pour vous :** votre agent peut appeler des outils
  locaux. Et le client ignore les lignes parasites, même 50 au
  milieu d'une conversation.
- **Essayez d'abord :** `bun demo/pow-mcp.mjs` : `call(20,22)=42` à
  travers un bruit délibéré.

### A10 · MCP sur HTTP : des outils sur le réseau

- **Ce que c'est :** le même protocole en requêtes web, avec sessions :
  le serveur remet un identifiant de session, le client le porte, les
  rotations sont adoptées exactement.
- **Ce que ça fait pour vous :** des outils distants. Et si le
  serveur oublie votre session, le client reconnecte une fois et
  rejoue une fois, puis répond ou vous le dit honnêtement. (Prouvé
  en Lean, 11 théorèmes.)
- **Essayez d'abord :** même lancement `pow-mcp` : `404 once →
  recovered 39+3=42`.

### A11 · JSON-RPC : l'enveloppe sous MCP

- **Ce que c'est :** le format des messages dont MCP est écrit :
  chaque message a un identifiant, une méthode et des paramètres ;
  les réponses s'apparient par identifiant.
- **Ce que ça fait pour vous :** rien directement. C'est le papier
  sur lequel les lettres sont écrites. Il est couvert ici pour que
  la visite soit complète.
- **Essayez d'abord :** `bun test test/caliber-mcp.test.ts`, la
  section `JsonRpcClient`.

### A12 · Le pont MCP : outils serveur comme outils agent

- **Ce que c'est :** la jonction des deux mondes : il découvre les
  outils d'un serveur MCP et présente chacun comme un simple outil
  d'agent avec nom, description et bouton `exécuter`.
- **Ce que ça fait pour vous :** pointez un serveur d'outils,
  recevez des outils utilisables. Aucun code de colle.
- **Essayez d'abord :** même lancement `pow-mcp` : `discovered
  toy_add, executed 40+2=42` de bout en bout.

## Les sous-systèmes : les arrière-salles du moteur

Ces dix font le travail silencieux. Chacun est testé, plusieurs sont
prouvés en Lean, et aucun n'a besoin de votre attention jusqu'à ce
qu'il en ait besoin.

### S1 · Config d'agent et permissions : qui peut quoi

- **Ce que c'est :** des identités d'agent plus un système de
  permissions (correspondances exactes et jokers) qui décide quel
  agent peut appeler quel outil.
- **Ce que ça fait pour vous :** beaucoup d'agents, un seul râtelier
  d'outils, aucun accident.
- **Essayez d'abord :** `bun test test/caliber-agent.test.ts`.

### S2 · Contexte : faire tenir le passé dans la fenêtre

- **Ce que c'est :** des constructeurs, compacteurs, estimateurs et
  élagueurs qui mesurent le texte de conversation et le pressent pour
  tenir dans les limites du modèle.
- **Ce que ça fait pour vous :** les longues sessions n'explosent pas. Le passé est compressé par mesure, pas haché par panique.
- **Essayez d'abord :** `bun test test/caliber-estimator.test.ts`.

### S3 · Crochets : des fils-pièges sur événements

- **Ce que c'est :** de petites fonctions qui se déclenchent quand des
  choses arrivent (un outil appelé, un tour fini) et peuvent les
  autoriser, modifier ou arrêter.
- **Ce que ça fait pour vous :** des garde-fous écrits une fois et
  oubliés.
- **Essayez d'abord :** `bun test test/caliber-hook.test.ts`.

### S4 · Flux et types LLM : les formes des réponses

- **Ce que c'est :** le vocabulaire partagé de « à quoi ressemble une
  réponse d'IA » (morceaux de texte, morceaux de réflexion, décomptes
  d'usage).
- **Ce que ça fait pour vous :** chaque adaptateur parle la même
  langue de réponse, donc changer de fournisseur ne réécrit jamais
  votre code.
- **Essayez d'abord :** il tourne dans chaque évaluation diffusée.
  Rien de séparé à essayer, c'est bien l'idée.

### S5 · Mémoire : ce que l'agent retient

- **Ce que c'est :** des stockages (fichiers ou Postgres) plus une
  recherche par pertinence, pour qu'un agent classe des souvenirs et
  retrouve le bon plus tard.
- **Ce que ça fait pour vous :** le fait durement gagné d'hier est la
  recherche d'une ligne d'aujourd'hui.
- **Essayez d'abord :** `bun test test/caliber-memory.test.ts`.

### S6 · Schéma : la forme des formes

- **Ce que c'est :** des définitions de types seulement. Aucun
  comportement, rien à lancer.
- **Ce que ça fait pour vous :** le reste du code s'accorde sur ce à
  quoi ressemble une chose. Listé pour que la visite n'omette rien.

### S7 · Talents : savoir quel don convient

- **Ce que c'est :** un détecteur qui apparie une tâche au bon talent
  et un registre qui tient tous les talents.
- **Ce que ça fait pour vous :** l'agent choisit le bon talent pour le
  travail au lieu d'un seul marteau pour chaque clou.
- **Essayez d'abord :** `bun test test/caliber-skill.test.ts`.

### S8 · Stockage : des outils avec leur propre mémoire

- **Ce que c'est :** des outils de fichiers et de tâches adossés à un
  vrai stockage, plus la migration des vieux souvenirs vers les
  nouvelles formes.
- **Ce que ça fait pour vous :** les résultats d'outils persistent et
  survivent aux mises à jour.
- **Essayez d'abord :** `bun test test/caliber-storage.test.ts`.

### S9 · Outils : le râtelier où tout pend

- **Ce que c'est :** l'exécuteur qui lance les outils, le registre qui
  les liste, et les intergiciels (permissions, listes blanches) qui
  les gardent.
- **Ce que ça fait pour vous :** un seul râtelier sûr : enregistrez un
  outil une fois, appelez-le de partout, gardé partout.
- **Essayez d'abord :** `bun test test/caliber-tool.test.ts
  test/caliber-middleware.test.ts`.

### S10 · Les pièces de boucle : réfléchir, agir, vérifier

- **Ce que c'est :** la boucle d'agent découpée en phases nommées :
  réfléchir, rassembler, exécuter, vérifier, plus l'état qu'elles
  partagent.
- **Ce que ça fait pour vous :** chaque phase prouvée séparément en
  Lean (noyau, état, étapes), donc toute la boucle tient sur des
  parties vérifiées.
- **Essayez d'abord :** `bun test test/caliber-loop.test.ts`.

## Ce que ce fichier ne couvre pas (exprès)

- **Les preuves elles-mêmes**: 556 théorèmes sur 38 racines,
  quittancés. Commencez à
  `Caliber-Provider-SDK/proofs/METHOD.md`, puis lisez les fichiers
  Lean que les lignes du registre citent. Ce Noob vous dit ce que
  chaque faculté *fait* ; les preuves vous disent qu'elle le *doit*.
- **L'argument de l'argent**: pourquoi le façonnage économise du vrai
  argent. C'est l'histoire du README principal (le cadre de la Banque
  Midas), et ce fichier refuse de la compresser en un paragraphe.
- **Le réglage de production**: les sept valeurs de configuration et
  leurs dérivations vivent dans `TUNING_DERIVATION` (`types.ts`) avec
  une dérivation par champ. Ne copiez rien aveuglément.

## Surprises (celles qu'on visite)

Cette traduction porte le jeu de figures partagé (13 + 7 SVG, chacun
régénérable depuis sa commande imprimée). Et quelque part dans ce
dépôt une banque compte des avenirs que vous n'avez jamais signés.
Les surprises cachées ne sont pas listées ici. Bonne chasse.

---
*Maître anglais · fidélité : nombres figés · code figé ·
avertissements exacts · devise et surprises libres · traduit une fois
par langue sous ces règles.*
