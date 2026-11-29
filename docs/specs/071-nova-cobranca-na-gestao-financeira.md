# 071. Nova cobrança na Gestão Financeira: lançar o contrato e as parcelas do cliente sem passar pelo funil

**Status: rascunho (28/11/2026).** Fonte: card #87 do Trello. Origem: relatório de testes S1, ERR-002 (Alto). Decisão do dono (28/11/2026): "Apresentar opção de criar um novo pagamento/cobrança na gestão financeira do organizador". Mexe na [SPEC-041](041-gestao-financeira.md) (Gestão Financeira) e usa as parcelas da [SPEC-040](040-parcelas-por-documento.md). Não muda o fluxo do funil da [SPEC-022](022-contratos-do-funil.md)/[SPEC-050](050-contrato-do-funil-com-tags.md).

## 1. Identificador e nome

SPEC-071. Nova cobrança na Gestão Financeira: lançar os honorários de um cliente (valor e parcelas) direto na tela, sem oportunidade, orçamento aprovado ou texto de contrato.

## 2. Objetivo

Hoje o registro que a Gestão Financeira lista só nasce no funil. Quem fecha um cliente por fora não tem onde lançar os honorários. A Organizer passa a ter um botão **Nova cobrança** na Gestão Financeira. Ela escolhe o cliente (e, se quiser, o evento), digita o valor e o parcelamento (ex.: 30% de entrada + saldo 10 dias antes do evento). O registro entra na mesma lista, com Cobrar, Recebi e Refazer parcelamento.

### 2.1. O que a Gestão Financeira lista hoje (lido no código)

- A tela (`src/frontend/src/app/pages/gestao-financeira/gestao-financeira.page.ts`) chama `GET /api/v1/contratos-funil` e mostra os `ContratoFunil` não cancelados (tabela `ContratosFunil`), com as parcelas `ParcelaContrato` (tabela `ParcelasContrato`) e os recebimentos `RecebimentoParcela` (tabela `RecebimentosParcela`).
- Vínculos obrigatórios do `ContratoFunil` (`src/backend/Project.Domain/Funil/ContratoFunil.cs`): `OportunidadeId` (FK para `Oportunidade`, cascade ao excluir, em `Mapa.cs`) e `Conteudo` (texto, pode ser vazio no banco). Não tem evento nem cliente próprios: o cliente vem de `Oportunidade.ClienteId` e o evento de `Oportunidade.EventoId` (único por oportunidade).
- `ContratoFunilServico.CriarAsync` exige oportunidade, **orçamento aprovado** (`OrcamentoAprovadoDaOportunidadeAsync`) e dados do contratante completos. `DefinirParcelasAsync` (Refazer parcelamento) tira o total do orçamento aprovado.
- Não há Asaas aqui. O Asaas só é usado nas assinaturas do plano (`Project.Infrastructure/Assinaturas/AsaasCliente.cs`). **Cobrar** abre o WhatsApp com a chave Pix e **Recebi** registra à mão (RF-095: "Sem cobrança automática"). A nova cobrança segue igual: **é só registro**.

### 2.2. Caminho escolhido

Criar por trás, numa transação só, o mínimo que o modelo exige:

1. Uma `Oportunidade` no estágio **Contratado**, ligada ao cliente (e ao evento, se escolhido). Se o evento já tem oportunidade ligada, usa essa.
2. Um `ContratoFunil` sem texto, com o valor digitado guardado numa coluna nova, `ValorLancado`.
3. As `ParcelaContrato`, geradas pelo mesmo `ParcelasDosDocumentos.Gerar`/`ParcelasDaAssessoria.Calcular` do orçamento e do Refazer parcelamento.

Alternativa descartada: criar também um `OrcamentoFunil` "aceito" falso para não ter migration. Ele apareceria na tela Orçamentos do funil e no resumo da proposta da oportunidade como um aceite que não houve.

## 3. Fora do escopo

- Gerar cobrança no Asaas, boleto, link de pagamento ou cobrança automática.
- Texto do contrato, modelo, envio e assinatura na hora do lançamento. Quem quiser escreve depois em **Contratos** (Editar), como hoje.
- Excluir ou editar o valor de uma cobrança lançada pela Gestão Financeira. Para corrigir, usa-se **Refazer parcelamento** (sem recebimento) ou exclui-se o contrato na tela Contratos, como hoje (ver §13).
- Parcelas da cobrança na aba Financeiro do evento. A aba continua só com fornecedores (SPEC-043).
- Mudar o fluxo do funil: **Novo contrato** em Contratos continua exigindo oportunidade e orçamento aprovado.
- Nova origem na lista `OrigensFunil`.

## 4. Atores e permissões

| Ator | Pode |
|---|---|
| Organizer (dona) | Lançar cobrança na Gestão Financeira, com ou sem evento, com cliente existente ou novo. |
| Assistant com "pode ver o financeiro" (política `Financeiro`, `EquipeEndpoints.PodeVerFinanceiro`) | O mesmo, como as demais ações da Gestão Financeira (SPEC-041 §4). Se o grupo dela só vê os eventos atribuídos (`EscopoAssistente.Restrito`), só escolhe esses eventos. O seletor de clientes e o de eventos usam `GET /api/v1/clientes` e `GET /api/v1/eventos`. Sem acesso a esses módulos, o seletor não aparece e ela só lança com **cliente novo**. |
| Assistant sem financeiro | Não vê o botão (a tela já é bloqueada pelo `financeiroGuard`). A API responde 403. |
| Outra conta | Não lança nada com cliente ou evento alheio: 404. Não vê a cobrança lançada: 404, como hoje em `/contratos-funil/{id}`. |

## 5. Comportamento

### 5.1. Botão e diálogo

1. A Gestão Financeira ganha o botão **Nova cobrança** no cabeçalho do card "Gestão Financeira".
2. O diálogo pede:
   - **Cliente**: um da conta (busca na lista) ou **cliente novo** (nome e WhatsApp, as mesmas regras de `EventoServico.MontarClienteRapido`). Obrigatório.
   - **Evento**: opcional, só eventos em andamento da conta. Ao escolher, o cliente vem preenchido com o primeiro cliente do evento (`GET /api/v1/eventos/{id}/clientes`), se houver.
   - **Valor total** dos honorários: obrigatório, maior que zero.
   - **Parcelamento**: número de parcelas (1 a 120; 1 = à vista), vencimento da 1ª parcela, e entrada opcional em **valor** ou **porcentagem**, com data.
3. Com evento com data, o diálogo pode sugerir a 1ª parcela em "data do evento − 10 dias" (sugestão editável; o formato fica com o Design).
4. Antes de salvar, o diálogo mostra a prévia das parcelas (número, vencimento, valor), calculada no frontend com a mesma regra. O servidor recalcula e é quem vale.
5. Salvo, o diálogo fecha, a lista recarrega e aparece um toast "Cobrança lançada."

Exemplo do card: valor R$ 10.000,00; entrada 30% (R$ 3.000,00) hoje; 1 parcela de R$ 7.000,00 em 10 dias antes do evento.

### 5.2. O que o servidor cria (numa transação)

1. **Cliente novo**, se pedido: `Cliente` com nome e celular (como na criação curta do evento).
2. **Oportunidade**:
   - Evento escolhido e já ligado a uma oportunidade (`Oportunidade.EventoId == evento`): usa essa. Não muda o estágio. Se ela não tem `ClienteId`, recebe o cliente escolhido.
   - Senão, cria uma nova: `Nome` = nome do evento (ou do cliente, sem evento); estágio do tipo `Contratado` da conta; `ClienteId`; `EventoId` (se houver evento); `TipoEvento` e `DataPrevista` do evento; `ValorProposta` = valor total; `Responsavel` = `contaId` (como em `OportunidadeServico.CriarLeadPublicoAsync`); `CriadoPor` = quem lançou; um `ContatoOportunidade` com nome, celular (em `Telefone`) e e-mail do cliente. O contato é necessário: o **Cobrar** lê o telefone dos contatos da oportunidade (`ContratoFunilServico.LerComDetalheAsync`).
3. **Contrato**: `ContratoFunil` com `Conteudo = ""`, `Situacao = EmAndamento`, `ValorLancado` = valor total, `CriadoPor` = quem lançou, sem modelo.
4. **Parcelas**: `ParcelasDosDocumentos.Gerar(valorTotal, parcelamento)`, gravadas como `ParcelaContrato`.
5. Falha em qualquer passo não grava nada.

### 5.3. Depois de lançada

1. A cobrança aparece na Gestão Financeira como qualquer contrato: valor, recebido, saldo, selo, Cobrar, Recebi, Desfazer, e nos cards do topo e da tela Hoje ("Cobranças a fazer", `HojeServico`), sem mudança nessas telas.
2. **Refazer parcelamento** (`DefinirParcelasAsync`) usa `ValorLancado` como total quando ele existe. Sem ele, segue o orçamento aprovado (como hoje).
3. Na tela **Contratos** do funil o registro aparece em "Em andamento", sem texto. Pode ser editado (escrever o texto), enviado, marcado como assinado, cancelado ou excluído, com as regras de hoje.
4. A oportunidade criada por trás aparece no funil em **Contratado** e conta como "Fechado" nos relatórios do funil (ver §15, pergunta 1).

### 5.4. Diferença entre "Gestão Financeira" e "Financeiro" do evento

1. Subtítulo da Gestão Financeira: "O que seus clientes pagam à assessoria. Pagamentos a fornecedores ficam na aba Financeiro de cada evento."
2. Subtítulo da aba Financeiro do evento ganha a frase: "Pagamentos a fornecedores deste evento. O que o cliente paga à assessoria fica na Gestão Financeira.", com o link **Lançar cobrança do cliente**. O link leva a `/gestao-financeira?nova=1&evento=<id>`, que abre o diálogo com o evento escolhido.
3. Na barra inferior do celular, o atalho que leva à Gestão Financeira se chama "Financeiro" (`casca.component.ts`), igual à aba do evento. O rótulo novo fica com o Design.

## 6. Dados e migrations

- **Precisa de migration: sim. Não é destrutiva.**
- Migration `ValorLancadoDoContrato`: `ContratosFunil` ganha `ValorLancado numeric(12,2) NULL`. Os contratos existentes ficam com nulo e se comportam como hoje.
- `ContratoFunil.ValorLancado` (`decimal?`) no domínio, com `HasPrecision(12, 2)` em `Mapa.cs`.
- `deploy/schema.sql` regerado.
- Nenhuma tabela nova. Usa `Clientes`, `Oportunidades`, `ContatosOportunidade`, `ContratosFunil` e `ParcelasContrato`.
- Nenhum dado de cartão. Nenhum segredo novo.

## 7. Contrato de API

**Provisório até a seção Design.**

### 7.1. `POST /api/v1/gestao-financeira/cobrancas` (novo)

- **Quem acessa:** usuário autenticado com a política `Financeiro` (`EquipeEndpoints.PoliticaFinanceiro`). `PermissaoPorRota` ganha a raiz `gestao-financeira` → `Modulo.Financeiro` (POST = editar). A conta vem do token (`ComConta`), nunca do corpo.
- **Request:**

```json
{
  "clienteId": "guid | null",
  "clienteNovo": { "nome": "string", "whatsApp": "string" },
  "eventoId": "guid | null",
  "valorTotal": 10000.00,
  "parcelamento": {
    "quantidadeParcelas": 1,
    "primeiraParcela": "2027-03-10",
    "comEntrada": true,
    "baseEntrada": "Porcentagem",
    "valorEntrada": 30,
    "dataEntrada": "2026-11-28"
  }
}
```

  `clienteNovo` reaproveita `ClienteRapido` (`EventoServico.cs`); `parcelamento` reaproveita `PedidoParcelas` (`ParcelasDosDocumentos.cs`; `substituirPagamentos` é ignorado).

- **Validação no backend:**
  - Exatamente um entre `clienteId` e `clienteNovo`. Cliente novo: nome e WhatsApp pelas regras de `MontarClienteRapido`.
  - `valorTotal` > 0 e até 9.999.999.999,99; arredondado em 2 casas.
  - `parcelamento` pelas regras de `ParcelasDosDocumentos.Gerar` (1 a 120; 1ª parcela obrigatória; entrada > 0, menor que o total, com data).
  - `eventoId`, se vier: da conta, em andamento e, para Assistant restrita, entre os liberados (`EscopoAssistente.LiberadosAsync`). Esse filtro não roda sozinho aqui, porque o id vem no corpo e não na rota.
- **Response `201 Created`:** o contrato no formato da lista (`ContratoFunilLeitura` de `GET /contratos-funil`: id, oportunidadeId, oportunidadeNome, situacao, criadoEm, parcelas, valorTotal, recebido, saldo, `lancado: true`). Sem telefone e sem chave Pix.
- **Erros:**

| Status | Quando |
|---|---|
| 400 | Cliente ausente ou duplo; nome/WhatsApp inválido; valor ≤ 0 ou acima do limite; parcelamento inválido ("Informe o número de parcelas (1 a 120).", "Informe o vencimento da primeira parcela.", "A entrada informada não fecha com o valor total."); evento concluído ou cancelado. |
| 401 | Sem login. |
| 403 | Sem a permissão do financeiro. |
| 404 | `clienteId` ou `eventoId` inexistente, de outra conta ou fora do alcance da assistente ("Indisponível."). |

### 7.2. Mudanças em rotas existentes

- `GET /api/v1/contratos-funil` e `GET /api/v1/contratos-funil/{id}`: a leitura ganha `lancado` (`ValorLancado` não nulo). Mesmo acesso de hoje.
- `PUT /api/v1/contratos-funil/{id}/parcelas`: o total é `ValorLancado` quando existe. Corpo, acesso (política `Financeiro`) e erros iguais aos de hoje.

## 8. Telas

| Tela | Arquivo atual | O que muda |
|---|---|---|
| Gestão Financeira | `src/frontend/src/app/pages/gestao-financeira/gestao-financeira.page.ts` | Botão **Nova cobrança** no cabeçalho do card da lista. Subtítulo novo (§5.4). Lê `?nova=1&evento=<id>` para abrir o diálogo e limpa os parâmetros depois. Estado vazio "Nenhum contrato ainda" ganha o texto que leva ao botão. Coluna Contrato marca os lançados (ex.: "Lançado aqui"). |
| Diálogo Nova cobrança | **novo**: `src/frontend/src/app/pages/gestao-financeira/nova-cobranca.dialog.ts` | Campos da §5.1, com prévia das parcelas. Usa `CampoDataComponent`, `CampoDinheiroComponent` e o padrão de `DefinirParcelasContratoDialog`. |
| Parcelar / Refazer parcelamento | `src/frontend/src/app/pages/gestao-financeira/definir-parcelas-contrato.dialog.ts` | O texto "O valor vem do orçamento aprovado" vira "O valor é o lançado na Gestão Financeira" quando `lancado`. |
| Aba Financeiro do evento | `src/frontend/src/app/pages/dinheiro/evento-dinheiro.page.ts` | Frase e link **Lançar cobrança do cliente** (§5.4). |
| Contratos do funil | `src/frontend/src/app/pages/contratos-funil/contratos-funil.page.ts` | Na coluna Situação, o lançado sem texto mostra "Sem texto · lançado na Gestão Financeira". |
| Menu / barra do celular | `src/frontend/src/app/layout/casca.component.ts` | Rótulo do atalho da barra inferior (§5.4, item 3). |
| Cliente da API | `src/frontend/src/app/core/negocio.client.ts` | `lancarCobranca(pedido)` e o campo `lancado` em `ContratoFunil`. |
| Manual | `src/frontend/public/manual/index.html` | Trecho da §14. |

## Design (ui-ux-design)

_A preencher pelo ui-ux-design._

## 9. Critérios de aceite

1. A Organizer lança uma cobrança com cliente existente, sem evento, R$ 10.000,00 à vista. A linha aparece na Gestão Financeira com valor R$ 10.000,00, saldo R$ 10.000,00 e selo "À vista, a receber".
2. Com evento, cliente novo, R$ 10.000,00, entrada de 30% e 1 parcela: nascem a Entrada de R$ 3.000,00 e a Parcela 1 de R$ 7.000,00 nas datas informadas. O cliente novo aparece em Clientes.
3. Evento que já tem oportunidade ligada: o contrato entra nessa oportunidade e não nasce outra (o índice único de `EventoId` não quebra).
4. Evento sem oportunidade: nasce uma oportunidade em Contratado, com `EventoId` e `ClienteId`, e o contato com o celular do cliente. **Cobrar** abre o WhatsApp com esse número.
5. **Recebi**, **Desfazer** e **Refazer parcelamento** funcionam na cobrança lançada. Refazer usa o valor lançado como total.
6. Contratos do funil criados pelo fluxo de hoje continuam com o total do orçamento aprovado no Refazer parcelamento, e **Novo contrato** em Contratos continua exigindo orçamento aprovado.
7. Validação: sem cliente, com cliente e cliente novo juntos, valor zero ou negativo, 0 ou 121 parcelas, sem 1ª parcela ou entrada maior ou igual ao total → 400 com a mensagem, sem gravar nada (nem cliente, nem oportunidade).
8. **Permissão:** outra conta que manda `clienteId` ou `eventoId` desta conta recebe 404 e nada é criado. A cobrança lançada não aparece em `GET /contratos-funil` da outra conta, e `GET /contratos-funil/{id}` da outra conta dá 404.
9. **Permissão:** Assistant sem financeiro recebe 403 no `POST`. Assistant restrita a eventos atribuídos recebe 404 com evento não atribuído.
10. A aba Financeiro do evento mostra a frase e o link. O link abre a Gestão Financeira com o diálogo e o evento já escolhido.
11. Nenhuma chamada ao Asaas no fluxo. Nome, WhatsApp e e-mail do cliente não aparecem em log nem na URL. A resposta do `POST` não traz telefone nem chave Pix.
12. A migration só adiciona `ValorLancado` (nulo). Contratos já existentes leem igual a antes.

## 10. Riscos

- **Lixo no funil.** Cada cobrança sem evento cria uma oportunidade. Excluir o contrato não exclui a oportunidade. Mitigação: a oportunidade fica em Contratado, com o nome do cliente, e pode ser excluída no funil. Ver §15.
- **Cobrança em dobro.** A tela não impede lançar duas vezes para o mesmo cliente ou evento, como o funil já permite dois contratos por oportunidade. Mitigação: o diálogo avisa se o evento escolhido já tem contrato não cancelado na lista carregada.
- **Contrato sem texto.** Enviar ou marcar como assinado um contrato vazio na tela Contratos fica possível. O efeito é só visual: o envio só grava a data.
- **IDOR pelo corpo.** `clienteId` e `eventoId` vêm no corpo e o `EscopoAssistente.Filtro` só olha a rota. O serviço precisa filtrar por `contaId` e o endpoint pelo alcance da assistente (critérios 8 e 9).
- **Transação.** `InserirOportunidadeAsync` e `InserirContratoFunilAsync` já salvam cada um. Chamá-los em sequência pode deixar a oportunidade sem contrato se o segundo falhar. É preciso um método de gravação único ou uma transação explícita.
- **Assistente sem Clientes/Eventos.** Ela não carrega os seletores e só lança com cliente novo, o que pode gerar cliente repetido. A verificação de contato repetido (`ContatoRepetidoAsync`) pode avisar, mas fica opcional.
- **Rótulo "Financeiro" duplicado.** Mudar o atalho do celular mexe num hábito. Fica com o Design.

## 11. Tarefas

### dev-backend

- `ContratoFunil.ValorLancado` + `Mapa.cs` + migration `ValorLancadoDoContrato` (não destrutiva) + `deploy/schema.sql` regerado.
- `ContratoFunilServico.LancarAsync(contaId, PedidoCobranca, criadoPor, liberados, ct)`: validação da §7.1, reaproveitando `EventoServico.MontarClienteRapido` e `ParcelasDosDocumentos.Gerar`. Montagem de cliente, oportunidade, contato, contrato e parcelas da §5.2.
- `IDados`/`DadosEf`: `OportunidadeDoEventoAsync(contaId, eventoId)` e uma gravação única (`InserirCobrancaAsync`) para cliente novo, oportunidade, contrato e parcelas, num `SaveChanges`.
- `DefinirParcelasAsync`: total = `ValorLancado ?? aprovado.Valor`.
- `ContratoFunilLeitura` ganha `Lancado`.
- Endpoint `POST /api/v1/gestao-financeira/cobrancas` em `NegocioEndpoints.cs` com `PoliticaFinanceiro`, alcance da assistente pelo `EscopoAssistente.LiberadosAsync` e resposta 201. Em `PermissaoPorRota`, `gestao-financeira` → `Modulo.Financeiro`.
- Nada de nome, celular ou e-mail em log.
- Testes de integração (ex.: em `tests/Project.IntegrationTests/Negocio/DinheiroFluxoTests.cs` ou num arquivo novo): critérios 1 a 9 e 12. Isolamento em `IsolamentoContasTests` cobrindo a rota nova.

### dev-frontend

- Diálogo novo `nova-cobranca.dialog.ts` (§5.1), com prévia das parcelas e erro do servidor no próprio diálogo.
- `gestao-financeira.page.ts`: botão, subtítulo, marca de lançado, abrir por `?nova=1&evento=`.
- `evento-dinheiro.page.ts`: frase e link. `contratos-funil.page.ts`: rótulo do lançado. `definir-parcelas-contrato.dialog.ts`: texto do total. `casca.component.ts`: rótulo do celular, conforme o Design.
- `negocio.client.ts`: `lancarCobranca` e `lancado`.
- Manual (`public/manual/index.html`) com o texto da §14.
- Testes unitários: prévia das parcelas (porcentagem, valor, à vista), abertura pela URL, botão escondido sem financeiro (atualizar `gestao-financeira.page.spec.ts`).

### ui-ux-design

- Preencher a seção Design: lugar e nome do botão, layout do diálogo (cliente existente × novo, evento, valor, entrada em % ou R$, prévia), a sugestão "10 dias antes do evento", a marca de "lançado" na lista e em Contratos, as frases da §5.4 e o rótulo do atalho do celular.

### qa

- Roteiro manual com os critérios 1 a 12, incluindo o caso do ERR-002: fechar cliente fora do funil e achar onde lançar, partindo do evento e da Gestão Financeira.
- Duas contas: tentar lançar com `clienteId`/`eventoId` da outra (404) e abrir a cobrança da outra (404). Assistant sem financeiro (403) e restrita (404 no evento não atribuído).
- Conferir que o fluxo do funil (orçamento aceito → Novo contrato → parcelas copiadas) continua igual.
- Conferir que não sai nenhuma chamada ao Asaas e que a URL não leva dado pessoal.

## 12. Perguntas em aberto

1. **A oportunidade criada por trás deve aparecer no funil?** Proposta desta spec: sim, em Contratado, contando como "Fechado" nos relatórios do funil (o cliente foi de fato fechado). A alternativa é escondê-la do Kanban e dos relatórios, o que pede um marcador na oportunidade e mais filtros.
2. **Excluir uma cobrança lançada pela própria Gestão Financeira?** Hoje só dá pela tela Contratos (que pede o módulo Orçamentos e contratos), e a oportunidade fica no funil. Proposta: deixar para um card próprio, que exclua contrato e oportunidade juntos quando não houver recebimento.

## 13. Correção de lançamento errado (regra desta entrega)

- Parcelas erradas, sem recebimento: **Refazer parcelamento**, com o mesmo total.
- Valor total errado: excluir o contrato em Contratos (enquanto estiver em andamento) e lançar de novo.

## 14. Para o manual

> **Nova cobrança.** Fechou um cliente fora do funil? Abra **Gestão Financeira** e clique em **Nova cobrança**. Escolha o cliente (ou cadastre só com nome e WhatsApp), o evento se houver, o valor dos honorários e como ele paga: à vista, em parcelas ou com entrada (em R$ ou %). As parcelas entram na lista com **Cobrar** e **Recebi**, como os contratos do funil. A Gestão Financeira é o que o cliente paga à assessoria; a aba **Financeiro** do evento é o que se paga aos fornecedores daquele evento.
