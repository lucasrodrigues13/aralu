# 075. Tarefas: cliente responsável sempre vê a tarefa, e criação de tarefa mais rápida

**Status: aprovada para implementação (29/11/2026).** Fonte: card #90 do Trello. Revisa a [SPEC-003](003-tarefas-do-evento.md) v5 §6.1 (criar pelo botão) e §6.5 (responsáveis e visibilidade). Vale também para o editor de tarefa do modelo ([SPEC-012](012-modelos-de-evento.md) v3), que usa o mesmo formulário.

> **Contrato fechado pelo staff em 29/11/2026**, depois da seção Design. Vale o contrato desta spec com os ajustes abaixo. Propostas da seção Design marcadas "precisa de ok do humano" não entram.
>
> - Mensagem do 400 da regra de visibilidade: "Com Cliente entre os responsáveis da tarefa ou de um item, a visibilidade precisa ser Cliente ou Compartilhada."
> - Cabeçalho de `/tarefas` conforme o desenho único da seção Design (§9 D1), igual ao do #84.
> - Merge antes do #84 (SPEC-074).


## 1. Identificador e nome

SPEC-075. Tarefas: regra "cliente responsável vê a tarefa" e formulário de criação com prazo e responsável em um clique.

## 2. Objetivo

1. **Acabar com a tarefa que a cliente deve fazer mas não vê.** Hoje dá para salvar, sem aviso, uma tarefa com o responsável "Cliente" e a visibilidade "Só eu". `TarefaServico.CriarAsync` e `AtualizarAsync` validam os dois campos, cada um sozinho, e nunca os dois juntos.
2. **Criar tarefa com prazo e responsável em poucos cliques.** Hoje são de 9 a 11 (§5.3). A meta é 4.
3. **"Nova tarefa" sempre à mão.** Na lista de todos os eventos (`/tarefas`) o botão não existe. No Resumo do evento ele sai da tela quando a lista é rolada.

Observação: hoje a visibilidade ainda não tem efeito. O link do cliente não mostra tarefas ([produto-v1.md](../produto-v1.md): "Tarefas do cliente para ele marcar", situação "Novo"), e nenhum código lê `Tarefa.Visibilidade` fora do cadastro. A regra vale para os dados ficarem certos antes de o link mostrar tarefas.

## 3. Fora do escopo

- Mostrar as tarefas no link do cliente e deixar a cliente marcar como feita (bloco 11, RF-056).
- Diferença de comportamento entre as visibilidades "Cliente" e "Compartilhada" (pergunta 1, §13).
- Papel **Equipe** como responsável. O enum `PapelResponsavel` tem `Equipe`, mas o backend recusa ("Membro da equipe ainda não pode ser responsável.", `TarefaServico.ValidarResponsaveis`), e a SPEC-003 v5 item 3 deixa o papel fora da escolha. A equipe de apoio do evento (SPEC-067) também não entra.
- Novo layout do item da checklist: prazo e responsável do item continuam como estão.
- Modal "Adicionar em massa" e botão "+" da barra inferior do celular.
- Tarefas do funil (`TarefaFunilServico`).

## 4. Atores e permissões

| Ator | Pode |
|---|---|
| Organizer (dona) | Criar e editar tarefas dos eventos em andamento da conta, como hoje. |
| Assistant | O mesmo, nos eventos liberados e com o módulo Tarefas no grupo (`EscopoAssistente`, SPEC-062). Em `/tarefas`, o seletor de evento da "Nova tarefa" só mostra eventos liberados para ela. |
| Cliente (link) | Nada muda nesta spec. |
| Outra conta | Não cria, não edita e não vê. A API responde 404 (`Codigos.Indisponivel`), como hoje. |

## 5. Comportamento

### 5.1. Decisão: cliente responsável ⇒ a visibilidade inclui a cliente

O dono delegou esta decisão. Alternativas avaliadas:

| Alternativa | A favor | Contra |
|---|---|---|
| A. Incluir a cliente sozinho, no backend | Nenhum clique a mais | A API grava outra coisa, sem avisar. Quem chama a API (tela antiga em cache, testes, integração futura) não percebe. |
| B. Avisar e deixar salvar mesmo assim | Respeita a escolha | O estado errado continua possível. É exatamente o problema do card. |
| C. Bloquear no backend | A regra vale sempre, venha o pedido de onde vier | Sozinha, gera erro e mais cliques na tela. |

**Escolha: C no backend, com o ajuste de A feito na tela, à vista.** Motivos:

1. A regra fica garantida na fonte. Nenhuma tarefa nova ou editada fica com a cliente responsável e "Só eu".
2. Na tela custa zero clique: escolher Cliente troca "Só eu" por "Cliente" e mostra o motivo. A pessoa vê a troca e pode escolher "Compartilhada".
3. A API nunca grava, em silêncio, algo diferente do que recebeu.

**A regra (invariante):** se "Cliente" (`PapelResponsavel.Cliente`) está entre os responsáveis da tarefa **ou** é o responsável de algum item da checklist, a visibilidade **não pode** ser "Só eu" (`VisibilidadeTarefa.SoEu`). Valem "Cliente" ou "Compartilhada". Entram os itens porque a cliente só faz o item se vir a tarefa.

Onde a regra vale:

| Entrada | Comportamento |
|---|---|
| Criar e editar tarefa (`POST /api/v1/eventos/{id}/tarefas`, `PUT /api/v1/tarefas/{id}`) | **Recusa com 400** (§7.1). |
| Salvar modelo de evento (`POST /api/v1/modelos`, `PUT /api/v1/modelos/{id}`, validação em `ModeloServico`) | **Recusa com 400**, mesma mensagem. |
| Aplicar modelo (`ModeloImportacaoServico.TarefaDoModelo`) e Adicionar em massa (`AdicionarEmMassaNoEventoAsync`, que hoje fixa `SoEu`) | **Ajusta para "Cliente".** Nesses fluxos ninguém escolhe a visibilidade tarefa por tarefa. Ajustar é o comportamento esperado, e a regra fica escrita aqui. |
| Marcar item, concluir, comentar, anexar, trocar responsável na Hoje | Nada muda. Esses pedidos não mexem em responsável nem em visibilidade, ou só trocam a assistente removida (a troca da Hoje não oferece "Cliente"). |

Na edição, a regra olha o **estado final**:

- os responsáveis do pedido ou, se vierem nulos, os atuais;
- a checklist do pedido ou, se vier nula, a atual;
- a visibilidade do pedido ou, se vier nula, a atual.

Tirar a cliente dos responsáveis **não** volta a visibilidade para "Só eu".

### 5.2. Formulário da tarefa (`src/frontend/src/app/pages/tarefas/tarefa-form.dialog.ts`)

**Foco inicial no Título.** Hoje o modal abre com `autoFocus: 'first-tabbable'` (`shared/dialog.ts`). O primeiro elemento focável é o botão Fechar do título (`app-fechar-modal`). Marcar o campo Título com `cdkFocusInitial` faz a pessoa digitar direto. Enter no Título salva: o formulário já usa `ngSubmit` com o botão Salvar ligado por `form="tarefa-form"`.

**Prazo num campo só, com atalhos.** No lugar do seletor "Tipo de prazo", uma fileira de escolha única:

| Atalho | Grava |
|---|---|
| Sem prazo | `prazo = null`, `prazoRelativo = null` |
| Hoje | data exata = hoje em Brasília |
| Amanhã | data exata = hoje em Brasília + 1 |
| Data… | abre o calendário (`mat-datepicker`) na hora; o dia escolhido vira data exata |
| Relativo ao evento… | mostra os campos atuais de quantidade, unidade e antes/depois (`prazo-modelo.ts`), com o texto "= dd/mm/aaaa" de hoje |

- Abaixo da fileira, o prazo escolhido aparece por escrito, por exemplo "Amanhã · dom, 29/11".
- "Hoje" e "Amanhã" usam a data de Brasília, não a do computador. Para isso, criar `hojeEmBrasilia()` em `src/frontend/src/app/shared/data.ts`, com `Intl` e `timeZone: 'America/Sao_Paulo'`.
- No modo modelo (`emModelo`), "Hoje", "Amanhã" e "Data…" não aparecem, porque modelo não tem data exata (`TIPOS_PRAZO` já filtra `dataExata`).
- Ao editar, o atalho marcado vem da tarefa:
  - `prazoRelativo` preenchido → Relativo;
  - data exata igual a hoje → Hoje;
  - data exata igual a amanhã → Amanhã;
  - outra data → Data…, com a data por escrito.

**Responsável em botões de um clique.** No lugar do seletor múltiplo "Responsáveis", uma fileira de escolha única. Os botões existem no modelo atual (`PapelResponsavel` e `opcoesResponsavel` em `shared/responsaveis.ts`):

| Botão | Grava (`responsaveis`) | Quando aparece |
|---|---|---|
| Eu | dona logada: `Organizer`. Assistente logada: `Assistente:<id dela>` | sempre |
| Dona | `Organizer` | só para a assistente logada |
| Cliente | `Cliente` | sempre |
| Eu e cliente | o "Eu" acima + `Cliente` | sempre |
| Assistentes | `Assistente` sem referência = todas as assistentes ativas (SPEC-012 v3 §8.3) | só se a conta tem assistente ativa; no modo modelo aparece sempre, como hoje em `PAPEIS_RESPONSAVEL_MODELO` |
| Outra… | mostra o seletor múltiplo atual, com cada assistente pelo nome | sempre, menos no modo modelo, onde não há pessoa |

- O card pedia "Ambos" e "Equipe". **"Ambos" virou "Eu e cliente"**, o nome do que ele grava. **"Equipe" virou "Assistentes"**: é o papel que o modelo tem para "o pessoal da assessoria". O papel `Equipe` do enum é recusado pelo backend e fica fora (§3). Nenhum botão cria um papel novo.
- Tarefa nova começa com **Eu** para a dona e **Dona** para a assistente. É o mesmo padrão de hoje (`['Organizer']`).
- Na edição, se os responsáveis da tarefa não batem com um botão (por exemplo duas assistentes pelo nome, ou assistente removida), abre em **Outra…** com o seletor preenchido. Nada é perdido.
- Para a assistente usar "Eu", a tela precisa do id de membro dela. `GET /api/v1/conta/area` ganha `membroId` (§7.3). Sem `membroId` (dona ou Admin), "Eu" grava `Organizer`.

**Visibilidade ajustada à vista (regra do §5.1).**

- Quando a cliente vira responsável (botões Cliente ou Eu e cliente, "Cliente" marcado em Outra…, ou "Cliente" como responsável de um item da checklist) e a visibilidade está em "Só eu", o formulário troca para **"Cliente"**. Embaixo do campo aparece: "A cliente é responsável, então ela vê esta tarefa."
- Enquanto a cliente for responsável, a opção "Só eu" fica desabilitada, com o mesmo texto de ajuda.
- Se o servidor recusar mesmo assim (tela antiga, corrida), a mensagem do 400 aparece no toast e o modal fica aberto, como em qualquer erro de validação hoje.

O resto do formulário não muda: título, descrição, serviço, situação (só na edição), prioridade, visibilidade e checklist. O design decide a ordem dos campos e se descrição, serviço e checklist ficam recolhidos em "Mais detalhes" (§9).

### 5.3. Contagem de cliques

Cenário do card: criar, pelo Resumo do evento, uma tarefa com título, prazo em data exata e a cliente como responsável.

**Hoje** (lendo `tarefa-form.dialog.ts`, `campo-data.ts` e `shared/dialog.ts`):

1. "Nova tarefa".
2. Clicar no Título: o foco inicial está no botão Fechar. Digitar.
3. Abrir "Tipo de prazo" (vem em "Sem prazo").
4. Escolher "Data exata".
5. Abrir o calendário (`mat-datepicker-toggle`).
6. Escolher o dia.
7. Abrir "Responsáveis" (vem com "Organizador (eu)").
8. Marcar "Cliente".
9. Desmarcar "Organizador (eu)", se a tarefa é só da cliente.
10. Fechar o painel do seletor múltiplo (clique fora ou Esc).
11. "Salvar".

São **11 cliques** no caminho completo. São **9** no caminho mais curto: digitando a data no campo (passos 5 e 6 viram 1) e mantendo Organizador junto com Cliente (sem o passo 9). Esse é o número do card.

**Depois:**

1. "Nova tarefa". O foco já está no Título. Digitar.
2. "Amanhã" (ou "Hoje").
3. "Cliente". A visibilidade troca sozinha.
4. "Salvar" (ou Enter no Título: 3 cliques).

São **4 cliques**. Com uma data qualquer: "Data…" e o dia, total **5**. Com prazo relativo, o número continua parecido com o de hoje, porque a quantidade ainda é digitada.

### 5.4. "Nova tarefa" sempre visível

1. **Lista de todos os eventos** (`src/frontend/src/app/pages/tarefas/tarefas.page.ts`): o cabeçalho ganha o botão **Nova tarefa** (botão principal, como no Resumo).
   - O modal abre com o campo **Evento**, obrigatório, acima do Título. A lista do campo traz só eventos em andamento (e liberados para a assistente), via `GET /api/v1/eventos?situacao=EmAndamento`.
   - Se o filtro Evento da página estiver preenchido, o campo já vem com o evento.
   - Serviço e "Relativo ao evento" ficam desabilitados até escolher o evento: os dois dependem da data e dos serviços dele.
   - Conta sem evento em andamento: o botão aparece, mas o modal diz "Crie um evento antes de criar tarefas" e não mostra o formulário.
   - Salvar recarrega a lista.
2. **Resumo do evento** (`src/frontend/src/app/pages/tarefas/evento-tarefas.component.ts`): o cabeçalho do cartão "Tarefas do evento" (Aplicar modelo, Adicionar em massa, Nova tarefa) fica **fixo no topo enquanto a lista rola**. Com o evento concluído ou cancelado, continua sem botões (`podeEditar()`).
3. `TarefaFormDados.eventoId` pode vir vazio. Vazio quer dizer "escolher o evento no modal". Hoje o `ngOnInit` só carrega o evento quando há id; passa a carregar também quando o campo Evento muda.

## 6. Dados e migrations

**Precisa de migration, só de dados:** `VisibilidadeDaClienteResponsavel`. Não muda o esquema: nenhuma coluna ou tabela nova, nem removida.

- `UPDATE "Tarefas" SET "Visibilidade" = 'Cliente' WHERE "Visibilidade" = 'SoEu'` e (existe linha em `"ResponsaveisTarefa"` com `"Papel" = 'Cliente'` para a tarefa **ou** existe item em `"ItensChecklistTarefa"` com `"ResponsavelPapel" = 'Cliente'`). Os enums são gravados como texto (`HasConversion<string>()` em `Mapa.cs`).
- O mesmo em `"TarefaModelo"` (nome atual no `deploy/schema.sql`):
  - `"Responsaveis"` é texto com papéis separados por vírgula (`PapeisResponsaveis.Escrever`). Comparar pelo papel inteiro, não por `LIKE '%Cliente%'` solto;
  - ou existe item em `"ItensChecklistTarefaModelo"` com `"ResponsavelPapel" = 'Cliente'`.
- **Destrutiva?** Não para o esquema. Para os dados, é uma troca de valor **irreversível**: o `Down` fica vazio, porque não dá para saber quais linhas eram "Só eu". O impacto é nulo hoje: a visibilidade ainda não tem efeito (§2). Sem a migration, editar uma tarefa antiga nesse estado daria 400 até alguém mudar a visibilidade.
- A migration registra no log **só a quantidade** de linhas alteradas, nunca títulos ou ids.
- `deploy/schema.sql` regerado: o script tem o histórico de migrations.

## 7. Contrato de API

> **Provisório até a seção Design.** A regra do §5.1 e a validação no backend não mudam. Textos podem mudar.

Erros no padrão atual: `{ codigo, mensagem }`, com `Codigos.Validacao` → 400, `Codigos.Indisponivel` → 404, `Codigos.Proibido` → 403. Sem token, 401.

### 7.1. Criar e editar tarefa (existentes)

| Rota | Método | Quem acessa |
|---|---|---|
| `/api/v1/eventos/{id}/tarefas` | POST | Organizer; Assistant em evento liberado (`EscopoAssistente.Filtro`) |
| `/api/v1/tarefas/{id}` | PUT | idem |

- Request: `SalvarTarefa`, sem mudança. O formulário continua mandando `prazo` (data exata) ou `prazoRelativo`, `visibilidade` e `responsaveis` (`ResponsavelPedido[]`). "Hoje" e "Amanhã" são só atalhos da tela: chegam como data exata.
- Response: `TarefaLeitura`, sem mudança.
- Erros:
  - **400 novo:** `"A cliente é responsável por esta tarefa ou por um item dela. Escolha a visibilidade Cliente ou Compartilhada."` quando a regra do §5.1 falha no estado final.
  - 400 já existentes: título vazio, evento fora de andamento, prazo inválido, enum inválido, responsável repetido, assistente fora da conta, papel `Equipe`.
  - 404: tarefa ou evento de outra conta, ou de evento não liberado para a assistente.
- Ordem: a validação nova roda depois das validações de responsáveis e de checklist, para a mensagem mais simples aparecer primeiro.

### 7.2. Modelo de evento (existentes)

`POST /api/v1/modelos` e `PUT /api/v1/modelos/{id}`: mesmo 400 do §7.1 para a tarefa do modelo nessa situação. `POST /api/v1/eventos/{id}/aplicar-modelo` e `POST /api/v1/eventos/{id}/tarefas/em-massa` não dão erro novo: ajustam para "Cliente" (§5.1).

### 7.3. `GET /api/v1/conta/area` (existente, `ContaEndpoints.cs`)

- Quem acessa: quem está logado, como hoje.
- Response: ganha `membroId` (Guid ou `null`), lido do claim `ContaClaims.MembroId`. Vem preenchido só para o Membro (assistente). É um id interno, não um dado pessoal, e não vai para URL nem log.

## 8. Telas

| Tela | Arquivo | O que muda |
|---|---|---|
| Formulário da tarefa (evento e modelo) | `src/frontend/src/app/pages/tarefas/tarefa-form.dialog.ts` | Foco no Título, atalhos de prazo, botões de responsável, ajuste e trava da visibilidade, campo Evento quando abre sem evento. |
| Lista de todos os eventos | `src/frontend/src/app/pages/tarefas/tarefas.page.ts` | Botão "Nova tarefa" no cabeçalho, com o evento do filtro já escolhido. |
| Tarefas do evento (Resumo) | `src/frontend/src/app/pages/tarefas/evento-tarefas.component.ts` | Cabeçalho do cartão fixo ao rolar. |
| Apoio | `src/frontend/src/app/shared/responsaveis.ts`, `src/frontend/src/app/shared/data.ts`, `src/frontend/src/app/core/auth.service.ts` | Mapear botão ↔ responsáveis, `hojeEmBrasilia()`, `membroId` nas `Permissoes`. |

## 9. Design (ui-ux-design)

28/11/2026. Fontes: `docs/design-system.md` (v5), `docs/marca/regras-de-design.md` e o código de `tarefa-form.dialog.ts`, `tarefas.page.ts`, `evento-tarefas.component.ts`, `shared/responsaveis.ts` e `novo-evento.dialog.ts`. Nenhum token, componente ou padrão novo. **O cabeçalho de `/tarefas` (D1) é um desenho só, igual na SPEC-074 (#84), §9 D1.**

### D1. Cabeçalho de `/tarefas` (desenho único com a SPEC-074)

Segue a página de lista (design-system 5.1): o cabeçalho do cartão (`div.p-6`) fica só com título e subtítulo; atalhos de período e "Nova tarefa" vão na `div.barra-lista`, que já é fixa no topo ao rolar (`position: sticky`). Os filtros detalhados e a escolha da visão ficam abaixo, como hoje.

```
┌ Tarefas ────────────────────────────────────────────────────────────┐
│ Tarefas                                                             │
│ Pendências dos eventos da assessoria.                               │
├─────────────────────────────────────────────────────────────────────┤
│ barra-lista (fixa ao rolar)                                         │
│ [Todas|Atrasadas|Hoje|Próximos 7 dias]              [+ Nova tarefa] │
│ Só tarefas não concluídas de eventos em andamento.  ← só com período│
├─────────────────────────────────────────────────────────────────────┤
│ Situação · Evento · Responsável · Serviço · Prazo de/até · Tag      │
│ [Filtrar] [Limpar]                                                  │
│ [Lista|Quadro por situação|Quadro por dia]                          │
│ lista ou quadro                                                     │
└─────────────────────────────────────────────────────────────────────┘
```

- **Atalhos de período** (SPEC-074): `mat-button-toggle-group` (design-system 5.4, filtro dentro da tela), `aria-label="Período"`, dentro de `div.barra-lista-filtros`. Ordem: **Todas · Atrasadas · Hoje · Próximos 7 dias**: o padrão primeiro, depois a ordem do tempo. O rótulo é "Próximos 7 dias", igual ao cartão da Hoje (regra do dono). Abaixo de 600px ele encurta para "7 dias", com `aria-label="Próximos 7 dias"` no botão (o texto visível está contido no nome).
- **Nova tarefa** (esta spec): `mat-flat-button` com ícone `add`, em `div.barra-lista-acoes`. É o único botão principal da tela.
- **Linha de explicação** (SPEC-074 §5.4 item 3): `p.text-sm.text-muted.m-0.w-full`, dentro da barra, só com um período escolhido: "Só tarefas não concluídas de eventos em andamento."
- O alerta "Mostrando só as tarefas atrasadas" com "Ver todas" sai (SPEC-074 §5.4 item 5).
- Os dois `mat-button-toggle-group` da tela (Período em cima, Visão embaixo) ficam em linhas diferentes e com `aria-label` próprios, para não se confundirem.
- **Celular (< 600px):** a barra quebra em 2 linhas: os atalhos ocupam a 1ª; "Nova tarefa" fica na 2ª, à direita. Os 4 atalhos com "7 dias" cabem em 360px.

### D2. Formulário da tarefa: ordem dos campos

Os campos principais vêm primeiro, na ordem do caminho de 4 cliques. Nada fica escondido: com o foco no Título e o Enter salvando, o caminho curto não precisa de "Mais detalhes" (ver Proposta 1).

| Ordem | Campo | Observação |
|---|---|---|
| 1 | Evento | Só quando o modal abre sem evento (`/tarefas`), D5 |
| 2 | Título | `cdkFocusInitial` (ou o Evento, se ele aparece vazio) |
| 3 | Prazo | Fileira de atalhos, D3 |
| 4 | Responsável | Fileira de botões, D4 |
| 5 | Visibilidade · Prioridade | Grade de 2 colunas; na edição, Situação vem antes, na mesma grade |
| 6 | Serviço | Como hoje |
| 7 | Descrição | Como hoje |
| 8 | Checklist | Como hoje |

Botão principal: **"Criar tarefa"** na tarefa nova e **"Salvar tarefa"** na edição (hoje é "Salvar"; o design system pede o verbo com o objeto). No modo modelo continua "Aplicar". "Cancelar" e o X ficam como estão.

### D3. Prazo

- Rótulo "Prazo" acima. Fileira de escolha única com o `mat-chip-listbox` / `mat-chip-option` do design-system 5.9 (o mesmo do Tipo do evento no Novo evento), `aria-label="Prazo"`. Os chips quebram de linha no celular; o `mat-button-toggle-group` não quebra e não caberia.
- Opções: **Sem prazo · Hoje · Amanhã · Outra data · Relativo ao evento**. Sem reticências nos rótulos (regras-de-design §7.9); "Data…" virou "Outra data" e "Relativo ao evento…" ficou "Relativo ao evento", termo que a tela já usa.
- **Hoje / Amanhã:** abaixo da fileira, `p.text-xs.text-muted` com a data por escrito: "Vence hoje, sáb., 28/11" / "Vence amanhã, dom., 29/11" (data de Brasília, `hojeEmBrasilia()`).
- **Outra data:** aparece o `app-campo-data` de hoje (`ariaLabel="Data do prazo"`) e o calendário abre na hora. Dá para digitar a data também.
- **Relativo ao evento:** aparecem os campos de hoje (quantidade, unidade, antes/depois) e a linha "= dd/mm/aaaa" (`textoDataCalculada`).
- **Modo modelo:** só "Sem prazo" e "Relativo ao evento".
- **Modal aberto sem evento** (D5): "Relativo ao evento" fica desabilitado até escolher o evento, com a linha `p.text-xs.text-muted` "Escolha o evento para usar o prazo relativo."

### D4. Responsável

- Rótulo "Responsável" acima. Mesmo `mat-chip-listbox` de escolha única, `aria-label="Responsável"`.

| Quem está logado | Botões, nesta ordem |
|---|---|
| Dona | **Eu · Cliente · Eu e cliente · Assistentes · Escolher** |
| Assistente | **Eu · Dona da conta · Cliente · Eu e cliente · Assistentes · Escolher** |
| Modo modelo | **Organizador · Cliente · Organizador e cliente · Assistentes** |

- "Dona da conta" é o rótulo que o formulário já usa hoje para a assistente (`opcoesResponsavel`). Ver a Proposta 2 sobre o gênero.
- "Outra…" da spec virou **"Escolher"**, sem reticências: abre, logo abaixo da fileira, o `mat-select multiple` de hoje (rótulo "Pessoas", `aria-label="Pessoas"`), com cada assistente pelo nome.
- "Assistentes" só aparece com assistente ativa na conta (no modelo, sempre).
- Na edição, a combinação que não bate com um botão abre em "Escolher" com o seletor preenchido (§5.2).

### D5. Visibilidade ajustada à vista

- O campo continua `mat-select` (3 opções), com rótulo "Visibilidade".
- Com Cliente entre os responsáveis (botões Cliente ou Eu e cliente, Cliente marcado em Escolher, ou Cliente como responsável de um item da checklist):
  - **se estava "Só eu":** troca para "Cliente" e mostra no `mat-hint`: **"Trocamos para Cliente: com Cliente entre os responsáveis, não dá para usar Só eu."**
  - **em qualquer caso:** a opção "Só eu" fica desabilitada. Sem troca, o `mat-hint` diz: **"Com Cliente entre os responsáveis, não dá para usar Só eu."**
- O texto da dica fica num elemento com `aria-live="polite"`, para o leitor de tela anunciar a troca quando ela acontece.
- Tirar Cliente dos responsáveis apaga a dica e libera "Só eu", mas a visibilidade continua a que estava (§5.1).
- Os textos não dizem "a cliente": o produto usa "Cliente" como papel, e a marca pede para não presumir o gênero (regras-de-design §7). Também não prometem que a tarefa "aparece no link", porque o link ainda não mostra tarefas (§2).

### D6. Modal aberto em `/tarefas` (campo Evento)

- Campo **Evento**, obrigatório, no topo, com asterisco (`<span class="text-error" aria-hidden="true">*</span>`). É o campo com busca do design-system 5.3: `input[matInput]` com lupa (`matIconPrefix`) e `mat-autocomplete`, placeholder "Busque pelo nome do evento", sem resultado "Nenhum evento encontrado". Cada opção tem o nome e, em `span.block.text-xs.text-muted`, a data do evento. Só eventos em andamento (e liberados, para a assistente).
- Com o filtro Evento da página preenchido, o campo já vem com ele e o foco vai para o Título.
- Erro: `mat-error` "Escolha o evento."
- **Nenhum evento em andamento:** o modal mostra só o `app-estado` com ícone `event`, título "Nenhum evento em andamento" e texto "Crie um evento antes de criar tarefas." O rodapé tem um botão só: "Fechar".
- **Lista carregando:** opção desabilitada "Carregando…" no autocomplete.

### D7. Resumo do evento: ações fixas ao rolar

- Os botões saem do cabeçalho do cartão (`div.p-6`, que fica com título e subtítulo) e vão para uma `div.barra-lista > div.barra-lista-acoes` no topo do `mat-card-content`. É a barra fixa do design-system 5.1: o "Nova tarefa" fica visível enquanto a lista rola, sem estilo novo.
- Computador: "Aplicar modelo" e "Adicionar em massa" (`mat-stroked-button`), depois "Nova tarefa" (`mat-flat-button`), como hoje.
- **Celular (< 600px):** para a barra fixa ter uma linha só, fica "Nova tarefa" e o botão `more_vert` "Mais ações" (`aria-label` e `matTooltip` "Mais ações"), com "Aplicar modelo" e "Adicionar em massa" no menu, no padrão de ações do design-system 5.5.
- Evento concluído ou cancelado: a barra não aparece (`podeEditar()`).

### D8. Estados

| Momento | O que aparece |
|---|---|
| Salvando | Botão principal desabilitado, sem mudar o texto. |
| Erro de campo | `mat-error`: "Informe o título.", "Escolha o evento.", "Informe a data do prazo.", "Escolha ao menos uma pessoa." (em Escolher, sem ninguém marcado). |
| 400 da regra (tela antiga, corrida) | Toast de erro com a mensagem da API; o modal fica aberto (como hoje). |
| Sucesso | Como hoje: fecha e mostra "Tarefa criada." ou "Tarefa atualizada."; a lista recarrega. |
| Lista de `/tarefas` | Os estados de hoje ("Carregando…", "Nenhuma tarefa ainda", "Nada encontrado") ficam iguais. |

### D9. Celular (< 960px)

- O modal encosta embaixo abaixo de 640px. O foco no Título abre o teclado na hora: é o 1º passo do caminho curto.
- As fileiras de prazo e de responsável quebram em 2 linhas a 360px. Cada chip tem pelo menos 37px de altura (o alvo atual do app); ver a P6 do mapa de design para 48px.
- Visibilidade e Prioridade viram 1 coluna.
- "Criar tarefa" fica no rodapé, embaixo e à direita.

### D10. Acessibilidade

- `aria-label` em cada fileira ("Prazo", "Responsável") e em cada campo, igual ao rótulo.
- Os chips de escolha única têm `aria-selected` (Material); a seleção é anunciada.
- O aviso da troca de visibilidade usa `aria-live="polite"` (D5). A opção "Só eu" desabilitada continua na lista, para quem usa leitor de tela entender por que não pode escolher.
- Foco inicial no Título (ou no Evento); Enter no Título envia o formulário.
- Os itens do menu "Mais ações" do Resumo têm ícone e texto.

### D11. O que a tela precisa da API

| Dado | Rota |
|---|---|
| `membroId` da assistente logada, para o botão "Eu" | `GET /api/v1/conta/area` (§7.3) |
| Assistentes ativas, para "Assistentes" e "Escolher" | Rota de nomes de assistentes (existe) |
| Eventos em andamento com nome e data, para o campo Evento | `GET /api/v1/eventos?situacao=EmAndamento` (existe) |
| Criar, editar e a mensagem do 400 | §7.1 e §7.2 |

### D12. Ajustes pedidos ao contrato

- **A1. Texto do 400 sem gênero.** No lugar de "A cliente é responsável por esta tarefa ou por um item dela. Escolha a visibilidade Cliente ou Compartilhada.", usar: **"Com Cliente entre os responsáveis da tarefa ou de um item, a visibilidade precisa ser Cliente ou Compartilhada."**
- Fora isso, o contrato do §7 atende a tela.

### D13. Propostas (precisam de ok do humano; não entram neste card sem aprovação)

1. **"Mais detalhes" recolhido no formulário.** Problema: Serviço, Descrição e Checklist ocupam meia tela no celular, abaixo do caminho curto. Proposta: os três ficam num bloco recolhido "Mais detalhes", aberto na edição quando já têm conteúdo. Impacto: médio (modal mais curto no celular). Esforço: P. É padrão de tela novo (bloco recolhível dentro de modal): **precisa de ok do humano.**
2. **Rótulo sem gênero para a titular.** Problema: "Dona da conta" presume o gênero de quem assina (a marca pede linguagem inclusiva). Proposta: usar o primeiro nome da titular no botão (ex.: "Marina"), com "Titular da conta" quando não houver nome. Impacto: baixo-médio (vale para todo o app). Esforço: P (a área da conta precisaria trazer o nome da titular). Muda o vocabulário do produto: **precisa de ok do humano.**
3. **Nova tarefa ao alcance do polegar no celular.** Problema: no celular, "Nova tarefa" fica no topo, e o manual pede as ações principais na metade de baixo. Proposta: a P8 do mapa de design (botão Criar flutuante, com Evento, Tarefa e Pagamento). Impacto: alto. Esforço: M. Componente novo: **precisa de ok do humano.**

## 10. Critérios de aceite

1. `POST /api/v1/eventos/{id}/tarefas` com `responsaveis: [{ papel: "Cliente" }]` e `visibilidade: "SoEu"` responde 400 com a mensagem do §7.1 e não grava nada.
2. O mesmo pedido com `visibilidade: "Cliente"` ou `"Compartilhada"` responde 200.
3. `PUT /api/v1/tarefas/{id}` que só põe "Cliente" como responsável de um item da checklist, numa tarefa "Só eu", responde 400.
4. `PUT` sem `visibilidade` (nulo) numa tarefa já "Cliente", tirando a cliente dos responsáveis, responde 200. A visibilidade continua "Cliente".
5. Aplicar um modelo com uma tarefa de responsável Cliente e visibilidade "Só eu" cria a tarefa com visibilidade "Cliente". Adicionar em massa com responsável Cliente faz o mesmo.
6. Salvar um modelo de evento com tarefa de responsável Cliente e "Só eu" responde 400.
7. Depois da migration, nenhuma tarefa nem tarefa de modelo tem a cliente como responsável (da tarefa ou de item) e "Só eu". As outras linhas não mudam.
8. No formulário, tocar em "Cliente" com "Só eu" escolhido troca a visibilidade para "Cliente", mostra o texto de ajuda e deixa "Só eu" desabilitado.
9. O modal abre com o cursor no Título. Criar uma tarefa com título, "Amanhã" e "Cliente" leva 4 cliques. A tarefa sai com a data de amanhã em Brasília, responsável Cliente e visibilidade Cliente.
10. Às 22h30 de 28/11 em Brasília, "Hoje" grava 28/11 e "Amanhã" grava 29/11.
11. Editar uma tarefa com duas assistentes pelo nome abre em "Outra…", com as duas marcadas. Salvar sem mexer mantém as duas.
12. A assistente logada que toca em "Eu" grava ela mesma (`Assistente:<id dela>`). "Dona" grava `Organizer`.
13. Sem assistente ativa na conta, o botão "Assistentes" não aparece. Nenhum botão grava o papel `Equipe`.
14. Em `/tarefas`, "Nova tarefa" aparece no cabeçalho. Com o filtro Evento preenchido, o modal já vem com esse evento. A lista de eventos do modal só tem eventos em andamento (e liberados, para a assistente).
15. No Resumo de um evento com muitas tarefas, rolar a lista mantém "Nova tarefa" visível. Com o evento concluído, o botão não aparece.
16. **Permissão:** a conta B não cria tarefa no evento da conta A (`POST /api/v1/eventos/{idDaA}/tarefas` → 404) e não edita tarefa da conta A (`PUT /api/v1/tarefas/{idDaA}` → 404). O seletor de evento da "Nova tarefa" da conta B não lista eventos da A.

## 11. Riscos

- **Tarefas antigas trocam de visibilidade.** A migration muda dados sem volta. O risco é baixo porque a visibilidade ainda não tem efeito, mas a dona pode ver "Cliente" onde tinha escolhido "Só eu". A nota de versão deve dizer isso.
- **Botões que escondem combinações.** Quem usava Organizador + uma assistente pelo nome agora usa "Outra…". Se o design esconder "Outra…" demais, essa combinação fica difícil.
- **Data de Brasília no navegador.** `hojeEmBrasilia()` depende do `Intl` com fuso. Navegadores atuais têm. Se faltar, o fallback é a data local, e isso vai documentado no código.
- **Formulário compartilhado com o modelo.** As mudanças valem para o editor de modelo (`emModelo`). Os testes precisam cobrir os dois modos.
- **Conflito com a SPEC-074.** As duas mexem em `tarefas.page.ts` (cabeçalho), `evento-tarefas.component.ts` e `TarefaServico.cs` (§12).

## 12. Tarefas

- **ui-ux-design**
  - Preencher a §9: fileiras de prazo e de responsável (rótulos, estados, celular), texto e trava da visibilidade, ordem dos campos e se há "Mais detalhes".
  - Campo Evento no modal aberto em `/tarefas`.
  - Cabeçalho fixo do Resumo.
  - Cabeçalho de `/tarefas` junto com os atalhos de período da SPEC-074, num desenho só.
  - Confirmar os textos do §7.
- **dev-backend**
  - Regra do §5.1 no estado final em `TarefaServico.CriarAsync` e `AtualizarAsync`, e na validação de `ModeloServico`.
  - Ajuste para "Cliente" em `ModeloImportacaoServico` (aplicar modelo e em massa).
  - `membroId` em `/api/v1/conta/area`.
  - Migration de dados (§6) e `deploy/schema.sql` regerado.
  - Testes de integração: critérios 1 a 7, 12 e 16, incluindo isolamento de contas (`IsolamentoContasTests`) e assistente em evento não liberado.
- **dev-frontend**
  - Telas da §8.
  - `hojeEmBrasilia()` com teste de virada de dia.
  - Mapeamento botão ↔ responsáveis em `responsaveis.ts`, com teste de ida e volta, inclusive "Outra…".
  - Testes de componente do formulário nos dois modos (evento e modelo) e do botão em `/tarefas`.
- **qa**
  - Contar os cliques do §5.3 na tela pronta.
  - Rodar os critérios 8 a 15 como dona e como assistente.
  - Testar perto da meia-noite de Brasília.
  - Tentar burlar a regra pela API (pedido direto com Cliente + "Só eu", e item da checklist com Cliente).
  - Conferir uma base com tarefas antigas depois da migration.

## 13. Perguntas em aberto

1. **Qual a diferença entre as visibilidades "Cliente" e "Compartilhada"?** Nenhuma spec nem o código definem. As duas só entram no link do cliente, que ainda não mostra tarefas. Esta spec usa "Cliente" no ajuste automático e aceita as duas na validação, então não fica bloqueada. A resposta decide se o ajuste deveria ser "Compartilhada" quando há outros responsáveis além da cliente (botão "Eu e cliente").
