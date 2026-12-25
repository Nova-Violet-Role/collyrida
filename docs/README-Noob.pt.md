<!--
SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>

SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2
-->

# Caliber README-Noob (português)

*Translation of [README-Noob.md](README-Noob.md). The numbers on this page were re-measured 2026-12-25; where this page and the English guide disagree, the English guide is canonical.*

![Caliber cover](cover/svg/caliber-cover.svg)

*Lema: « Quem segura o leme não paga a tempestade. »*

**Para pessoas sem nenhum conhecimento de SDK ou adaptadores.** Se as
palavras «SDK», «adaptador», «cadência» ou «congestão» não lhe dizem
nada, comece aqui. Em resumo: **Caliber é um regulador do tráfego de
IA.** Quando os seus programas falam com uma IA, Caliber decide a que
velocidade, em que quantidade e em que ordem. Para nunca ser
recusado, nunca pagar repetições e nunca vigiar um contador.

> Regras de fidelidade (valem em cada tradução): os **números**
> medidos ficam idênticos; os **comandos e o código** ficam idênticos
> ao byte; os **avisos** conservam o seu sentido exato; lema e
> surpresas podem ser recriados livremente.

## A visita guiada: de zero a regulado em dez minutos

Só precisa de Bun (o lançador de JavaScript), mais nada. Cada passo
abaixo é um comando; cada um imprime uma linha que termina em `OK`
quando tem sucesso.

**Passo 0. Entrar no controlador de utilizador.**

```bash
cd collyrida/Caliber-User-SDK
```

**Passo 1. Provar que o motor funciona (nem chaves, nem rede).**

```bash
bun demo/live-collyrida.mjs
```

Isto lança a bateria de brinquedo: oito faculdades, cada uma
verificada contra uma resposta conhecida de antemão. Espere
`DUMMY-TOY-OK faculties=8`. Nada sai da sua máquina. O «fornecedor»
não é real.

**Passo 2. Lançar todas as suítes de testes (ainda offline).**

```bash
bun test
```

Espere `810 pass / 0 fail`. Depois o controlador fornecedor:

```bash
cd ../Caliber-Provider-SDK && bun test
```

Espere `128 pass / 0 fail`.

**Passo 3. Lançar a bateria de provas de trabalho (offline).**

```bash
for p in pow-governor pow-laws pow-fleet pow-retry pow-mcp probe-tin; do bun demo/$p.mjs; done
```

Seis lançamentos, seis linhas `OK`. Cada um exercita uma faculdade
real contra a versão publicada: o governador, as leis, a frota, as
repetições, MCP e as classes de tráfego. Os registos brutos de um
lançamento verde vivem em `collyrida/docs/pow/`, para comparar linha
a linha.

**Passo 4. Dar uma volta real (precisa da via `cpa-gui`).**

```bash
bun demo/live-collyrida.mjs
```

Com uma chave live, isto acrescenta duas voltas reais após os
brinquedos e imprime `DUMMY-LIVE-OK turns=2`: a fatura medida iguala
a fatura enviada pelo fornecedor, duas vezes.

**Passo 5. Visitar cada faculdade uma vez.** O resto deste ficheiro
é a visita: um triplo por faculdade: o que é, o que faz por si e a
primeira coisa a tentar. Leia de cima a baixo, ou salte para o que
partiu.

## O motor, faculdade por faculdade

### E1 · O Governador: o guardião da fatura

- **O que é:** a parte que conta os seus tokens e decide quanto cada
  pedido espera antes de partir.
- **O que faz por si:** uma fatura por volta, igual à conta do
  fornecedor. Nunca dupla, nunca mais em silêncio.
- **Tente primeiro:** `bun demo/pow-governor.mjs`. Veja como
  `charged=604` iguala uma fatura conhecida de 604, exatamente.

### E2 · YeahLaw: a janela que respira

- **O que é:** uma regra que abre uma «janela» (quanto pode enviar)
  quando o caminho está livre e a estreita quando se enche.
- **O que faz por si:** depressa se livre e devagar se denso,
  automaticamente, sem botão para aprender.
- **Tente primeiro:** `bun demo/pow-laws.mjs`: `clean=16
  afterLoss=…` mostra a janela que colapsa perante o problema e
  mantém os seus limites.

### E3 · CoDel: o vigia da fila

- **O que é:** um sensor que nota quando os pedidos começam a fazer
  fila e insere uma pequena espera *antes* de a fila se formar.
- **O que faz por si:** o fornecedor nunca chega ao ponto de recusa,
  porque abrandou um passo antes.
- **Tente primeiro:** o mesmo lançamento `pow-laws`: `clean=0ms
  busy=…ms` prova que o tráfego livre nada espera e o tráfego em
  fila espera com justiça.

### E4 · Welford: o medidor de dispersão

- **O que é:** uma medição contínua de quão *variáveis* são os tempos
  de ida e volta, não só de quão lentos em média.
- **O que faz por si:** distingue uma fila real em formação de uma
  única amostra ruidosa, para o CoDel reagir à verdade, não ao ruído.
- **Tente primeiro:** o mesmo lançamento `pow-laws`: `mean=50.5
  var=841.67` iguala a resposta exata de manual para os números de 1
  a 100.

### E5 · CAKE: o divisor justo

- **O que é:** a regra que divide a sua taxa permitida entre classes
  de tráfego: o primeiro plano recebe mais, o fundo metade, as sondas
  de medição o menos (100 / 50 / 12).
- **O que faz por si:** a sua conversa interativa nunca morre à fome
  porque um trabalho de fundo está esfomeado.
- **Tente primeiro:** o mesmo lançamento `pow-laws`:
  `shares=37037/18518/4444`, a divisão exata de 60 000 tokens em
  três.

### E6 · FlowQueue: as janelas de partida

- **O que é:** uma fila onde cada fluxo recebe a sua janela, para que
  os pedidos cadenciados partam espaçados em vez de em manada.
- **O que faz por si:** sem manadas troantes. Dez pedidos prontos
  partem um a um, pontuais.
- **Tente primeiro:** `bun demo/pow-governor.mjs`: `order 12, slot
  1020` mostra dois pedidos a partir por ordem, a 20 ms um do outro.

### E7 · O Envelope: o seu próprio orçamento

- **O que é:** o seu teto pessoal (quantos tokens por minuto, quanta
  rajada, quanto esperar), aninhado *dentro* do teto do fornecedor. O
  seu só pode ser menor, nunca maior.
- **O que faz por si:** declara «isto é tudo o que quero gastar» e o
  motor prende-o a isso. O total do fornecedor continua a limitar a
  soma, mas dentro a sua liberdade é completa.
- **Tente primeiro:** `bun demo/pow-governor.mjs`: `clamp
  10000/20000/500` mostra um pedido ganancioso devolvido à sua cerca.

### E8 · O Aglomerado: um teto sobre muitas máquinas

- **O que é:** um orçamento único partilhado por muitos processos ou
  servidores, para dez máquinas não gastarem cada uma a taxa completa
  (o erro «N × orçamento»).
- **O que faz por si:** explore uma frota sem multiplicar a sua fatura
  pelo número de caixas.
- **Tente primeiro:** `bun demo/pow-fleet.mjs`:
  `skew=37037/18518/4444` divide 60 000 por três membros, sem resto.

### E9 · A Reserva: o encaminhador de recurso

- **O que é:** uma lista de servidores onde os falhados são excluídos
  por uma pausa e depois readmitidos, salvo o último são, que nunca
  sai de serviço.
- **O que faz por si:** um servidor morto deixa de receber o seu
  tráfego em 3 falhas, e nunca fica sem destino.
- **Tente primeiro:** o mesmo lançamento `pow-fleet`: `2 holds, 3
  demotes, 4999 out, 5000 back` fixa o limiar e a pausa exatos.

### E10 · O Relatório: o painel honesto

- **O que é:** um instantâneo de cada servidor mais uma amostragem
  Prometheus (o formato padrão que as ferramentas de vigilância
  leem).
- **O que faz por si:** os operadores veem o que passou. E o que não
  tem dados é *omitido*, nunca mostrado como um zero mentiroso.
- **Tente primeiro:** o mesmo lançamento `pow-fleet`: `fresh=0
  rows` prova que uma reserva fresca nada informa em vez de cifras
  falsas.

### E11 · As Latas: três classes de tráfego

- **O que é:** cada pedido leva uma de três etiquetas: *interactive*
  (conversa de primeiro plano, livre de cadência por defeito), *bulk*
  (trabalho de fundo, sempre cadenciado), *probe* (minúsculas sondas
  de medição, muitas e finas).
- **O que faz por si:** uma palavra, a etiqueta, dispara toda a
  cadeia: peso, parte, taxa, espera, janela. Diga o que o tráfego *é*
  e o motor trata-o em consequência.
- **Tente primeiro:** `bun demo/probe-tin.mjs` (controlador
  fornecedor): `interactive=100/4 bulk=50/8 probe=12/16` nomeia cada
  classe.

### E12 · O Adaptador de repetição: a gentil segunda tentativa

- **O que é:** um invólucro que reenvia um pedido falhado exatamente
  nas falhas que valem uma repetição (429, 500, 503, 504, 529),
  esperando o dobro de cada vez e obedecendo sempre à indicação
  «repetir após» do servidor.
- **O que faz por si:** os soluços passageiros curam-se sozinhos; um
  `400` (seu erro) nunca se repete, para falhar depressa.
- **Tente primeiro:** `bun demo/pow-retry.mjs`: `3 calls, ok` mostra
  duas falhas que viram uma resposta.

### E13 · Repetição de ciclo: segundas oportunidades de voltas

- **O que é:** quando um agente IA conduz uma volta em vários passos
  e um passo falha de forma repetível, o ciclo repete a volta (até 3
  tentativas).
- **O que faz por si:** um 429 no meio de uma dura reflexão não deita
  a reflexão fora.
- **Tente primeiro:** o mesmo lançamento `pow-retry`: `recovered
  after 2 calls, wall=…ms` prova que uma indicação do servidor de 3
  segundos foi honrada, não ignorada.

### E14 · Repetição de costura: segundas oportunidades de envios

- **O que é:** a mesma ideia de repetição uma camada abaixo: um envio
  único que embate em 429/500/503/504/529 é recadenciado e reenviado
  (até 2 repetições), depois de perdoar primeiro o orçamento da
  tentativa falhada.
- **O que faz por si:** até os chamadores sem ciclo têm repetição de
  transporte. E as camadas são estritas (o ciclo repete voltas, a
  costura repete envios), por isso o pior caso são 3×3 envios
  cadenciados, nunca um martelo.
- **Tente primeiro:** o mesmo lançamento `pow-retry`: `429-then-200
  answers in 2 attempts` contra um falso servidor local.

### E15 · Os Erros: falhas com nome

- **O que é:** cada falha leva um nome tipado (`429`, `tempo
  esgotado`, `ligação recusada`…) em vez de uma cadeia misteriosa.
- **O que faz por si:** o seu código distingue «tente mais tarde» de
  «corrija o pedido» lendo o nome.
- **Tente primeiro:** `bun test test/caliber-errors.test.ts`
  (controlador de utilizador). 100 % do ficheiro de erros coberto.

### E16 · O Serviço: a porta da casa das máquinas

- **O que é:** o único objeto de que pende tudo o resto, construído
  sobre a biblioteca Effect (promessas de luxo com superpoderes).
- **O que faz por si:** uma porta a que bater: cadência, liquidação,
  perdão, estatísticas. Tudo E1–E15 responde através dela.
- **Tente primeiro:** cada sonda acima bate a esta porta; não há passo
  separado, essa é a graça.

## O adaptador: onde o motor toca a IA

### A1 · A costura: cada pedido, regulado

- **O que é:** um invólucro da função ordinária de pedido web:
  cadência primeiro, janela de fila, envio, medição da viagem,
  contagem de cada recusa.
- **O que faz por si:** ponha-o onde estava a função nua e cada pedido
  que o atravesse fica moldado. Nada mais muda.
- **Tente primeiro:** a primeira faculdade da bateria de brinquedo:
  `bun demo/live-collyrida.mjs` mostra o controlo de costura antes de
  toda a chamada live.

### A2 · O modelo governado: o vigia da fatura

- **O que é:** um invólucro de um objeto modelo IA que lê a própria
  conta de tokens do fornecedor após cada volta e liquida justo isso.
- **O que faz por si:** a promessa «uma fatura por volta» (E1) cumpre
  mesmo quando a estimativa do pedido falhou. O número do fornecedor
  ganha, sempre.
- **Tente primeiro:** a figura de faturação. Abra
  `Caliber-User-SDK/eval/svg/13-two-ledgers.svg`: cobrado == devido,
  volta após volta.

### A3 · As fábricas: um cliente governado numa linha

- **O que é:** `createCaliberProvider` e
  `createCaliberCompatibleProvider`: dê-lhes chave e endereço, receba
  um cliente com todo o motor ligado.
- **O que faz por si:** o caminho de dez segundos. Uma importação, uma
  chamada, governado.
- **Tente primeiro:** `bun demo/pow-retry.mjs` constrói um contra um
  falso local. Leia essas 20 linhas. É todo o tutorial.

### A4 · O adaptador Anthropic: um segundo dialeto

- **O que é:** a mesma costura, falando a forma de mensagens Anthropic
  em vez da forma OpenAI.
- **O que faz por si:** mude de fornecedor sem mudar de regulador.
- **Tente primeiro:** `bun demo/explore-5-fringe.mjs` (controlador de
  utilizador). O teste de fumo constrói-o e verifica a sua forma.
  (Ainda sem voltas live: as chamadas diretas Anthropic aguardam um
  aval explícito.)

### A5 · Os leitores de fluxo: leitores do fio

- **O que é:** tradutores que convertem os bytes difundidos do
  fornecedor (eventos enviados pelo servidor) em peças limpas de
  texto, peças de pensamento e motivos de fim para OpenAI,
  OpenAI-compatível e Anthropic.
- **O que faz por si:** a cadeia de pensamento chega inteira e por
  ordem (o percurso OpenAI nu perde-a inteira: 0 voltas em 2 nas
  nossas medições).
- **Tente primeiro:** `bun test test/caliber-wire.test.ts`. O formato
  do fio, fixado peça por peça.

### A6 · O ciclo governado: um agente com cadência própria

- **O que é:** um ciclo de agente IA (pensar → agir → observar,
  repetir) com o governador dentro: cada passo cadenciado, cada falha
  perdoada ou repetida.
- **O que faz por si:** longas corridas de agente que nem martelam o
  fornecedor nem morrem ao primeiro 429.
- **Tente primeiro:** `bun demo/explore-R2-loop-reducer.mjs`. Sete
  eventos reais de ciclo a dobrar-se em estado visível.

### A7 · O adaptador LLM governado: o contabilista do ciclo

- **O que é:** a peça dentro do ciclo que cadencia antes de cada
  passo, perdoa os passos falhados e prova o fluxo para medir.
- **O que faz por si:** os passos que nada compraram nada custam.
- **Tente primeiro:** `bun test
  test/caliber-governed-llm-adapter.test.ts`. Cadência, perdão,
  prova, cada um fixado.

### A8 · O redutor de conversa: conversa em estado limpo

- **O que é:** uma minúscula máquina de estados que dobra um fluxo de
  eventos de conversa (texto, pensamento, chamadas, fim) num só objeto
  de conversa ordenado.
- **O que faz por si:** quem mostra a conversa lê um objeto, não uma
  tempestade de eventos. (Provado correto em Lean, os 20 teoremas.)
- **Tente primeiro:** a sonda R2 acima termina com texto presente, uso
  exatamente 10 entrados / 20 saídos, estado inativo-e-terminado.

### A9 · MCP por stdio: ferramentas na sua máquina

- **O que é:** um cliente do Protocolo de Contexto de Modelo que fala
  com servidores de ferramentas pela entrada/saída padrão (a forma
  clássica de os programas se falarem).
- **O que faz por si:** o seu agente pode chamar ferramentas locais.
  E o cliente ignora as linhas lixo, mesmo 50 no meio de uma
  conversa.
- **Tente primeiro:** `bun demo/pow-mcp.mjs`: `call(20,22)=42`
  através de ruído deliberado.

### A10 · MCP por HTTP: ferramentas na rede

- **O que é:** o mesmo protocolo em pedidos web, com sessões: o
  servidor entrega um identificador de sessão, o cliente porta-o, as
  rotações adotam-se exatas.
- **O que faz por si:** ferramentas remotas. E se o servidor esquece
  a sua sessão, o cliente reconecta uma vez e repete uma vez, depois
  responde ou diz-lho honestamente. (Provado em Lean, 11 teoremas.)
- **Tente primeiro:** o mesmo lançamento `pow-mcp`: `404 once →
  recovered 39+3=42`.

### A11 · JSON-RPC: o envelope sob MCP

- **O que é:** o formato de mensagens em que MCP está escrito: cada
  mensagem tem identificador, método e parâmetros; as respostas casam
  por identificador.
- **O que faz por si:** nada direto. É o papel em que as cartas estão
  escritas. Cobre-se aqui para a visita ficar completa.
- **Tente primeiro:** `bun test test/caliber-mcp.test.ts`, a secção
  `JsonRpcClient`.

### A12 · A ponte MCP: ferramentas servidor como ferramentas

- **O que é:** a juntura dos dois mundos: descobre as ferramentas de
  um servidor MCP e apresenta cada uma como simples ferramenta de
  agente com nome, descrição e botão `executar`.
- **O que faz por si:** aponte a um servidor de ferramentas, receba
  ferramentas usáveis. Sem código cola.
- **Tente primeiro:** o mesmo lançamento `pow-mcp`: `discovered
  toy_add, executed 40+2=42` de ponta a ponta.

## Os subsistemas: as traseiras do motor

Estes dez fazem o trabalho silencioso. Cada um está testado, vários
estão provados em Lean, e nenhum precisa da sua atenção até precisar.

### S1 · Configuração de agente e permissões: quem pode o quê

- **O que é:** identidades de agente mais um sistema de permissões
  (coincidências exatas e curingas) que decide que agente pode chamar
  que ferramenta.
- **O que faz por si:** muitos agentes, um cabide de ferramentas,
  nenhum acidente.
- **Tente primeiro:** `bun test test/caliber-agent.test.ts`.

### S2 · Contexto: fazer caber o passado na janela

- **O que é:** construtores, compactadores, estimadores e podadores
  que medem o texto de conversa e o prensam para caber nos limites do
  modelo.
- **O que faz por si:** as sessões longas não explodem. O passado
  comprime-se por medida, não se pica por pânico.
- **Tente primeiro:** `bun test test/caliber-estimator.test.ts`.

### S3 · Ganchos: fios-armadilha em eventos

- **O que é:** pequenas funções que disparam quando passam coisas
  (uma ferramenta chamada, uma volta terminada) e podem permiti-las,
  modificá-las ou detê-las.
- **O que faz por si:** parapeitos que escreve uma vez e esquece.
- **Tente primeiro:** `bun test test/caliber-hook.test.ts`.

### S4 · Fluxo e tipos LLM: as formas das respostas

- **O que é:** o vocabulário partilhado de «como se vê uma resposta de
  IA» (peças de texto, peças de pensamento, contagens de uso).
- **O que faz por si:** cada adaptador fala a mesma língua de
  resposta, por isso mudar de fornecedor nunca reescreve o seu código.
- **Tente primeiro:** corre dentro de cada avaliação difundida. Nada
  separado a tentar, essa é a graça.

### S5 · Memória: o que o agente retém

- **O que é:** armazéns (ficheiros ou Postgres) mais pesquisa por
  relevância, para um agente arquivar memórias e achar a justa
  depois.
- **O que faz por si:** o dado duramente ganho ontem é a pesquisa de
  uma linha de hoje.
- **Tente primeiro:** `bun test test/caliber-memory.test.ts`.

### S6 · Esquema: a forma das formas

- **O que é:** só definições de tipos. Nenhum comportamento, nada a
  lançar.
- **O que faz por si:** o resto do código acorda em como se vê uma
  coisa. Listado para a visita nada omitir.

### S7 · Talentos: saber que dom convém

- **O que é:** um detetor que emparelha uma tarefa com o talento
  justo, e um registo que guarda todos os talentos.
- **O que faz por si:** o agente escolhe o talento justo para o
  trabalho em vez de um martelo para cada prego.
- **Tente primeiro:** `bun test test/caliber-skill.test.ts`.

### S8 · Armazenamento: ferramentas com memória própria

- **O que é:** ferramentas de ficheiros e tarefas sobre
  armazenamento real, mais migração de memórias velhas para as formas
  novas.
- **O que faz por si:** os resultados de ferramentas persistem e
  sobrevivem a atualizações.
- **Tente primeiro:** `bun test test/caliber-storage.test.ts`.

### S9 · Ferramentas: o cabide onde tudo pende

- **O que é:** o executor que lança ferramentas, o registo que as
  lista, e os middleware (permissões, listas brancas) que as guardam.
- **O que faz por si:** um só cabide seguro: registe uma ferramenta
  uma vez, chame-a de onde for, guardada em todo o lado.
- **Tente primeiro:** `bun test test/caliber-tool.test.ts
  test/caliber-middleware.test.ts`.

### S10 · As peças do ciclo: pensar, agir, verificar

- **O que é:** o ciclo de agente partido em fases nomeadas: pensar,
  reunir, executar, verificar, mais o estado que partilham.
- **O que faz por si:** cada fase provada em separado em Lean
  (núcleo, estado, passos), por isso todo o ciclo se sustenta em
  partes verificadas.
- **Tente primeiro:** `bun test test/caliber-loop.test.ts`.

## O que este ficheiro não cobre (de propósito)

- **As provas mesmas**: 556 teoremas sobre 38 raízes, com recibo.
  Comece em `Caliber-Provider-SDK/proofs/METHOD.md`, depois leia os
  ficheiros Lean que as linhas do registo citam. Este Noob diz-lhe o
  que cada faculdade *faz*; as provas dizem-lhe que o *deve*.
- **O argumento do dinheiro**: porque a moldagem poupa dinheiro a
  sério. Essa é a história do README principal (o quadro do Banco
  Midas), e este ficheiro recusa-se a comprimi-la num parágrafo.
- **O ajuste de produção**: os sete valores de configuração e as
  suas derivações vivem em `TUNING_DERIVATION` (`types.ts`) com uma
  derivação por campo. Não copie nada às cegas.

## Surpresas (as visitadas)

Esta tradução porta o jogo partilhado de figuras (13 + 7 SVG, cada um
regenerável a partir do seu comando impresso). E algures neste depósito
um banco conta futuros que nunca assinou. As surpresas ocultas não se
listam aqui. Boa caçada.

---
*Mestre inglês · fidelidade: números congelados · código congelado ·
avisos exatos · lema e surpresas livres · traduzido uma vez por fala
sob estas regras.*
