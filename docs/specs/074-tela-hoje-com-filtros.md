# 074. Tela Hoje: cada cartão abre a lista já filtrada pelo que ele conta

**Status: rascunho (28/11/2026).** Fonte: card #84 do Trello. Revisa a [SPEC-007](007-dashboards.md) §6.3 (destino dos cartões) e a [SPEC-003](003-tarefas-do-evento.md) §6.7 (lista de todos os eventos). Não muda a lista do Resumo do evento ([SPEC-051](051-resumo-do-evento-com-tarefas.md)).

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

_A preencher pelo ui-ux-design._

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
