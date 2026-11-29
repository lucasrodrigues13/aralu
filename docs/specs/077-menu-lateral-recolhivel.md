# 077. Menu lateral mais estreito e recolhível

**Status: rascunho (28/11/2026).** Fonte: card #91 do Trello. Decisão do dono: não remover itens do menu nem transformar menus em abas; itens e agrupamento continuam, só mudam a largura e o recolher. O card #81 (repaginar o frontend) voltou para o backlog e não entra aqui.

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

_A preencher pelo ui-ux-design._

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
