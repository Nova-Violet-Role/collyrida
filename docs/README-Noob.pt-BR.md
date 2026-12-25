<!--
SPDX-FileCopyrightText: 2026, Saimono <saimonflor@gmail.com>

SPDX-License-Identifier: AGPL-3.0-only AND GPL-3.0-only AND EUPL-1.2
-->

# Caliber README-Noob (português brasileiro)

*Translation of [README-Noob.md](README-Noob.md). The numbers on this page were re-measured 2026-12-25; where this page and the English guide disagree, the English guide is canonical.*

![Caliber cover](cover/svg/caliber-cover.svg)

*Lema: « Quem está no leme não paga a tempestade. »*

**Para pessoas sem nenhum conhecimento de SDK ou adaptadores.** Se as
palavras «SDK», «adaptador», «cadência» ou «congestão» não dizem nada
para você, comece aqui. Resumindo: **Caliber é um regulador do
tráfego de IA.** Quando os seus programas falam com uma IA, o Caliber
decide em que velocidade, em que quantidade e em que ordem. Para você
nunca ser recusado, nunca pagar por repetições e nunca ficar olhando
um contador.

> Regras de fidelidade (valem em cada tradução): os **números**
> medidos ficam idênticos; os **comandos e o código** ficam idênticos
> byte a byte; os **avisos** conservam o sentido exato; lema e
> surpresas podem ser recriados livremente.

## A visita guiada: do zero ao regulado em dez minutos

Você só precisa do Bun (o lançador de JavaScript), mais nada. Cada
passo abaixo é um comando; cada um imprime uma linha que termina em
`OK` quando dá certo.

**Passo 0. Entrar no controlador de usuário.**

```bash
cd collyrida/Caliber-User-SDK
```

**Passo 1. Provar que o motor funciona (sem chaves, sem rede).**

```bash
bun demo/live-collyrida.mjs
```

Isso lança a bateria de brinquedo: oito faculdades, cada uma
conferida contra uma resposta conhecida de antemão. Espere
`DUMMY-TOY-OK faculties=8`. Nada sai da sua máquina. O «fornecedor»
é de mentira.

**Passo 2. Rodar todas as suítes de testes (ainda offline).**

```bash
bun test
```

Espere `810 pass / 0 fail`. Depois o controlador fornecedor:

```bash
cd ../Caliber-Provider-SDK && bun test
```

Espere `128 pass / 0 fail`.

**Passo 3. Rodar a bateria de provas de trabalho (offline).**

```bash
for p in pow-governor pow-laws pow-fleet pow-retry pow-mcp probe-tin; do bun demo/$p.mjs; done
```

Seis rodadas, seis linhas `OK`. Cada uma exercita uma faculdade de
verdade contra a versão publicada: o governador, as leis, a frota, as
repetições, MCP e as classes de tráfego. Os registros brutos de uma
rodada verde moram em `collyrida/docs/pow/`, para comparar linha por
linha.

**Passo 4. Dar uma volta de verdade (precisa da via `cpa-gui`).**

```bash
bun demo/live-collyrida.mjs
```

Com uma chave live, isso cola duas voltas reais depois dos
brinquedos e imprime `DUMMY-LIVE-OK turns=2`: a fatura medida é igual
à fatura enviada pelo fornecedor, duas vezes.

**Passo 5. Visitar cada faculdade uma vez.** O resto deste arquivo é
a visita: uma trinca por faculdade: o que é, o que faz por você e a
primeira coisa para tentar. Leia de cima a baixo, ou pule para o que
quebrou.

## O motor, faculdade por faculdade

### E1 · O Governador: o guardião da fatura

- **O que é:** a parte que conta os seus tokens e decide quanto cada
  pedido espera antes de sair.
- **O que faz por você:** uma fatura por volta, igual à conta do
  fornecedor. Nunca dobrada, nunca maior em silêncio.
- **Tente primeiro:** `bun demo/pow-governor.mjs`. Olha como
  `charged=604` é igual a uma fatura conhecida de 604, exatamente.

### E2 · YeahLaw: a janela que respira

- **O que é:** uma regra que abre uma «janela» (quanto você pode
  enviar) quando o caminho está livre e aperta quando enche.
- **O que faz por você:** rápido se livre e devagar se denso,
  automaticamente, sem botão para aprender.
- **Tente primeiro:** `bun demo/pow-laws.mjs`: `clean=16
  afterLoss=…` mostra a janela que desaba diante do problema e segura
  os seus limites.

### E3 · CoDel: o vigia da fila

- **O que é:** um sensor que percebe quando os pedidos começam a
  fazer fila e mete uma esperinha *antes* de a fila se formar.
- **O que faz por você:** o fornecedor nunca chega ao ponto de
  recusa, porque você desacelerou um passo antes.
- **Tente primeiro:** a mesma rodada `pow-laws`: `clean=0ms
  busy=…ms` prova que o tráfego livre não espera nada e o tráfego em
  fila espera com justiça.

### E4 · Welford: o medidor de dispersão

- **O que é:** uma medição contínua de quão *variáveis* são os tempos
  de ida e volta, não só de quão lentos em média.
- **O que faz por você:** separa uma fila de verdade se formando de
  uma amostra barulhenta sozinha, para o CoDel reagir à verdade, não
  ao ruído.
- **Tente primeiro:** a mesma rodada `pow-laws`: `mean=50.5
  var=841.67` é igual à resposta exata de livro para os números de 1
  a 100.

### E5 · CAKE: o divisor justo

- **O que é:** a regra que reparte a sua taxa permitida entre classes
  de tráfego: o primeiro plano recebe mais, o fundo metade, as sondas
  de medição menos (100 / 50 / 12).
- **O que faz por você:** a sua conversa interativa nunca passa fome
  porque um trabalho de fundo está faminto.
- **Tente primeiro:** a mesma rodada `pow-laws`:
  `shares=37037/18518/4444`, a divisão exata de 60 000 tokens em
  três.

### E6 · FlowQueue: as janelas de partida

- **O que é:** uma fila onde cada fluxo ganha a sua janela, para os
  pedidos cadenciados saírem espaçados em vez de em manada.
- **O que faz por você:** sem boiada troante. Dez pedidos prontos
  saem um a um, pontuais.
- **Tente primeiro:** `bun demo/pow-governor.mjs`: `order 12, slot
  1020` mostra dois pedidos saindo em ordem, a 20 ms um do outro.

### E7 · O Envelope: o seu próprio orçamento

- **O que é:** o seu teto pessoal (quantos tokens por minuto, quanta
  rajada, quanto esperar), aninhado *dentro* do teto do fornecedor. O
  seu só pode ser menor, nunca maior.
- **O que faz por você:** você declara «isto é tudo o que quero
  gastar» e o motor cobra isso de você. O total do fornecedor
  continua limitando a soma, mas dentro dele a sua liberdade é
  completa.
- **Tente primeiro:** `bun demo/pow-governor.mjs`: `clamp
  10000/20000/500` mostra um pedido guloso devolvido para a sua
  cerca.

### E8 · O Aglomerado: um teto sobre muitas máquinas

- **O que é:** um orçamento único dividido por muitos processos ou
  servidores, para dez máquinas não gastarem cada uma a taxa cheia
  (o erro «N × orçamento»).
- **O que faz por você:** toque uma frota sem multiplicar a sua fatura
  pelo número de caixas.
- **Tente primeiro:** `bun demo/pow-fleet.mjs`:
  `skew=37037/18518/4444` divide 60 000 por três membros, sem resto.

### E9 · A Reserva: o encaminhador reserva

- **O que é:** uma lista de servidores onde os falhados são afastados
  por uma pausa e depois readmitidos, menos o último saudável, que
  nunca sai de serviço.
- **O que faz por você:** um servidor morto deixa de receber o seu
  tráfego em 3 falhas, e você nunca fica sem destino.
- **Tente primeiro:** a mesma rodada `pow-fleet`: `2 holds, 3
  demotes, 4999 out, 5000 back` crava o limite e a pausa exatos.

### E10 · O Relatório: o painel honesto

- **O que é:** um retrato de cada servidor mais uma amostragem
  Prometheus (o formato padrão que as ferramentas de vigilância
  leem).
- **O que faz por você:** os operadores veem o que rolou. E o que não
  tem dados é *omitido*, nunca mostrado como um zero mentiroso.
- **Tente primeiro:** a mesma rodada `pow-fleet`: `fresh=0 rows`
  prova que uma reserva fresca não informa nada em vez de cifras
  falsas.

### E11 · As Latas: três classes de tráfego

- **O que é:** cada pedido leva uma de três etiquetas: *interactive*
  (conversa de primeiro plano, livre de cadência por padrão), *bulk*
  (trabalho de fundo, sempre cadenciado), *probe* (sondinhas de
  medição, muitas e finas).
- **O que faz por você:** uma palavra, a etiqueta, dispara a cadeia
  toda: peso, parte, taxa, espera, janela. Diga o que o tráfego *é* e
  o motor trata em consequência.
- **Tente primeiro:** `bun demo/probe-tin.mjs` (controlador
  fornecedor): `interactive=100/4 bulk=50/8 probe=12/16` nomeia cada
  classe.

### E12 · O Adaptador de repetição: a gentil segunda tentativa

- **O que é:** um invólucro que reenvia um pedido falhado exatamente
  nas falhas que valem repetição (429, 500, 503, 504, 529), esperando
  o dobro a cada vez e obedecendo sempre à indicação «repetir após»
  do servidor.
- **O que faz por você:** os soluços passageiros se curam sozinhos; um
  `400` (seu erro) nunca se repete, para falhar depressa.
- **Tente primeiro:** `bun demo/pow-retry.mjs`: `3 calls, ok` mostra
  duas falhas virando uma resposta.

### E13 · Repetição de ciclo: segundas chances de voltas inteiras

- **O que é:** quando um agente IA conduz uma volta em vários passos
  e um passo falha de jeito repetível, o ciclo repete a volta (até 3
  tentativas).
- **O que faz por você:** um 429 no meio de uma reflexão pesada não
  joga a reflexão fora.
- **Tente primeiro:** a mesma rodada `pow-retry`: `recovered after 2
  calls, wall=…ms` prova que uma indicação do servidor de 3 segundos
  foi honrada, não ignorada.

### E14 · Repetição de costura: segundas chances de envios avulsos

- **O que é:** a mesma ideia de repetição uma camada abaixo: um envio
  avulso que bate em 429/500/503/504/529 é recadenciado e reenviado
  (até 2 repetições), depois de perdoar primeiro o orçamento da
  tentativa falhada.
- **O que faz por você:** até quem chama sem ciclo tem repetição de
  transporte. E as camadas são estritas (o ciclo repete voltas, a
  costura repete envios), então o pior caso são 3×3 envios
  cadenciados, nunca um martelo.
- **Tente primeiro:** a mesma rodada `pow-retry`: `429-then-200
  answers in 2 attempts` contra um falso servidor local.

### E15 · Os Erros: falhas com nome

- **O que é:** cada falha leva um nome tipado (`429`, `tempo
  esgotado`, `conexão recusada`…) em vez de uma sequência misteriosa.
- **O que faz por você:** o seu código separa «tente mais tarde» de
  «conserte o pedido» lendo o nome.
- **Tente primeiro:** `bun test test/caliber-errors.test.ts`
  (controlador de usuário). 100% do arquivo de erros coberto.

### E16 · O Serviço: a porta da casa de máquinas

- **O que é:** o objeto único de que pende todo o resto, construído
  sobre a biblioteca Effect (promessas de luxo com superpoderes).
- **O que faz por você:** uma porta para bater: cadência, liquidação,
  perdão, estatísticas. Tudo de E1 a E15 responde por ela.
- **Tente primeiro:** cada sonda acima bate nesta porta; não tem passo
  separado, essa é a graça.

## O adaptador: onde o motor encosta na IA

### A1 · A costura: cada pedido, regulado

- **O que é:** um invólucro da função comum de pedido web: cadência
  primeiro, janela de fila, envio, medição da viagem, contagem de
  cada recusa.
- **O que faz por você:** ponha onde estava a função pelada e cada
  pedido que passar por ela sai moldado. Nada mais muda.
- **Tente primeiro:** a primeira faculdade da bateria de brinquedo:
  `bun demo/live-collyrida.mjs` mostra o controle de costura antes de
  toda chamada live.

### A2 · O modelo governado: o vigia da fatura

- **O que é:** um invólucro de um objeto modelo IA que lê a própria
  conta de tokens do fornecedor depois de cada volta e liquida justo
  isso.
- **O que faz por você:** a promessa «uma fatura por volta» (E1) vale
  mesmo quando a estimativa do pedido errou. O número do fornecedor
  ganha, sempre.
- **Tente primeiro:** a figura de faturamento. Abra
  `Caliber-User-SDK/eval/svg/13-two-ledgers.svg`: cobrado == devido,
  volta após volta.

### A3 · As fábricas: um cliente governado numa linha

- **O que é:** `createCaliberProvider` e
  `createCaliberCompatibleProvider`: dê chave e endereço, receba um
  cliente com o motor inteiro plugado.
- **O que faz por você:** o caminho de dez segundos. Uma importação,
  uma chamada, governado.
- **Tente primeiro:** `bun demo/pow-retry.mjs` monta um contra um
  falso local. Leia essas 20 linhas. É o tutorial inteiro.

### A4 · O adaptador Anthropic: um segundo dialeto

- **O que é:** a mesma costura, falando a forma de mensagens Anthropic
  em vez da forma OpenAI.
- **O que faz por você:** troque de fornecedor sem trocar de
  regulador.
- **Tente primeiro:** `bun demo/explore-5-fringe.mjs` (controlador de
  usuário). O teste de fumaça monta o adaptador e confere a forma.
  (Ainda sem voltas live: as chamadas diretas Anthropic esperam um
  aval explícito.)

### A5 · Os leitores de fluxo: leitores do fio

- **O que é:** tradutores que convertem os bytes transmitidos do
  fornecedor (eventos enviados pelo servidor) em pedaços limpos de
  texto, pedaços de pensamento e motivos de fim para OpenAI,
  OpenAI-compatível e Anthropic.
- **O que faz por você:** a cadeia de pensamento chega inteira e em
  ordem (o percurso OpenAI pelado perde ela inteira: 0 voltas em 2
  nas nossas medições).
- **Tente primeiro:** `bun test test/caliber-wire.test.ts`. O formato
  do fio, cravado pedaço por pedaço.

### A6 · O ciclo governado: um agente com cadência própria

- **O que é:** um ciclo de agente IA (pensar → agir → observar,
  repetir) com o governador dentro: cada passo cadenciado, cada falha
  perdoada ou repetida.
- **O que faz por você:** longas rodadas de agente que nem martelam o
  fornecedor nem morrem no primeiro 429.
- **Tente primeiro:** `bun demo/explore-R2-loop-reducer.mjs`. Sete
  eventos reais de ciclo se dobrando em estado visível.

### A7 · O adaptador LLM governado: o contador do ciclo

- **O que é:** a peça dentro do ciclo que cadencia antes de cada
  passo, perdoa os passos falhados e prova o fluxo para medir.
- **O que faz por você:** os passos que nada compraram nada custam.
- **Tente primeiro:** `bun test
  test/caliber-governed-llm-adapter.test.ts`. Cadência, perdão,
  prova, cada um cravado.

### A8 · O redutor de conversa: conversa em estado limpo

- **O que é:** uma maquininha de estados que dobra um fluxo de eventos
  de conversa (texto, pensamento, chamadas, fim) num objeto só de
  conversa arrumado.
- **O que faz por você:** quem mostra a conversa lê um objeto, não uma
  tempestade de eventos. (Provado correto em Lean, os 20 teoremas.)
- **Tente primeiro:** a sonda R2 acima termina com texto presente, uso
  exatamente 10 entrados / 20 saídos, estado parado-e-pronto.

### A9 · MCP por stdio: ferramentas na sua máquina

- **O que é:** um cliente do Protocolo de Contexto de Modelo que fala
  com servidores de ferramentas pela entrada/saída padrão (o jeito
  clássico de os programas conversarem).
- **O que faz por você:** o seu agente pode chamar ferramentas locais. E o cliente ignora as linhas lixo, mesmo 50 no meio de uma
  conversa.
- **Tente primeiro:** `bun demo/pow-mcp.mjs`: `call(20,22)=42`
  através de ruído de propósito.

### A10 · MCP por HTTP: ferramentas na rede

- **O que é:** o mesmo protocolo em pedidos web, com sessões: o
  servidor entrega um identificador de sessão, o cliente carrega o
  identificador, as rotações são adotadas exatas.
- **O que faz por você:** ferramentas remotas. E se o servidor
  esquece a sua sessão, o cliente reconecta uma vez e repete uma vez,
  depois responde ou fala honestamente. (Provado em Lean, 11
  teoremas.)
- **Tente primeiro:** a mesma rodada `pow-mcp`: `404 once →
  recovered 39+3=42`.

### A11 · JSON-RPC: o envelope sob o MCP

- **O que é:** o formato de mensagens em que o MCP é escrito: cada
  mensagem tem identificador, método e parâmetros; as respostas casam
  por identificador.
- **O que faz por você:** nada direto. É o papel em que as cartas
  estão escritas. Está coberto aqui para a visita ficar completa.
- **Tente primeiro:** `bun test test/caliber-mcp.test.ts`, a seção
  `JsonRpcClient`.

### A12 · A ponte MCP: ferramentas servidor como ferramentas

- **O que é:** a juntura dos dois mundos: descobre as ferramentas de
  um servidor MCP e apresenta cada uma como ferramenta simples de
  agente com nome, descrição e botão `executar`.
- **O que faz por você:** aponte para um servidor de ferramentas,
  receba ferramentas usáveis. Sem código cola.
- **Tente primeiro:** a mesma rodada `pow-mcp`: `discovered toy_add,
  executed 40+2=42` de ponta a ponta.

## Os subsistemas: os fundos do motor

Esses dez fazem o trabalho silencioso. Cada um é testado, vários são
provados em Lean, e nenhum precisa da sua atenção até precisar.

### S1 · Config de agente e permissões: quem pode o quê

- **O que é:** identidades de agente mais um sistema de permissões
  (coincidências exatas e curingas) que decide que agente pode chamar
  que ferramenta.
- **O que faz por você:** muitos agentes, um cabide de ferramentas,
  nenhum acidente.
- **Tente primeiro:** `bun test test/caliber-agent.test.ts`.

### S2 · Contexto: fazer o passado caber na janela

- **O que é:** construtores, compactadores, estimadores e podadores
  que medem o texto de conversa e apertam para caber nos limites do
  modelo.
- **O que faz por você:** as sessões longas não explodem. O passado
  se comprime por medida, não se pica por pânico.
- **Tente primeiro:** `bun test test/caliber-estimator.test.ts`.

### S3 · Ganchos: fios-armadilha em eventos

- **O que é:** funçõezinhas que disparam quando rolam coisas (uma
  ferramenta chamada, uma volta terminada) e podem permitir,
  modificar ou deter.
- **O que faz por você:** parapeitos que você escreve uma vez e esquece.
- **Tente primeiro:** `bun test test/caliber-hook.test.ts`.

### S4 · Fluxo e tipos LLM: as formas das respostas

- **O que é:** o vocabulário compartilhado de «como é uma resposta de
  IA» (pedaços de texto, pedaços de pensamento, contagens de uso).
- **O que faz por você:** cada adaptador fala a mesma língua de
  resposta, então trocar de fornecedor nunca reescreve o seu código.
- **Tente primeiro:** roda dentro de cada avaliação transmitida.
  Nada separado para tentar, essa é a graça.

### S5 · Memória: o que o agente guarda

- **O que é:** armazéns (arquivos ou Postgres) mais busca por
  relevância, para um agente arquivar memórias e achar a certa
  depois.
- **O que faz por você:** o dado duramente ganho ontem é a busca de
  uma linha de hoje.
- **Tente primeiro:** `bun test test/caliber-memory.test.ts`.

### S6 · Esquema: a forma das formas

- **O que é:** só definições de tipos. Nenhum comportamento, nada para
  rodar.
- **O que faz por você:** o resto do código combina como é uma coisa.
  Listado para a visita nada omitir.

### S7 · Talentos: saber que dom convém

- **O que é:** um detector que emparelha uma tarefa com o talento
  certo, e um registro que guarda todos os talentos.
- **O que faz por você:** o agente escolhe o talento certo para o
  trabalho em vez de um martelo para cada prego.
- **Tente primeiro:** `bun test test/caliber-skill.test.ts`.

### S8 · Armazenamento: ferramentas com memória própria

- **O que é:** ferramentas de arquivos e tarefas sobre
  armazenamento de verdade, mais migração de memórias velhas para as
  formas novas.
- **O que faz por você:** os resultados de ferramentas persistem e
  sobrevivem a atualizações.
- **Tente primeiro:** `bun test test/caliber-storage.test.ts`.

### S9 · Ferramentas: o cabide onde tudo pende

- **O que é:** o executor que lança ferramentas, o registro que as
  lista, e os middleware (permissões, listas brancas) que guardam.
- **O que faz por você:** um cabide só e seguro: registre uma
  ferramenta uma vez, chame de onde for, guardada em todo lugar.
- **Tente primeiro:** `bun test test/caliber-tool.test.ts
  test/caliber-middleware.test.ts`.

### S10 · As peças do ciclo: pensar, agir, conferir

- **O que é:** o ciclo de agente partido em fases nomeadas: pensar,
  juntar, executar, conferir, mais o estado que dividem.
- **O que faz por você:** cada fase provada em separado em Lean
  (núcleo, estado, passos), então o ciclo todo se sustenta em partes
  verificadas.
- **Tente primeiro:** `bun test test/caliber-loop.test.ts`.

## O que este arquivo não cobre (de propósito)

- **As provas em si**: 556 teoremas sobre 38 raízes, com recibo.
  Comece em `Caliber-Provider-SDK/proofs/METHOD.md`, depois leia os
  arquivos Lean que as linhas do registro citam. Este Noob diz o que
  cada faculdade *faz*; as provas dizem que ela *tem que fazer*.
- **O argumento do dinheiro**: por que a moldagem economiza dinheiro
  de verdade. Essa é a história do README principal (o quadro do
  Banco Midas), e este arquivo se recusa a espremer a história num
  parágrafo.
- **O ajuste de produção**: os sete valores de configuração e as
  suas derivações moram em `TUNING_DERIVATION` (`types.ts`) com uma
  derivação por campo. Não copie nada no escuro.

## Surpresas (as visitadas)

Esta tradução carrega o jogo compartilhado de figuras (13 + 7 SVG,
cada um regenerável a partir do seu comando impresso). E em algum
lugar deste depósito um banco conta futuros que você nunca assinou.
As surpresas escondidas não estão listadas aqui. Boa caçada.

---
*Mestre inglês · fidelidade: números congelados · código congelado ·
avisos exatos · lema e surpresas livres · traduzido uma vez por fala
sob estas regras.*
