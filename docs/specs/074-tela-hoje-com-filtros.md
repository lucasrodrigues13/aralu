# 074. Tela Hoje: cada cartão abre a lista já filtrada pelo que ele conta

**Status: aprovada para implementação (29/11/2026).** Fonte: card #84 do Trello. Revisa a [SPEC-007](007-dashboards.md) §6.3 (destino dos cartões) e a [SPEC-003](003-tarefas-do-evento.md) §6.7 (lista de todos os eventos). Não muda a lista do Resumo do evento ([SPEC-051](051-resumo-do-evento-com-tarefas.md)).

> **Contrato fechado pelo staff em 29/11/2026**, depois da seção Design. Vale o contrato desta spec com os ajustes abaixo. Propostas da seção Design marcadas "precisa de ok do humano" não entram.
>
> - A1: a lista de pagamentos a fornecedores dos próximos 7 dias vem dentro de `GET /api/v1/hoje`, da mesma consulta que conta o cartão. A rota nova `GET /api/v1/pagamentos-fornecedores` sai do contrato.
> - A2: sai o `filtro=pagar-fornecedores` da Gestão Financeira. O bloco "Pagar a fornecedores" fica na própria tela Hoje.
> - Período: de hoje até hoje + 7, os dois dias incluídos, sem as atrasadas (decisão do dono). Parcela de fornecedor vencida continua fora do cartão até o dono decidir.
> - Merge depois do #90 (SPEC-075): a branch é atualizada com a staging antes do código.
> - Decisão do dono (30/11/2026): parcela de fornecedor vencida e não paga **fica fora** do cartão "Próximos 7 dias" e do bloco "Pagar a fornecedores" da Hoje. Ela aparece **só em Atrasadas**.
> - Contrato (staff): `GET /api/v1/hoje` ganha `pagamentosFornecedoresAtrasados`, com o mesmo formato dos itens de `pagamentosFornecedores` (evento, fornecedor, vencimento, parcela, valor) mais o total. Só parcelas não pagas com vencimento antes de hoje (Brasília), de eventos da conta. Vem `null` para quem não vê o financeiro. Sem rota nova.
> - Tela: em `/tarefas?periodo=atrasadas`, acima da lista de tarefas, o bloco "Pagamentos a fornecedores atrasados" com essas parcelas. Some quando a lista vem vazia ou `null`. Os outros períodos não mostram o bloco.


## 1. Identificador e nome

SPEC-074. Tela Hoje com cartões que abrem a lista filtrada, regra única de "Próximos 7 dias" e atalhos de período na lista de Tarefas.

## 2. Objetivo

Quem toca num número da Hoje tem que ver exatamente aquelas coisas na tela seguinte. Hoje isso não acontece:

| Cartão (`hoje.page.ts`) | O que o número conta hoje (`HojeServico.ObterAsync`) | Para onde leva hoje |
|---|---|---|
| Tarefas para hoje | Tarefas não concluídas com `Prazo == hoje`, de eventos em andamento | `/tarefas`, sem filtro |
| Tarefas atrasadas | `HojeRegras.Atrasada`: não concluída e (situação `Atrasada` ou `Prazo < hoje`), de eventos em andamento | `/tarefas?filtro=atrasadas` |
| Tarefas da semana | Não concluídas com prazo de hoje a hoje + 6, de eventos em andamento. Conta de novo as que têm situação `Atrasada` manual | `/tarefas`, sem filtro |
| Cobranças a fazer | Parcelas com saldo de contratos com clientes não cancelados, vencidas ou até hoje + 7 | `/gestao-financeira?filtro=cobrancas` |
| Respostas de convidados | Convidados com `SituacaoConvidado.Pendente` nos eventos em andamento | `/eventos`, sem filtro |
| Pagar a fornecedores | Parcelas `Pendente` de fornecedor contratado, vencimento de hoje a hoje + 6, eventos em andamento | `/eventos`, sem filtro |

Até o cartão "Tarefas atrasadas", que já filtra, mostra outro conjunto. A lista `/tarefas` traz tarefas de **todos** os eventos, inclusive concluídos e cancelados. E o filtro roda no navegador (`atrasada()` em `tarefas.page.ts`), com a data do computador, não a de Brasília.

## 3. Fora do escopo

- Lista de tarefas do Resumo do evento (`evento-tarefas.component.ts`): não ganha atalhos nem filtro novo. Só passa a ler o campo `atrasada` da API (§5.5).
- Regra de "Cobranças a fazer": continua igual (já usa até hoje + 7 e já filtra a Gestão Financeira).
- Marcar pagamento de fornecedor na lista nova: continua no Dinheiro do evento (SPEC-043).
- Tarefas do funil (`/tarefas-funil`) e "Retornos do funil".
- Lista global de convidados: não existe e não será criada. A lista filtrada é a de eventos (§5.6).
- Resumo do dia por e-mail (RF-104): ainda não existe; quando existir, usa as mesmas regras.

## 4. Atores e permissões

| Ator | Pode |
|---|---|
| Organizer (dona) | Ver a Hoje, os cartões e todas as listas filtradas da própria conta. |
| Assistant | O mesmo, só com os eventos liberados para ela (`EscopoAssistente.LiberadosAsync`). Sem "pode ver o financeiro", não vê "Cobranças a fazer" nem "Pagar a fornecedores" e a API da lista de pagamentos responde 403. Sem o módulo Tarefas ou Eventos no grupo, a rota da tela continua barrada pelo `moduloGuard`. |
| Outra conta | Não vê nada. Os números e as listas filtram pela conta do token. |

## 5. Comportamento

### 5.1. Regra única dos períodos de tarefa

Vale para os cartões, a saudação e a lista. "Hoje" é `Relogio.Hoje`, a data em Brasília (`HorarioBrasil`). Às 22h30 de 28/11 em Brasília (01h30 UTC de 29/11), hoje ainda é 28/11.

Entram só tarefas **não concluídas**, de **eventos em andamento** e, para a Assistant, de eventos liberados. Tarefa sem prazo não entra em nenhum período. Tarefa relativa de evento sem data também não, porque o `Prazo` dela é nulo.

| Período | Regra | Exemplo com hoje = sábado 28/11/2026 |
|---|---|---|
| **Atrasadas** | Situação `Atrasada` (manual) **ou** prazo antes de hoje. É a `HojeRegras.Atrasada` atual. | Prazo 27/11 ou antes; ou marcada como Atrasada, com qualquer prazo |
| **Hoje** | Prazo igual a hoje **e não atrasada**. | Prazo 28/11, situação Pendente ou Em andamento |
| **Próximos 7 dias** | Prazo de hoje até hoje + 7, **incluindo os dois dias**, **e não atrasada**. | Prazo de 28/11 a 05/12, os dois inclusive |

Decisões:

1. **"7 dias" inclui hoje e inclui o 7º dia** (hoje + 7). É a leitura literal da decisão do dono ("de hoje até daqui a 7 dias"). É também a janela que a "Cobranças a fazer" já usa (`CobrancasAsync(contaId, hoje.AddDays(7))`). Assim "próximos 7 dias" quer dizer a mesma coisa em todos os cartões.
2. **Atrasada não entra em "Hoje" nem em "Próximos 7 dias".** Ela tem cartão próprio. Hoje uma tarefa marcada como Atrasada com prazo no futuro conta nos dois cartões. Com a regra nova, cada tarefa conta num só entre Atrasadas e 7 dias.
3. **"Hoje" fica dentro de "Próximos 7 dias".** Uma tarefa de prazo hoje conta nos dois cartões. É de propósito: o cartão de 7 dias diz "de hoje até…".
4. A saudação "N tarefas pedem você hoje" (`fraseHoje`) usa o número do período Hoje. Uma tarefa marcada Atrasada com prazo hoje deixa de contar na saudação e passa a contar só em Atrasadas.

### 5.2. Uma fonte de verdade no backend

1. Criar em `Project.Application` uma regra só para os três períodos. Exemplo: enum `PeriodoTarefa { Hoje, ProximosSeteDias, Atrasadas }` e `RegrasPeriodoTarefa.Pertence(situacao, prazo, periodo, hoje)`, ao lado de `HojeRegras` (`HojeServico.cs`). `HojeRegras.Atrasada` e `HojeRegras.PedeHoje` passam a chamar essa regra.
2. O escopo também é um só: eventos em andamento da conta, filtrados pelos liberados da Assistant. Hoje esse escopo está em `HojeServico.ObterAsync` (`EventosEmAndamentoAsync` mais `eventosLiberados`). Ele passa a valer também para a lista com período.
3. Os três números de tarefa da Hoje e `GET /api/v1/tarefas?periodo=` usam a mesma regra e o mesmo escopo. O teste de integração garante que o número do cartão é igual ao tamanho da lista, para cada período (§10).
4. O fim da janela (hoje + 7) também vem de uma função só. A Hoje usa essa função em tarefas, pagamentos e cobranças.

### 5.3. Cartões da Hoje (`src/frontend/src/app/pages/hoje/hoje.page.ts`)

| Cartão | Número | Destino novo |
|---|---|---|
| Tarefas para hoje | período Hoje | `/tarefas?periodo=hoje` |
| Tarefas atrasadas | período Atrasadas | `/tarefas?periodo=atrasadas` |
| Tarefas dos próximos 7 dias (era "Tarefas da semana") | período Próximos 7 dias | `/tarefas?periodo=7-dias` |
| Cobranças a fazer | sem mudança | sem mudança: `/gestao-financeira?filtro=cobrancas` |
| Respostas de convidados | sem mudança na regra | `/eventos?situacao=EmAndamento&respostas=pendentes` |
| Pagar a fornecedores | parcelas pendentes de fornecedor contratado, vencimento de hoje até hoje + 7 | `/gestao-financeira?filtro=pagar-fornecedores` |

- O cartão de 7 dias e o de pagamentos mostram a regra por escrito, por exemplo "Próximos 7 dias · até sáb, 05/12". A data vem da API (`ateSeteDias`, §7.1). A tela não calcula a data.
- O texto "nesta semana" do cartão de pagamentos sai.
- O link do cartão vai com o período na URL. Voltar do navegador volta para a Hoje.

### 5.4. Lista de Tarefas (`src/frontend/src/app/pages/tarefas/tarefas.page.ts`)

1. **Atalhos de período no topo**, acima dos filtros: **Todas · Hoje · 7 dias · Atrasadas**, com escolha única. A opção marcada vem do `?periodo=` da URL. Trocar o atalho grava na URL (`replaceUrl`, como o `mudarFiltro` da Gestão Financeira) e recarrega a lista.
2. Com um período escolhido, a lista vem da API já filtrada (`GET /api/v1/tarefas?periodo=`). A tela não recalcula o período. Os outros filtros (situação, evento, responsável, serviço, prazo de/até, tag) se aplicam por cima, no navegador, como hoje.
3. Com um período escolhido, uma linha explica: "Só tarefas não concluídas de eventos em andamento." Assim fica claro por que somem as tarefas de eventos concluídos.
4. "Todas" volta ao comportamento atual: todas as tarefas da conta, de todos os eventos.
5. O endereço antigo `?filtro=atrasadas` continua valendo e abre o atalho **Atrasadas**. O aviso "Mostrando só as tarefas atrasadas" com "Ver todas" sai: o atalho faz esse papel.
6. `?periodo=` com valor desconhecido abre em **Todas**, sem erro na tela. A API recusa o valor (§7.2), e a tela não chega a enviá-lo.
7. **Quadro por dia**: cada cartão de tarefa mostra o título, o **nome do evento** (`tarefa.evento`) e a etiqueta **Atrasada** quando `tarefa.atrasada` for verdadeiro. O clique continua abrindo a leitura.
8. A função local `atrasada()` de `tarefas.page.ts` sai. A tela usa o campo `atrasada` da API.

### 5.5. Campo `atrasada` na tarefa

`TarefaLeitura` (`TarefaServico.cs`) ganha `Atrasada` (bool), calculado no `Ler` com a mesma regra do §5.1 e a data de Brasília. O campo vem em todas as leituras de tarefa. Em `evento-tarefas.component.ts`, a função `atrasada()` passa a ler esse campo. O resto do componente não muda.

### 5.6. Respostas de convidados → lista de eventos filtrada

1. O número continua igual: soma dos convidados com situação `Pendente` nos eventos em andamento (e liberados).
2. `GET /api/v1/eventos` aceita `respostas=pendentes`: só eventos com ao menos um convidado pendente. Todo item da lista ganha `convidadosSemResposta`, contado com o mesmo `SituacaoConvidado.Pendente` de `DadosHojeEf.ConvidadosAsync`.
3. Em `src/frontend/src/app/pages/eventos/eventos.page.ts`, com `?respostas=pendentes`:
   - um aviso no topo: "Eventos com convidados sem resposta: N", com "Ver todos";
   - a coluna "Sem resposta" (`convidadosSemResposta`), com link para `/eventos/{id}/convidados?situacao=Pendente`. A tela de convidados já lê `?situacao=` (`convidados.page.ts`).
4. A soma da coluna "Sem resposta" na aba Em andamento é igual ao número do cartão.
5. O filtro vale junto com a aba e os outros filtros da tela. O link da Hoje sempre manda `situacao=EmAndamento`.

### 5.7. Pagar a fornecedores → lista nova na Gestão Financeira

Hoje não existe uma lista de parcelas de fornecedor de vários eventos. Ela só existe por evento, no Dinheiro (SPEC-043). Por isso é preciso uma consulta nova.

1. Criar em `Project.Application` um serviço só para "parcelas a pagar a fornecedores no período". A regra é a de `DadosHojeEf.PagamentosPendentesAsync`: parcela `Pendente`, contrato de vínculo com etapa `Contratado`, evento em andamento e liberado. A janela vai de hoje até hoje + 7, os dois inclusive. A Hoje passa a usar esse serviço para `pagamentosSemana` e `valorPagamentosSemana` (contagem e soma da mesma lista).
2. `GET /api/v1/pagamentos-fornecedores?periodo=7-dias` devolve essa lista (§7.3).
3. Em `src/frontend/src/app/pages/gestao-financeira/gestao-financeira.page.ts`, `?filtro=pagar-fornecedores` mostra o bloco **Pagar a fornecedores (próximos 7 dias)**. É uma tabela com evento, serviço e fornecedor, parcela, vencimento e valor, e no rodapé o total e a quantidade. Cada linha leva a `/eventos/{id}/dinheiro`. A lista de contratos com clientes fica abaixo, sem filtro.
4. `filtroDaUrl` aceita o valor novo. O seletor de situação da tela não ganha a opção: o bloco é de outra coisa (fornecedor, não cliente). O design decide onde ele fica (§9).
5. Parcela vencida e não paga **não entra**, como hoje. Ver pergunta 1 (§13).

## 6. Dados e migrations

**Sem migration.** Nenhuma coluna nova. `Atrasada`, `convidadosSemResposta`, `ateSeteDias` e a lista de pagamentos são calculados na consulta. `deploy/schema.sql` não muda.

## 7. Contrato de API

> **Provisório até a seção Design.** Nomes de campo e textos podem mudar com o design. A regra (§5.1) e a fonte única (§5.2) não mudam.

Erros seguem o padrão atual: `{ codigo, mensagem }`, com `Codigos.Validacao` → 400, `Codigos.Indisponivel` → 404 e `Codigos.Proibido` → 403. Sem token, 401.

### 7.1. `GET /api/v1/hoje` (existente, `DinheiroEndpoints.cs`)

- Quem acessa: papéis da equipe (Organizer e Assistant), como hoje.
- Response, mudanças:
  - `tarefasHoje`: período Hoje (§5.1), sem as atrasadas.
  - `tarefasSemana`: período Próximos 7 dias (o nome do campo fica, para não quebrar quem lê).
  - `pagamentosSemana` / `valorPagamentosSemana`: janela de hoje até hoje + 7.
  - **novo** `ateSeteDias` (`"2026-12-05"`): último dia da janela, para o texto dos cartões.
- Erros: 401 sem token.

### 7.2. `GET /api/v1/tarefas` (existente, `NegocioEndpoints.Tarefas`)

- Quem acessa: como hoje (`Papeis.ComAcesso`, `EscopoAssistente`). A lista só traz eventos liberados.
- Query **nova e opcional**: `periodo` = `hoje` | `7-dias` | `atrasadas`. Sem o parâmetro, a lista é a de hoje (todas as tarefas da conta).
- Validação no backend: `periodo` fora desses três valores (maiúsculas e minúsculas contam como iguais) → **400** `{ codigo: Codigos.Validacao, mensagem: "Período inválido. Use hoje, 7-dias ou atrasadas." }`. Não usar `EnumOuNulo`, que ignora valor errado em silêncio.
- Response: `TarefaLeitura[]`, igual a hoje, mais o campo **novo** `atrasada` (bool) em cada item. Esse campo vem também em `GET /api/v1/eventos/{id}/tarefas` e nas respostas de criar e editar.

### 7.3. `GET /api/v1/pagamentos-fornecedores` (novo)

- Fica em `DinheiroEndpoints.Mapear`, no grupo com `EquipeEndpoints.PoliticaFinanceiro` e `EscopoAssistente.Filtro`. Filtra os eventos liberados da Assistant restrita.
- Quem acessa: Organizer; Assistant com "pode ver o financeiro". Sem financeiro → **403**.
- Query: `periodo` obrigatório. Único valor aceito: `7-dias`. Faltando ou outro valor → **400** `"Período inválido. Use 7-dias."`.
- Response 200:

```json
{
  "de": "2026-11-28",
  "ate": "2026-12-05",
  "quantidade": 2,
  "total": 3500.00,
  "parcelas": [
    { "eventoId": "…", "evento": "Casamento A & B", "servico": "Buffet", "fornecedor": "Buffet X",
      "parcela": "Parcela 2", "vencimento": "2026-12-01", "valor": 2000.00 }
  ]
}
```

- Ordem: vencimento, depois evento.
- Lista vazia → 200 com `parcelas: []`.

### 7.4. `GET /api/v1/eventos` (existente, `NegocioEndpoints.Eventos`)

- Quem acessa: como hoje.
- Query **nova e opcional**: `respostas` = `pendentes`. Outro valor → **400** `"Filtro de respostas inválido. Use pendentes."`.
- Response: `EventoResumo[]` com o campo **novo** `convidadosSemResposta` (int) em todos os itens, com ou sem o filtro.

### 7.5. Privacidade

- As URLs só levam período, situação e ids. Nenhum nome, e-mail ou telefone vai na URL.
- Os logs não registram a lista devolvida nem o nome de fornecedor, evento ou convidado.

## 8. Telas

| Tela | Arquivo | O que muda |
|---|---|---|
| Hoje | `src/frontend/src/app/pages/hoje/hoje.page.ts` | Destinos dos cartões (§5.3). Título "Tarefas dos próximos 7 dias" e texto da janela nos cartões de 7 dias e de pagamentos. A interface `Hoje` ganha `ateSeteDias`. |
| Tarefas | `src/frontend/src/app/pages/tarefas/tarefas.page.ts` | Atalhos de período, `?periodo=` na URL, linha explicativa, sai o aviso de atrasadas, evento e etiqueta Atrasada no Quadro por dia, `atrasada` vindo da API. |
| Tarefas do evento (Resumo) | `src/frontend/src/app/pages/tarefas/evento-tarefas.component.ts` | Só a função `atrasada()` passa a ler o campo da API. |
| Eventos | `src/frontend/src/app/pages/eventos/eventos.page.ts` | `?respostas=pendentes`: aviso, coluna "Sem resposta" com link para os convidados pendentes. |
| Gestão Financeira | `src/frontend/src/app/pages/gestao-financeira/gestao-financeira.page.ts` | `?filtro=pagar-fornecedores`: bloco "Pagar a fornecedores". |
| Cliente da API | `src/frontend/src/app/core/negocio.client.ts` | `tarefas(periodo?)`, `eventos({ respostas })`, `pagamentosFornecedores(periodo)`; tipos `Tarefa.atrasada` e `EventoResumo.convidadosSemResposta`. |

## 9. Design (ui-ux-design)

28/11/2026. Fontes: `docs/design-system.md` (v5), `docs/marca/regras-de-design.md` e o código de `hoje.page.ts`, `tarefas.page.ts`, `eventos.page.ts` e `gestao-financeira.page.ts`. Regra do dono: de hoje até hoje + 7, nunca semana fechada; o texto é sempre "Próximos 7 dias". Nenhum token, componente ou padrão novo. **O cabeçalho de `/tarefas` (D1) é um desenho só, igual na SPEC-075 (#90), §9 D1.**

### D1. Cabeçalho de `/tarefas` (desenho único com a SPEC-075)

Segue a página de lista (design-system 5.1): o cabeçalho do cartão (`div.p-6`) fica só com título e subtítulo; atalhos de período e "Nova tarefa" vão na `div.barra-lista`, que já é fixa no topo ao rolar. Os filtros detalhados e a escolha da visão ficam abaixo, como hoje.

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

- **Atalhos de período** (esta spec): `mat-button-toggle-group` (design-system 5.4), `aria-label="Período"`, dentro de `div.barra-lista-filtros`. Ordem: **Todas · Atrasadas · Hoje · Próximos 7 dias**: o padrão primeiro, depois a ordem do tempo. Abaixo de 600px "Próximos 7 dias" encurta para "7 dias", com `aria-label="Próximos 7 dias"` no botão.
- Valores na URL: `?periodo=atrasadas`, `hoje`, `7-dias`; "Todas" tira o parâmetro. `?filtro=atrasadas` abre em Atrasadas.
- **Nova tarefa** (SPEC-075): `mat-flat-button` com ícone `add`, em `div.barra-lista-acoes`. É o único botão principal da tela.
- **Linha de explicação**, só com um período escolhido: `p.text-sm.text-muted.m-0.w-full` "Só tarefas não concluídas de eventos em andamento."
- O alerta "Mostrando só as tarefas atrasadas" com "Ver todas" sai.
- Os dois `mat-button-toggle-group` da tela (Período em cima, Visão embaixo) ficam em linhas diferentes e com `aria-label` próprios.
- **Celular (< 600px):** a barra quebra em 2 linhas: os atalhos na 1ª, "Nova tarefa" na 2ª, à direita. Os 4 atalhos com "7 dias" cabem em 360px.
- **Estados da lista com período:** "Carregando…" até a 1ª resposta; sem tarefas no período, `app-estado` com título "Nenhuma tarefa neste período" e texto por período: Atrasadas "Nenhuma tarefa atrasada nos eventos em andamento."; Hoje "Nada vence hoje nos eventos em andamento."; Próximos 7 dias "Nada vence até {sáb., 05/12} nos eventos em andamento." Com filtros por cima e nada sobrando: o "Nada encontrado" de hoje.

### D2. Cartões da Hoje

Mesmo cartão de número de destaque (design-system 5.7), mesmas cores e ícones de hoje. Muda o título, a linha de apoio (`span.block.text-xs.mt-1`, na cor do cartão) e o destino.

| Cartão | Título | Linha de apoio | Destino |
|---|---|---|---|
| Hoje | Tarefas para hoje | — | `/tarefas?periodo=hoje` |
| Atrasadas | Tarefas atrasadas | — | `/tarefas?periodo=atrasadas` |
| 7 dias | **Tarefas dos próximos 7 dias** | **"até sáb., 05/12"** | `/tarefas?periodo=7-dias` |
| Cobranças | Cobranças a fazer | "atrasadas e próximos 7 dias" (como hoje) | como hoje |
| Convidados | Respostas de convidados | como hoje | `/eventos?situacao=EmAndamento&respostas=pendentes` |
| Pagamentos | Pagar a fornecedores | **"R$ 3.500,00 até sáb., 05/12"** (sai "nesta semana") | bloco "Pagar a fornecedores" na própria Hoje (D5) |

- A data vem de `ateSeteDias` e é escrita no formato da marca para a interface: dia da semana abreviado com ponto e dd/mm ("sáb., 05/12"; regras-de-design §7.9).
- Nenhum cartão usa "semana".

### D3. Quadro por dia

Cada `button.cartao` passa a ter até 3 linhas, uma informação por linha (o manual pede no máximo uma etiqueta por linha):

```
┌──────────────────────────┐
│ Confirmar buffet         │  título (como hoje)
│ Casamento Ana e Bia      │  span.block.text-xs.text-muted
│ [Atrasada]               │  STATUS.erro, só com tarefa.atrasada
└──────────────────────────┘
```

- O texto do botão já forma a frase que o leitor de tela lê: "Confirmar buffet, Casamento Ana e Bia, Atrasada".
- O clique continua abrindo a leitura.

### D4. Eventos com `?respostas=pendentes`

- **Alerta** no topo do `mat-card-content` (design-system 5.8): `div.flex.items-center.gap-3.rounded.p-4.mb-6.bg-light-info.text-info`, `role="status"`, ícone `how_to_reg`, texto **"Mostrando 3 eventos com 42 convidados sem resposta."** e o `mat-stroked-button` **"Ver todos os eventos"** (tira o filtro, fica na aba Em andamento).
- **Coluna "Sem resposta"**, só com o filtro (sem ele, a tabela fica como está). Fica logo antes da Situação. Valor alinhado à direita (`text-end!`), com link `a[routerLink]` para `/eventos/{id}/convidados?situacao=Pendente`; texto do link: o número ("12"), com `aria-label="12 convidados sem resposta"`.
- **Vazio com o filtro:** `app-estado` com ícone `how_to_reg`, título "Nenhum convidado sem resposta" e texto "Todos os convidados dos eventos em andamento já responderam."
- **Celular:** a coluna é curta (número) e cabe; o alerta quebra o botão para a linha de baixo.

### D5. "Pagar a fornecedores": bloco na própria Hoje, não na Gestão Financeira

**Decisão de lugar.** A Gestão Financeira passa a dizer, no #87, "O que seus clientes pagam à assessoria. Pagamentos a fornecedores ficam na aba Financeiro de cada evento." Pôr ali um bloco de fornecedores desmente a frase e mistura dinheiro que entra com dinheiro que sai (o risco "Gestão Financeira com dois assuntos" do §11). A Hoje já tem o cartão-tabela "Cobranças a fazer" para o dinheiro que entra; o de fornecedores fica ao lado dele, no mesmo formato.

```
┌ Próximo evento (lg:4) ┐ ┌ Cobranças a fazer (lg:8) ──────────────────┐
└───────────────────────┘ └────────────────────────────────────────────┘
┌ Pagar a fornecedores (col-span-12) ────────────────────────────────────┐
│ Parcelas a fornecedores que vencem de hoje até sáb., 05/12.            │
│ Marque como pago no Financeiro do evento.                              │
│ Evento                     │ Vencimento          │            Valor    │
│ Casamento Ana e Bia        │ ter., 01/12         │      R$ 2.000,00    │
│ Buffet X · Buffet          │ Parcela 2           │                     │
│ Total · 2 parcelas                                     R$ 3.500,00     │
└────────────────────────────────────────────────────────────────────────┘
```

- Cartão `mat-card.cardWithShadow` com `id="pagar-fornecedores"`, título `mat-card-title` "Pagar a fornecedores" e o subtítulo acima. Só para quem vê o financeiro.
- `table.tabela` com 3 colunas, iguais no computador e no celular: **Evento** (nome com link para `/eventos/{id}/dinheiro`; abaixo, `span.block.text-xs.text-muted` "{fornecedor} · {serviço}"), **Vencimento** (data; abaixo, a parcela), **Valor** (`.valor`, à direita). Última linha: "Total · N parcelas" e a soma, em `font-semibold`.
- **Vazio:** `app-estado` com título "Nenhum pagamento a fornecedor" e texto "Considera de hoje até sáb., 05/12." (o mesmo formato do vazio de Cobranças).
- **O cartão "Pagar a fornecedores" do topo** leva a `/hoje#pagar-fornecedores`: rola até o bloco (`scrollIntoView`, sem animação com "reduzir movimento" ligado) e põe o foco no título do bloco (`tabindex="-1"`), para o leitor de tela e o teclado chegarem lá.
- **Número = lista:** com a lista na mesma resposta da Hoje (Ajuste A1), o número do cartão e as linhas do bloco vêm da mesma consulta.

### D6. Celular (< 960px)

- Cartões da Hoje: grade de 2 colunas (como hoje). "até sáb., 05/12" cabe numa linha.
- `/tarefas`: ver D1.
- Bloco de fornecedores: 3 colunas, cabe a 360px; nome longo quebra.
- Eventos: ver D4.

### D7. Acessibilidade

- `aria-label` nos grupos de atalhos ("Período", "Visão").
- Cartões da Hoje: o link tem como nome o título e o número; a linha "até sáb., 05/12" entra no nome também.
- O alerta de Eventos usa `role="status"`; o estado nunca só por cor (etiqueta "Atrasada" com a palavra).
- Foco no título do bloco ao vir do cartão (D5).
- Contraste: os cartões `bg-light-*` e a etiqueta `STATUS.erro` usam as cores atuais, que falham AA no claro (mapa de design, P2; Proposta 1 do #94). Este card não piora.

### D8. O que a tela precisa da API

| Tela | Dado | Rota |
|---|---|---|
| Hoje | `tarefasHoje`, `tarefasAtrasadas`, `tarefasSemana`, `ateSeteDias`, `pagamentosSemana`, `valorPagamentosSemana` e a lista de parcelas (A1) | `GET /api/v1/hoje` |
| Tarefas | lista por período e `atrasada`; `evento` no item (para o Quadro por dia) | `GET /api/v1/tarefas?periodo=` |
| Eventos | `convidadosSemResposta`; filtro `respostas=pendentes` | `GET /api/v1/eventos` |

### D9. Ajustes pedidos ao contrato

- **A1. A lista de pagamentos vem no `GET /api/v1/hoje`.** No lugar do `GET /api/v1/pagamentos-fornecedores` (§7.3), a Hoje ganha `pagamentosFornecedores: { quantidade, total, parcelas: [...] }` (mesmos campos do §7.3), só para quem vê o financeiro, como `cobrancas`. Motivos: a tela não tem mais o bloco na Gestão Financeira (D5), o número e a lista saem da mesma consulta e é uma chamada a menos. Se o contrato mantiver a rota separada, o desenho funciona igual; só a garantia "número = lista" passa a depender do teste.
- **A2. `filtro=pagar-fornecedores` na Gestão Financeira não é mais preciso** (§5.7 itens 3 e 4).
- **A3. Mensagem do 400 de período no tom da tela:** "Período inválido. Use hoje, 7-dias ou atrasadas." serve; a tela nunca a mostra, porque não envia valor desconhecido.

### D10. Propostas (precisam de ok do humano; não entram neste card sem aprovação)

1. **Cor dos cartões "Pagar a fornecedores" e "Respostas de convidados".** Problema: "Pagar a fornecedores" usa a cor de sucesso (verde) para algo que ainda vai ser pago, e "Respostas de convidados" usa o dourado (`secondary`), que a marca reserva para o logo e o "Tudo em dia". Proposta: os dois em `bg-light-primary` / `text-primary`, já que nenhum é estado. Impacto: médio (cor de estado só para estado). Esforço: P. Muda o uso de cor do painel: **precisa de ok do humano.**
2. **Contagem nos atalhos de período.** Proposta: "Atrasadas 2 · Hoje 1 · Próximos 7 dias 5" nos próprios atalhos, com os números da Hoje. Impacto: médio (a pessoa vê onde clicar). Esforço: P a M (a lista de tarefas precisaria dos números ou chamaria a Hoje). **Precisa de ok do humano.**

### D11. Bloco "Pagamentos a fornecedores atrasados" em `/tarefas?periodo=atrasadas` (nota de design, 30/11/2026)

Decisão do dono (bloco do topo desta spec). Reaproveita o bloco "Pagar a fornecedores" da Hoje (D5); nenhum token, componente ou padrão novo.

- **Onde:** dentro do `mat-card-content` de `/tarefas`, logo abaixo da `barra-lista` e da linha "Só tarefas não concluídas de eventos em andamento.", antes dos filtros detalhados. Os filtros (Situação, Evento, Responsável…) e a escolha de visão não se aplicam ao bloco; por isso ele fica acima deles.
- **Forma:** cartão interno do design-system 5.1 (`mat-card.border!.border-border!.shadow-none!.mb-6`), com `div.p-4` contendo o título `h2.text-base.font-semibold.m-0` **"Pagamentos a fornecedores atrasados"** e o subtítulo `p.text-sm.text-muted.m-0.mt-1` **"Parcelas vencidas e não pagas. Marque como pago no Financeiro do evento."**
- **Tabela:** `table.tabela` com as mesmas 3 colunas do D5: **Evento** (nome com link para `/eventos/{id}/dinheiro`; abaixo, `span.block.text-xs.text-muted` "{fornecedor} · {serviço}"), **Vencimento** (data no formato do D5, "ter., 24/11"; abaixo, `span.block.text-xs.text-muted` com a parcela) e **Valor** (`.valor`, à direita). Última linha "Total · N parcelas" e a soma, em `font-semibold`. Ordem: da mais antiga para a mais nova, como vem da API.
- **Sem etiqueta "Atrasada" por linha:** o título do bloco já diz isso, e o manual pede no máximo uma etiqueta por linha.
- **Estados:** o bloco só aparece depois da resposta, com pelo menos 1 parcela. Lista vazia ou `null` (quem não vê o financeiro): nada aparece, nem estado vazio. Erro na leitura: o bloco não aparece e a lista de tarefas segue normal (sem toast; a tela não é sobre pagamentos).
- **Celular:** as 3 colunas cabem a 360px, como no D6; nome longo quebra.
- **Acessibilidade:** o título é um `h2`, para quem navega por títulos achar o bloco; o link do evento tem o nome do evento como texto.
- **API:** `pagamentosFornecedoresAtrasados` de `GET /api/v1/hoje`, lido só quando o período é Atrasadas.

## 10. Critérios de aceite

Hoje = 28/11/2026 (Brasília) em todos os exemplos.

1. Conta com tarefas não concluídas de eventos em andamento com prazos 27/11, 28/11, 05/12 e 06/12, e uma com situação Atrasada e prazo 01/12. A Hoje mostra: Atrasadas = 2 (27/11 e a marcada), Hoje = 1 (28/11), Próximos 7 dias = 2 (28/11 e 05/12). A tarefa de 06/12 não entra.
2. Tocar em cada um dos três cartões de tarefa abre `/tarefas` com o atalho certo marcado. Sem outro filtro, a lista tem o mesmo número de tarefas do cartão.
3. Tarefa de evento concluído com prazo 28/11 não conta no cartão nem aparece em `/tarefas?periodo=hoje`. Ela aparece em "Todas".
4. Às 22h30 de 28/11 em Brasília (01h30 UTC de 29/11), uma tarefa de prazo 28/11 está em "Hoje", não em "Atrasadas", no cartão e na lista.
5. `GET /api/v1/tarefas?periodo=semana` responde 400 com mensagem. `?periodo=HOJE` responde 200, igual a `hoje`.
6. O cartão de 7 dias mostra a janela por escrito ("até sáb, 05/12"), com a data vinda da API.
7. No Quadro por dia, cada cartão de tarefa mostra o nome do evento. Uma tarefa atrasada mostra a etiqueta "Atrasada".
8. `/tarefas?filtro=atrasadas` abre com o atalho Atrasadas marcado.
9. "Respostas de convidados" abre `/eventos?situacao=EmAndamento&respostas=pendentes`. A soma da coluna "Sem resposta" é igual ao número do cartão. O link da linha abre os convidados do evento já filtrados em Pendente.
10. "Pagar a fornecedores" abre a Gestão Financeira com o bloco de pagamentos. A quantidade e o total do bloco são iguais ao número e ao valor do cartão. Uma parcela com vencimento em 05/12 entra; uma com vencimento em 06/12 ou já paga, não.
11. Assistant restrita a um evento: os números da Hoje e as listas filtradas só trazem tarefas, convidados e parcelas desse evento, e os números batem com as listas.
12. Assistant sem "pode ver o financeiro": `GET /api/v1/pagamentos-fornecedores?periodo=7-dias` responde 403.
13. **Permissão:** a conta B chama `GET /api/v1/tarefas?periodo=hoje`, `GET /api/v1/eventos?respostas=pendentes` e `GET /api/v1/pagamentos-fornecedores?periodo=7-dias`. Não recebe nenhuma tarefa, evento ou parcela da conta A, e a Hoje da conta B não soma nada da conta A.

## 11. Riscos

- **Número que muda sem aviso.** A saudação e "Tarefas para hoje" deixam de contar as tarefas marcadas como Atrasada. O cartão de 7 dias ganha um dia (o 7º) e perde as atrasadas. Pagamentos também ganham um dia. A dona pode estranhar a mudança. O texto da janela nos cartões ajuda.
- **Duas regras de "atrasada" até tudo migrar.** `GruposDePrazo.Classificar`, a carteira da Hoje e o Resumo do evento (`ResumoDoEvento.cs`) têm contas parecidas. Esta spec junta a Hoje, a lista e o campo `atrasada`. O dev confere se o alerta do Resumo usa a mesma regra; se não usar, registra como pendência e não muda o comportamento escondido.
- **Desempenho.** `GET /api/v1/tarefas` lê todas as tarefas da conta e calcula a leitura completa. Com período, o filtro deve ir para a consulta (`ListarTarefasAsync`), não depois de montar tudo.
- **Gestão Financeira com dois assuntos.** Receber de cliente e pagar fornecedor ficam na mesma tela. O design precisa deixar claro que o bloco novo é de fornecedor.
- **Conflito com a SPEC-075.** As duas mexem em `tarefas.page.ts`, `TarefaServico.cs` e `evento-tarefas.component.ts` (§12).

## 12. Tarefas

- **ui-ux-design**
  - Preencher a §9: atalhos de período em `/tarefas`, que dividem o topo com o botão "Nova tarefa" da SPEC-075. Desenhar os dois juntos.
  - Texto dos cartões ("Tarefas dos próximos 7 dias", "até sáb, 05/12").
  - Cartão do Quadro por dia com evento e etiqueta Atrasada.
  - Aviso e coluna "Sem resposta" em Eventos.
  - Lugar e forma do bloco "Pagar a fornecedores" na Gestão Financeira.
  - Fechar os nomes do contrato da §7.
- **dev-backend**
  - Regra e escopo únicos dos períodos (§5.2), usados pela `HojeServico` e por `GET /api/v1/tarefas?periodo=`, com o filtro na consulta.
  - Campo `Atrasada` em `TarefaLeitura`.
  - Janela única de hoje até hoje + 7 para tarefas, pagamentos e cobranças.
  - `respostas=pendentes` e `convidadosSemResposta` em `GET /api/v1/eventos` (`FiltroEventos`, `EventoLinha`, `EventoResumo`, `ListarEventosAsync`).
  - Serviço e endpoint `GET /api/v1/pagamentos-fornecedores`, também usados pela Hoje.
  - Validação 400 dos filtros novos.
  - Testes: unitários em `HojeRegrasTests` (bordas: ontem, hoje, hoje + 7, hoje + 8, Atrasada manual, concluída, sem prazo, virada às 21h UTC). Integração com "número do cartão = tamanho da lista" para cada cartão, Assistant restrita, Assistant sem financeiro e isolamento de contas (`IsolamentoContasTests`).
- **dev-frontend**
  - Telas da §8.
  - `?periodo=` e compatibilidade com `?filtro=atrasadas`.
  - Remover os cálculos de data do navegador nas telas tocadas.
  - Testes de componente para os atalhos, o Quadro por dia (evento e Atrasada) e os links dos cartões da Hoje (`hoje.page.spec.ts`).
- **qa**
  - Rodar os critérios 1 a 13 com dados que tenham tarefas, convidados e parcelas nas bordas da janela.
  - Um teste perto da meia-noite de Brasília.
  - Conferir número = lista em cada cartão, com a dona, com a Assistant restrita e com a Assistant sem financeiro.
  - Tentar valores inválidos nos filtros pela URL e pela API.

## 13. Perguntas em aberto

1. **Parcela de fornecedor vencida e não paga entra em "Pagar a fornecedores"?** Hoje não entra em nenhum cartão da Hoje. "Cobranças a fazer" inclui as atrasadas; pagamentos, não. Esta spec mantém o que o cartão conta hoje (só de hoje até hoje + 7). Incluir as vencidas muda o número e é uma decisão do dono.
