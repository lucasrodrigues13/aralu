# 077. Menu lateral mais estreito e recolhível

**Status: aprovada para implementação (29/11/2026).** Fonte: card #91 do Trello. Decisão do dono: não remover itens do menu nem transformar menus em abas; itens e agrupamento continuam, só mudam a largura e o recolher. O card #81 (repaginar o frontend) voltou para o backlog e não entra aqui.

> **Contrato fechado pelo staff em 29/11/2026**, depois da seção Design. Vale o contrato desta spec com os ajustes abaixo. Propostas da seção Design marcadas "precisa de ok do humano" não entram.
>
> - Sem mudança de API. Ajustes: nenhum.


## 1. Identificador e nome

SPEC-077. Menu lateral do app com largura fixa menor, modo recolhido (só ícones) e tabela de tarefas que não quebra palavras em telas de 1024 a 1280 px.

## 2. Objetivo

Em notebooks de 1024 a 1100 px o menu ocupa até 380 px e a lista de tarefas do evento quebra as palavras no meio ("Pag / ar / sald / o"). O menu fica com largura fixa cerca de 1/4 menor, pode ser recolhido e recolhe sozinho abaixo de 1280 px. A tabela de tarefas mantém o título legível e esconde colunas secundárias quando falta espaço.

## 3. Fora do escopo

- Remover, renomear, reordenar ou reagrupar itens do menu.
- Trocar menu por abas.
- Celular e tablet (até 959 px): o menu continua sobreposto, com a barra inferior.
- Outras tabelas do app. A regra de §5.3 pode ser reaproveitada depois.
- Card #81.

## 4. Atores e permissões

Todos os usuários logados (Admin, Organizer, Assistant). Os itens continuam filtrados como hoje em `CascaComponent.grupos` (papel, `soDona` e módulo do grupo). Nada muda em permissão.

## 5. Comportamento

### 5.1. Largura (computador, 960 px ou mais)

Hoje (`src/frontend/src/styles/tailwindadmin/layouts/_sidebar.scss`): `width: max-content`, mínimo `$sidenav-desktop` (270 px), máximo `min(380px, 90vw)`. A largura segue o maior conteúdo. Como os itens têm `white-space: nowrap` e o rodapé mostra o e-mail ou "Assistente de <empresa>" inteiros na conta do `max-content`, um e-mail ou nome de assessoria longo empurra o menu até 380 px. O `truncate` do rodapé não reduz essa conta.

Passa a ser:

- **Largura fixa de 288 px** (380 × 3/4 ≈ 285, arredondado para múltiplo de 8). Sem `max-content`.
- O maior rótulo, "Serviços e Fornecedores", precisa caber numa linha. Para isso o recuo lateral da lista cai de 24 para 16 px. O ui-ux-design confirma a medida na tela real.
- Rodapé: e-mail e nome da assessoria cortam com reticências e mostram o texto inteiro no `title`, como já está no código.
- Rótulo que não couber corta com reticências, com o texto inteiro no `title`. Não quebra linha.

### 5.2. Recolher

- Botão no topo do menu, ao lado do logo: **Recolher menu** / **Expandir menu** (ícone com `aria-label`, `matTooltip` e `aria-expanded`).
- **Recolhido:** trilho de 80 px (`$sidenav-mini`, já existe em `_variables.scss`) só com os ícones.
  - Cada item mantém o nome acessível (texto visível só para leitor de tela) e mostra o nome em tooltip à direita.
  - O item da tela atual continua destacado (`.activeMenu`).
  - Os títulos dos grupos viram um divisor fino. Todos os itens aparecem, mesmo de grupo fechado; o estado dos grupos (`aralu.menu.gruposFechados`) continua guardado e volta ao expandir.
  - Sem logo no trilho: o manual da marca proíbe a estrela sozinha (regras-de-design, "Nunca: usar a estrela sozinha"). O logo volta ao expandir.
  - Rodapé: só as iniciais ou a foto, com o nome no tooltip. Sair continua no menu da conta da barra de topo.
- O conteúdo da página ocupa o espaço liberado (`mat-sidenav-container` já usa `autosize`).

### 5.3. Recolher sozinho e preferência

| Largura da janela | Sem preferência salva | Com preferência salva |
|---|---|---|
| 1280 px ou mais | Expandido | A preferência |
| 960 a 1279 px | Recolhido | A preferência |
| Até 959 px | Sobreposto, como hoje | Ignorada |

- Clicar em Recolher ou Expandir grava a escolha em `localStorage`, chave `aralu.menu.recolhido` (`"sim"` ou `"nao"`). Não guarda dado pessoal. Vale só naquele navegador, sem backend, no mesmo padrão de `aralu.menu.gruposFechados`.
- Sem `localStorage` disponível, a escolha vale até recarregar a página.
- Mudar a largura da janela sem preferência salva troca o modo na hora (`BreakpointObserver`, como o `(max-width: 959px)` de hoje).

### 5.4. Celular e tablet (até 959 px)

Sem mudança de comportamento: o menu abre sobreposto pelo botão **Abrir menu** ou por **Mais** na barra inferior, sempre expandido, com os rótulos, e fecha ao escolher um item. O botão Recolher não aparece. A largura do painel aberto passa a ser a mesma de §5.1 (288 px, limitada a 90% da tela).

### 5.5. Tabela de tarefas

A causa da quebra no meio da palavra está em `src/frontend/src/styles/_aralu.scss`: `.pageWrapper :is(th, td) { overflow-wrap: anywhere; }`. Com `anywhere`, a largura mínima da célula vira um caractere, e a tabela espreme a coluna Tarefa.

Em `src/frontend/src/app/pages/tarefas/evento-tarefas.component.ts` (home do evento) e `src/frontend/src/app/pages/tarefas/tarefas.page.ts` (Tarefas):

- Coluna **Tarefa**: largura mínima de 14rem e quebra só entre palavras (`overflow-wrap: break-word`). Palavra muito longa sem espaço ainda quebra para não estourar a tabela.
- A decisão de esconder coluna segue a largura do cartão da tabela, não a da janela (container query). Assim responde ao menu expandido ou recolhido.
- Ordem para esconder (proposta; o ui-ux-design fecha os pontos de corte):
  - Tarefas do evento: primeiro **Serviço**, depois **Responsáveis**. Prazo, situação (o ponto colorido) e Ações ficam.
  - Tarefas: primeiro **Responsáveis**. Evento, Prazo, Situação e Ações ficam.
- O que some da linha continua na leitura da tarefa: clicar na linha abre `TarefaLeituraDialog`, que já mostra Serviço e Responsáveis.
- Continua sem rolagem horizontal (regra de "Listas sem rolagem horizontal" em `_aralu.scss`).

## 6. Dados e migrations

Sem migration. Só `localStorage` no navegador (§5.3).

## 7. Contrato de API

Sem mudança de API.

## 8. Telas

| Peça | Arquivo | Muda |
|---|---|---|
| Casca autenticada | `src/frontend/src/app/layout/casca.component.ts` | Botão Recolher/Expandir, modo trilho, preferência, novo ponto de corte de 1280 px. |
| Estilo do menu | `src/frontend/src/styles/tailwindadmin/layouts/_sidebar.scss` | Largura fixa, recuo da lista, estilo do trilho. |
| Estilos da marca | `src/frontend/src/styles/_aralu.scss` | Cabeçalho de grupo (`.nav-caption`) no trilho; exceção ao `overflow-wrap: anywhere` na coluna Tarefa. |
| Tarefas do evento | `src/frontend/src/app/pages/tarefas/evento-tarefas.component.ts` | Largura mínima e colunas que somem. |
| Tarefas | `src/frontend/src/app/pages/tarefas/tarefas.page.ts` | Idem. |
| Documento | `docs/design-system.md` (seção 4) | Hoje diz `sidebarNav` de 270px; atualizar para a largura nova e o trilho. |

## Design (ui-ux-design)

28/11/2026. Fontes: `docs/design-system.md` (v5, §4 casca), `docs/marca/regras-de-design.md` (§3 logo, §6 movimento, §8 medidas) e o código de `casca.component.ts`, `_sidebar.scss`, `_variables.scss`, `evento-tarefas.component.ts` e `tarefas.page.ts`. Decisão do dono: nenhum item sai, nada vira aba. O trilho de 80px (`$sidenav-mini`) já existe nas variáveis do template.

### D1. Menu expandido: medidas

| Medida | Hoje | Passa a ser |
|---|---|---|
| Largura | `max-content`, de 270 a 380px | **288px fixos** (múltiplo de 8), limitada a 90% da tela no celular |
| Recuo lateral da lista (`.sidebar-list .mdc-list`) | 24px | **16px** |
| Recuo do logo (`.branding`) | 20px | **16px**, alinhado com a lista |
| Item | 45px de altura, recuo interno de 10px, ícone de 22px, espaço de 12px | igual |

**Conta do maior rótulo.** "Serviços e Fornecedores" (23 letras, a 15px na DM Sans) mede cerca de 177px. Com 16px de recuo da lista em cada lado, 10px de recuo do item em cada lado, o ícone de 22px e o espaço de 12px, o item precisa de cerca de 263px. Ficam cerca de 25px de folga em 288px. Com o recuo de 24px, sobrariam só uns 9px, pouco para o negrito do item ativo e para os rótulos futuros. É uma estimativa pelas medidas do código: **confirmar no print a 1440px** (critério 2). "Modelos de Inspirações" é do mesmo tamanho.

- Rótulo que não couber: uma linha, corta com reticências (`overflow: hidden; text-overflow: ellipsis`) e o texto inteiro no `title`, como diz a §5.1.
- Rodapé: igual, com o e-mail ou o nome cortando com reticências (o `truncate` já existe; o que muda é a largura fixa não deixar o `max-content` alargar o menu).

### D2. Botão Recolher / Expandir

- `mat-icon-button` no cabeçalho do menu, à direita do logo, no mesmo lugar do "Fechar menu" do celular (que continua só abaixo de 960px).
- Expandido: ícone `left_panel_close`, `aria-label` e `matTooltip` **"Recolher menu"**. Recolhido: ícone `left_panel_open`, **"Expandir menu"**. `aria-expanded` (verdadeiro com o menu expandido) e `aria-controls` com o id do `mat-nav-list`.
- Depois do clique, o foco fica no próprio botão.

### D3. Menu recolhido (trilho de 80px)

```
┌────────┐
│  (a✦)  │  símbolo aralu, 32px, link para Hoje
│  [⇥]   │  Expandir menu
│ ────── │  divisor no lugar do título do grupo
│ [ ▣ ]  │  Hoje (ativo: fundo primário)
│  ▢     │  Gestão Financeira
│  ▢     │  Manual de uso
│ ────── │
│  ▢     │  Eventos
│  ▢     │  …
│        │
│  (MS)  │  iniciais ou foto, 40px
└────────┘
```

- **Logo no trilho:** o **símbolo** ("a" + estrela, `public/marca/aralu-icone.svg`) a 32px, o tamanho mínimo do manual para o símbolo, com o mesmo link e o mesmo `aria-label` do logo de hoje ("aralu, ir para Hoje"). A §5.2 tira o logo do trilho por causa da regra "nunca usar a estrela sozinha", mas o símbolo não é a estrela sozinha: é uma das quatro versões do logo, feita para avatar e ícone (regras-de-design §3). O manual também pede o logo no menu lateral do computador. **Conferir no modo escuro:** se não houver versão creme do símbolo (como a `aralu-claro.svg` da assinatura), o trilho fica sem logo no escuro até ela existir (Proposta 2).
- Abaixo do símbolo, centrado, o botão "Expandir menu".
- **Itens:** só o ícone, centrado num alvo de 48×48px (o manual pede no mínimo 44px). O rótulo continua no HTML como `span.sr-only`, então o nome acessível não muda; `matTooltip` com o rótulo, `matTooltipPosition="right"`. O item ativo mantém o `.activeMenu` (fundo primário, ícone branco). O hover é o mesmo de hoje.
- **Item "Em breve"** (`.disabled`): tooltip "{rótulo} · em breve".
- **Grupos:** o título vira um divisor (`border-t border-border mx-4 my-2`), sem clique. Todos os itens aparecem, inclusive os de grupo fechado. O estado `aralu.menu.gruposFechados` não muda e volta ao expandir.
- **Rodapé:** só o círculo das iniciais ou a foto (40px), centrado, com `matTooltip` com o nome ou e-mail. Sair fica no "Menu da conta" da barra de topo, como já existe. O círculo é só identificação (`aria-hidden="true"`); quem usa teclado chega ao nome pelo "Menu da conta".

### D4. Movimento

- A largura anima entre 288 e 80px em **200ms**, com a curva de entrada da marca `cubic-bezier(0.2, 0, 0, 1)` (regras-de-design §6: nada passa de 300ms). Hoje a transição usa a `swift-ease-out` do template.
- Com "reduzir movimento" ligado (`prefers-reduced-motion: reduce`): troca sem animação.
- Os rótulos somem no início da animação, para não quebrarem linha durante a troca de largura.

### D5. Recolher sozinho

Como a tabela da §5.3: expandido a partir de 1280px, recolhido de 960 a 1279px, sobreposto até 959px; a preferência salva vence. Sem mudança no desenho.

### D6. Tabelas de tarefas: pontos de corte

A coluna some pela largura do cartão (container query), não pela da janela. No Tailwind v4 do projeto isso é nativo: `@container` no `div.relative` que envolve a tabela, e as classes `hidden @2xl:table-cell` / `hidden @3xl:table-cell` no `th` e no `td` de cada coluna. Não é token nem componente novo.

- **Coluna Tarefa:** `min-w-56` (14rem, 224px) e `overflow-wrap: break-word` só nela (§5.5). A regra geral `overflow-wrap: anywhere` fica como está.

| Tabela | Coluna | Aparece a partir de (largura do cartão) |
|---|---|---|
| Tarefas do evento (`evento-tarefas.component.ts`) | Serviço | `@3xl` (768px) |
| | Responsáveis | `@2xl` (672px) |
| | Tarefa, Prazo, situação (ponto), Ações | sempre |
| Tarefas (`tarefas.page.ts`) | Responsáveis | `@4xl` (896px) |
| | Tarefa, Evento, Prazo, Situação, Ações | sempre |

**Conta da tabela do evento:** coluna de expandir (40) + Tarefa (224) + Prazo (cerca de 110) + Ações (até 3 botões, 120) ≈ 494px, mais Responsáveis (cerca de 140) ≈ 634px e Serviço (cerca de 140) ≈ 774px, sem contar os recuos das células. Por isso Serviço entra em 768px e Responsáveis em 672px. Em 1024px com o menu expandido, o cartão do Resumo tem cerca de 1024 − 288 − 48 (recuo da página) − 48 (recuo do cartão) ≈ 640px: Serviço e Responsáveis ficam escondidos e "Pagar saldo do buffet" fica numa linha (critério 9). **Confirmar no print a 1024px e a 1280px.**

- O que some da linha continua na leitura da tarefa (`TarefaLeituraDialog`), como diz a §5.5.
- Abaixo de 600px o cartão fica mais estreito que 494px e a tabela ainda aperta. Está fora deste card (§3); a P7 do mapa de design (lista vira cartão no celular) resolve.

### D7. Estados

Sem estado novo. Menu sem `localStorage`: abre pela largura da janela e a escolha vale até recarregar (§5.3). As tabelas mantêm os estados de hoje (Carregando…, vazio, Nada encontrado).

### D8. Acessibilidade

- O botão Recolher/Expandir tem `aria-expanded` e `aria-controls` e muda o `aria-label` com o estado.
- No trilho, cada item mantém o rótulo como nome acessível (`sr-only`) e tem tooltip igual. Tab passa por todos os itens, na mesma ordem do menu expandido (critério 4).
- O foco visível dos itens no trilho continua o do Material, sem corte pelo `overflow-x: hidden` do menu: o anel de foco fica dentro do alvo de 48px.
- O divisor de grupo é decorativo (`role="separator"` ou só borda, sem texto).
- Contraste que já falha hoje e não é deste card: no modo escuro, o ícone branco sobre o fundo primário do item ativo (`#3a8c9f`) fica em cerca de 3,9:1, abaixo de 4,5:1 para texto; para ícone (3:1) passa. No menu expandido, o rótulo branco no item ativo escuro continua abaixo de 4,5:1 (mapa de design, item 7 da tabela de divergências; P1).

### D9. O que a tela precisa da API

Nada. Sem mudança de API.

### D10. Ajustes pedidos ao contrato

Nenhum.

### D11. Propostas (precisam de ok do humano; não entram neste card sem aprovação)

1. **Atualizar o design system.** Problema: o `docs/design-system.md` §4 diz que o menu tem 270px e não fala de trilho. Proposta: depois do merge, eu atualizo o §4 com os 288px, o recuo de 16px, o trilho de 80px com o símbolo e o divisor, a regra de recolher sozinho e o uso de container query para esconder coluna (§5.5). **É mudança de padrão do design system: precisa de ok do humano.** (A §8 da spec põe essa tarefa no dev-frontend; pelo combinado, ela é minha.)
2. **Versão negativa do símbolo.** Problema: só há `aralu-icone.svg` (petróleo e dourado); no modo escuro o trilho precisa do símbolo em creme e Dourado 500, como a assinatura já tem em `aralu-claro.svg`. Proposta: vetorizar `aralu-icone-claro.svg` do manual. Impacto: baixo-médio (marca no trilho nos dois temas). Esforço: P. **É peça de marca nova: precisa de ok do humano.**

## 9. Critérios de aceite

1. Com janela de 1440 px e sem preferência, o menu abre expandido com 288 px, com qualquer e-mail ou nome de assessoria no rodapé.
2. "Serviços e Fornecedores" e "Modelos de Inspirações" aparecem inteiros, numa linha, no menu expandido.
3. Com janela de 1100 px e sem preferência, o menu abre recolhido (80 px, só ícones).
4. No trilho, cada ícone tem tooltip e nome acessível igual ao rótulo; o item da tela atual fica destacado; Tab percorre todos os itens.
5. Recolher em 1440 px, recarregar: continua recolhido. Expandir em 1100 px, recarregar: continua expandido.
6. A chave `aralu.menu.recolhido` só guarda `"sim"` ou `"nao"`.
7. Grupos fechados antes de recolher continuam fechados ao expandir.
8. Em 800 px e em 360 px o menu funciona como hoje (sobreposto, barra inferior) e o botão Recolher não aparece.
9. Na home de um evento, em 1024 px com o menu expandido, "Pagar saldo do buffet" não quebra dentro de nenhuma palavra.
10. Na mesma tela, quando falta espaço, Serviço some antes de Responsáveis, e os dois aparecem ao abrir a tarefa.
11. Nenhuma das duas tabelas de tarefas rola para o lado entre 960 e 1920 px.
12. Os testes de `casca.component.spec.ts` continuam passando, com casos novos para o trilho e a preferência.

## 10. Riscos

- **Rótulo que não cabe em 288 px.** Admin e grupos futuros podem ter rótulos maiores. Mitigação: reticências com `title`, e o critério 2 testado com os maiores de hoje.
- **`autosize` do sidenav** recalcula a margem do conteúdo a cada mudança de largura. Já está ligado; a troca de modo deve ser sem salto visível (transição de largura já existe no `_sidebar.scss`).
- **Mudar `overflow-wrap`** só na coluna Tarefa. Tirar o `anywhere` geral pode fazer outras tabelas estourarem; não mexer na regra geral.
- **Container query** precisa de navegador recente. Chrome, Edge, Safari e Firefox atuais suportam.

## 11. Tarefas

- **ui-ux-design:** medida final da largura e do recuo; desenho do trilho (divisor de grupo, rodapé, botão Recolher); pontos de corte das colunas.
- **dev-frontend:** casca (modo trilho, preferência, ponto de 1280 px), estilos do menu, colunas das duas tabelas, testes em `casca.component.spec.ts` e nas tabelas; atualizar a seção 4 de `docs/design-system.md`.
- **qa:** critérios 1 a 12 em 1024, 1100, 1280, 1440 e 1920 px, em 800 e 360 px, com Admin, Dono e Assistente; teclado e leitor de tela no trilho.

## 12. Perguntas em aberto

Nenhuma indispensável.
