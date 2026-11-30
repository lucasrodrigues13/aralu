# 070. Assinatura: estorno no prazo de arrependimento (até 7 dias após o pagamento)

**Status: aprovada para implementação (29/11/2026).** Fonte: card #94 do Trello. Decisão do dono em 28/11/2026: quem assina durante o teste tem os 14 dias grátis; os 7 dias de arrependimento contam da data do pagamento confirmado da 1ª cobrança, que vence no fim do teste. Ajusta o cancelamento da [SPEC-062](062-conta-assinatura-e-equipe.md) (§7 "Cancelamento" e "Estorno ou contestação") e o cancelamento com troca de plano da [SPEC-065](065-upgrade-de-plano-pro-rata.md) (§7). O texto da regra nos termos de uso é do card #100.

> **Contrato fechado pelo staff em 29/11/2026**, depois da seção Design. Vale o contrato desta spec com os ajustes abaixo. Propostas da seção Design marcadas "precisa de ok do humano" não entram.
>
> - Decisões do dono (29/11/2026): a 1ª cobrança continua vencendo no 14º dia do teste (sem mudança). O estorno de arrependimento vale **só para a primeira compra da conta**: uma vez por conta, nunca para renovação mensal nem para assinatura feita depois de um estorno. Cancelar a recorrência fora do prazo mantém o acesso até o fim do período pago e desativa as próximas cobranças (já funciona).
> - Quem assina de novo ainda no teste depois de um estorno: a cobrança vence no fim do teste original, sem novo estorno.
> - Ajustes da seção Design aceitos: A1 (`cobrancasEstorno` na prévia, sem id), A2 (`canceladaComEstorno` também no teste), A3 (textos do toast em `mensagem`), A4 (`vencidaEm`), A5 (`origem`, `cobrancaAsaasId` só na rota de Admin, `concluidoEm`, `situacao` `NaoConcluido` calculada no servidor), A6 (formato do `detalhe`).
> - Asaas só em sandbox fora de produção. Nenhum pagamento real neste card.


## 1. Identificador e nome

SPEC-070. Estorno integral da assinatura quando o Dono cancela até 7 dias depois do pagamento (CDC art. 49), com bloqueio do acesso e aviso na tela de cancelamento.

## 2. Objetivo

- Hoje o `AssinaturaServico.CancelarAsync` (`src/backend/Project.Infrastructure/Assinaturas/AssinaturaServico.cs`) só desativa a recorrência no Asaas e remove as cobranças pendentes. A cobrança já paga não é estornada.
- Regra combinada na reunião:
  - Cancelou no teste sem ter pago: não paga nada. Já funciona.
  - Cancelou até 7 dias depois do pagamento: estorno integral pelo Asaas e acesso bloqueado.
  - Depois disso: só desativa a recorrência e usa até o fim do período pago. Já funciona.
- A tela de cancelamento diz, antes de confirmar, se vai haver estorno, de quanto e o que acontece com o acesso.
- Requisito novo proposto: **RF-129**. "O Dono que cancela a assinatura até 7 dias depois do pagamento confirmado da contratação recebe estorno integral pelo Asaas, e a conta é bloqueada na hora (no teste, segue até o fim do teste). Depois desse prazo, o cancelamento só para a recorrência. A tela informa antes de confirmar."

### 2.1. O que o código faz hoje com a 1ª cobrança (conferido)

- `Assinatura.PrimeiroVencimento` (`src/backend/Project.Domain/Assinaturas/Assinatura.cs`): assinando no teste, a 1ª cobrança vence no último dia do teste (14º dia, `TrialTerminaEm` − 1 dia). Depois do teste, ou com documento que já usou teste, vence no dia.
- `AssinarAsync` cria a assinatura no Asaas na hora. O Asaas gera a 1ª cobrança já com esse vencimento, e a tela (`assinatura.page.ts`, método `assinar()`) abre o link de pagamento na hora.
- Logo, o vencimento já é no fim do teste, como pede a decisão. Mas o Dono **pode pagar antes** (Pix ou cartão pelo link). Hoje, pago antes, o aviso `PAYMENT_CONFIRMED` deixa a conta `Ativa` ainda no teste.
- Esta spec não muda o vencimento. Ela trata o pagamento antecipado na regra do prazo (§5.2, regra 2): o prazo nunca começa antes do vencimento.

## 3. Fora do escopo

- Texto da regra nos termos de uso: card #100.
- Estorno parcial ou proporcional. O estorno é sempre integral.
- Estorno de renovações mensais (2ª cobrança em diante). Ver Pergunta 1.
- Botão de estorno para o Admin. O Admin estorna pelo painel do Asaas, se precisar; o aviso do Asaas fecha o registro (§5.5).
- Mudança no tratamento de contestação (chargeback): continua bloqueando, como hoje.
- Mudança no vencimento da 1ª cobrança. Ver Pergunta 2.
- Estornos do financeiro dos eventos (cobranças do cliente do evento). Não têm relação com a assinatura.

## 4. Atores e permissões

| Ator | Pode |
|---|---|
| Dono (`Papeis.Organizer`) | Ver a prévia do cancelamento e cancelar a assinatura da própria conta, com ou sem estorno. A conta vem do token (`ContaAtual.De`); nenhuma rota recebe id de conta ou de cobrança. |
| Membro (`Papeis.Equipe` sem Dono) | Não vê o botão. As rotas de prévia e de cancelamento respondem 403. Continua lendo `GET /api/v1/assinatura` (barra e tela de bloqueio), como hoje. |
| Admin da plataforma | Vê os estornos no histórico da conta em **Admin → Contas → conta**. Não estorna pela plataforma. |
| Asaas | Executa o estorno e avisa pelo webhook `/api/v1/webhooks/asaas` (token validado, como hoje). |
| Sistema | Calcula o prazo, pede o estorno, tenta de novo quando falha, registra a auditoria e manda o e-mail. |

## 5. Comportamento

### 5.1. Termos

- **Cobrança de contratação:** a 1ª cobrança mensal paga da assinatura que está em `Assinatura.AsaasSubscriptionId`. Assinar de novo depois de bloqueada ou expirada cria outra assinatura no Asaas e, com ela, outra contratação. Reativar (`ReativarAsync`) não é contratação nova.
- **Início do prazo:** a data mais tarde entre o pagamento confirmado (`CobrancaAssinatura.PagaEm`, em horário de Brasília) e o vencimento da cobrança (`CobrancaAssinatura.Vencimento`).
- **Fim do prazo:** início + 7 dias, até 23h59 de Brasília desse dia.

### 5.2. Regras

1. Cancelar com a cobrança de contratação paga e dentro do prazo gera **estorno integral** dessa cobrança.
2. O prazo nunca começa antes do vencimento. Exemplo: assinou e pagou por Pix no 2º dia do teste, com vencimento no 14º dia. O prazo vai até o 21º dia. Assim o Dono tem os 14 dias grátis e depois os 7 dias de arrependimento.
3. Exemplos:
   - Teste termina em 10/12; 1ª cobrança vence e é paga em 10/12. Cancelou até 17/12: estorno. Em 18/12: sem estorno.
   - Assinou depois do teste em 05/12 e pagou em 06/12. Prazo até 13/12.
4. **Upgrade (SPEC-065) dentro do prazo:** além da contratação, são estornadas as cobranças avulsas de upgrade pagas depois dela (`externalReference` com `upgrade:`). Fora do prazo da contratação, nada é estornado, nem o upgrade: a conta usa o plano novo até `PagoAte`.
5. **Upgrade pendente de pagamento:** removido no Asaas, como hoje. Não há o que estornar.
6. **Downgrade agendado:** descartado, como hoje (`DescartarTroca`). Não há o que estornar.
7. **Em atraso** (`SituacaoAssinatura.EmAtraso`): a cobrança vencida não foi paga. Não há estorno. A fatura vencida é removida e a conta fica bloqueada, porque o período pago já acabou.
8. **Renovação mensal** (2ª cobrança em diante): sem estorno. Ver Pergunta 1.
9. O servidor decide o caso. O navegador só mostra a prévia e confirma o caso que viu (§6.3).
10. O valor estornado é o valor da cobrança no Asaas (`CobrancaAssinatura.Valor`). Nenhum dado de cartão passa pela plataforma.

### 5.3. Cancelar: o que acontece em cada caso

| Caso (`caso` na prévia) | Quando | Estorno | Acesso depois |
|---|---|---|---|
| `TesteSemCobranca` | No teste, sem pagamento. | Não. | Segue até o fim do teste. Já funciona. |
| `TesteComEstorno` | No teste, com a 1ª cobrança paga antes do vencimento. | Sim. | Segue até o fim do teste (`Situacao = Trial`). Depois, `Expirada`. |
| `Estorno` | Fora do teste, dentro do prazo. | Sim. | Bloqueado na hora (`Situacao = Bloqueada`) para Donos e Membros. |
| `SemEstorno` | Fora do prazo, conta `Ativa`. | Não. | Segue até `PagoAte` (`Situacao = Cancelada`). Já funciona. |
| `EmAtraso` | Conta `EmAtraso`. | Não. | Bloqueado, como hoje. |

Em todos os casos os dados ficam guardados (R8) e os links do cliente continuam funcionando (R9).

### 5.4. Ordem do cancelamento com estorno

1. O servidor calcula o caso no momento do pedido (`agora` do início). Se o caso não bate com o que o navegador confirmou, responde 409 e não faz nada (§6.3).
2. Faz o que o cancelamento já faz: remove o upgrade pendente, descarta a troca, desativa a recorrência (`CancelarAssinaturaAsync`) e remove as cobranças pendentes. Se o Asaas recusar aqui, responde 502 e nada muda na conta, como hoje.
3. Marca as cobranças a estornar com `EstornoSolicitadoEm`. A marcação é condicional (só grava se ainda estiver vazia), para dois pedidos ao mesmo tempo não estornarem duas vezes.
4. Na mesma gravação:
   - `Situacao`: `Bloqueada` (caso `Estorno`) ou `Trial` (caso `TesteComEstorno`).
   - `PagoAte` e `ProximoVencimento` ficam vazios. Assim **Reativar** não aparece e não devolve acesso sem pagamento.
   - `AsaasSubscriptionId` fica vazio, como no cancelamento no teste. Assinar de novo cria outra assinatura, sem novo teste (o documento já está em `DocumentosTrial`).
   - `CanceladaEm = agora`.
   - Registro de auditoria (§5.7).
5. Pede o estorno ao Asaas para cada cobrança marcada (`POST /v3/payments/{id}/refund`).
   - Aceito: grava o status devolvido (ex.: `REFUNDED` ou `REFUND_IN_PROGRESS`, conferir no sandbox) e, se `REFUNDED`, `EstornadaEm`.
   - Recusado ou fora do ar: grava `EstornoTentativas = 1` e `EstornoErro`. O cancelamento **não** volta atrás. A resposta diz que o estorno está em processamento.
6. Envia aos Donos o e-mail "Estorno solicitado" (§5.8).

Motivo da ordem: o direito ao estorno fica garantido na hora do pedido, mesmo que o Asaas falhe e o prazo acabe enquanto o sistema tenta de novo.

### 5.5. Idempotência

- **Cancelar duas vezes:** depois do primeiro, a conta não tem assinatura ativa. O segundo responde 400 "Não há assinatura ativa para cancelar.", como hoje.
- **Dois cliques ao mesmo tempo:** a marcação condicional do passo 3 deixa só um pedido de estorno. O outro termina sem chamar o Asaas.
- **Antes de tentar de novo** um estorno que falhou, o sistema consulta a cobrança no Asaas (`GET /v3/payments/{id}`). Se já está estornada ou em estorno, só grava o status.
- **Aviso `PAYMENT_REFUNDED`** (hoje só bloqueia a conta, em `ProcessarAsync`):
  - O aviso passa a achar a cobrança pelo `AsaasPaymentId` antes de procurar a assinatura. Isso é necessário porque o passo 4 esvazia `AsaasSubscriptionId`.
  - Cobrança com `EstornoSolicitadoEm`: grava `Status` e `EstornadaEm`. **Não muda a situação** da conta (no caso `TesteComEstorno`, o teste continua).
  - Cobrança sem `EstornoSolicitadoEm` (estorno feito no painel do Asaas, fora deste fluxo): bloqueia a conta, como hoje.
  - O mesmo aviso duas vezes muda a conta uma vez só (T16, índice único de `EventosWebhookAsaas`). Já funciona.
- **Aviso de pagamento atrasado ou repetido** (`PAYMENT_CONFIRMED`, `PAYMENT_RECEIVED`) de uma cobrança com `EstornoSolicitadoEm`: é ignorado. Não muda `PagoAte`, não ativa a conta e não manda e-mail. Isso cobre o reprocessamento de avisos antigos (`ReprocessarAvisosPendentesAsync`) e o `PAYMENT_RECEIVED` do cartão, que chega dias depois.
- `GuardarCobrancaAsync` não troca o status de uma cobrança estornada (`REFUNDED`) por `CONFIRMED`, `RECEIVED`, `PENDING` ou `OVERDUE`.
- Aviso de estorno em andamento ou negado (ex.: `PAYMENT_REFUND_IN_PROGRESS`, `PAYMENT_REFUND_DENIED`, conferir os nomes no sandbox): grava o status; negado grava `EstornoErro` e volta a cobrança para nova tentativa.
- Cobrança avulsa de upgrade estornada: o caminho `ProcessarUpgradeAsync` (`TrocaDePlano.cs`) só grava a cobrança, como já faz com avisos que não são de pagamento.

### 5.6. Falha do Asaas no estorno

- O cancelamento vale. A conta fica bloqueada (ou no teste, no caso `TesteComEstorno`).
- A tela mostra "Estorno em processamento" na fatura.
- O job de hora em hora (`ControleDiarioAssinaturas`, o mesmo laço que roda `ReprocessarAvisosPendentesAsync`) tenta de novo as cobranças com `EstornoSolicitadoEm`, sem `EstornadaEm` e com `EstornoTentativas` < 10.
- Depois de 10 tentativas, para de tentar. O Admin vê "Estorno não concluído" na conta e resolve pelo painel do Asaas. O aviso `PAYMENT_REFUNDED` fecha o registro.
- Causa provável no Pix: saldo insuficiente na conta Asaas da Aralu (ver Riscos).
- Log: só id da conta, id da cobrança no Asaas, tentativa e a mensagem de erro do Asaas. Nunca nome, e-mail, CPF/CNPJ ou o corpo da resposta.

### 5.7. Auditoria

- Cada cancelamento com estorno grava um `AlteracaoAssinatura` (`src/backend/Project.Domain/Assinaturas/Registros.cs`), que já aparece no histórico de **Admin → Contas → conta**:
  - `Tipo = "Estorno"`.
  - `FeitoPorUsuarioId` = o Dono que cancelou (o claim `NameIdentifier`, passado pelo endpoint).
  - `Motivo = "Arrependimento (CDC art. 49)"`.
  - `ValorNovo` = total estornado.
  - `Detalhe` = número de cobranças e fim do prazo. Sem dados pessoais.
- O resultado de cada estorno fica na própria `CobrancaAssinatura` (§6.1).
- Os avisos do Asaas continuam em `EventosWebhookAsaas`.

### 5.8. E-mail

- Novo `EmailsAssinatura.EstornoSolicitado(valor, forma, link)`, enviado aos Donos ativos por um método novo em `AvisosAssinaturaServico`, como `UpgradeConfirmadoAsync`.
- Texto: "Sua assinatura foi cancelada e pedimos o estorno de R$ X,XX. O prazo para o valor voltar depende do banco ou da operadora do cartão. Seus dados continuam guardados. Para voltar a usar, assine de novo em Configurações → Assinatura."

## 6. Dados e migrations

### 6.1. Migration `EstornoArrependimento`

Precisa de migration. **Não é destrutiva:** só acrescenta colunas.

- `Assinaturas`:
  - `CobrancaContratacaoId` (texto até 100, opcional). Gravado no 1º `PAYMENT_CONFIRMED`/`PAYMENT_RECEIVED` de cobrança mensal quando está vazio. Esvaziado quando `AssinarAsync` cria uma assinatura nova no Asaas.
- `CobrancasAssinatura`:
  - `Origem` (texto até 10, obrigatório, padrão `'Mensal'`). `'Upgrade'` para a avulsa de upgrade, gravado em `TrocarPlanoAsync` e `ProcessarUpgradeAsync`.
  - `EstornoSolicitadoEm` (data e hora, opcional).
  - `EstornadaEm` (data e hora, opcional).
  - `EstornoTentativas` (inteiro, padrão 0).
  - `EstornoErro` (texto até 500, opcional). Só a mensagem do Asaas.
- `deploy/schema.sql` regerado.
- Registros que já existem: `CobrancaContratacaoId` fica vazio e `Origem` fica `'Mensal'`. Conta com assinatura anterior à migration não tem estorno automático (ver Riscos).
- Nada de cartão é guardado.

### 6.2. Asaas (`src/backend/Project.Infrastructure/Assinaturas/AsaasCliente.cs`)

Dois métodos novos em `IAsaas` e `AsaasHttp`:

- `EstornarCobrancaAsync(cobrancaId, descricao, passos, ct)`: `POST /v3/payments/{id}/refund`, sem `value` (integral), com `description` "Arrependimento (CDC art. 49)". Devolve `CobrancaAsaas`.
- `CobrancaAsync(cobrancaId, passos, ct)`: `GET /v3/payments/{id}`. Devolve `CobrancaAsaas`.

A chave continua em `Asaas__ApiKey` e a URL em `AsaasOpcoes.BaseUrl` (sandbox por padrão; produção só com `https://api.asaas.com`). O passo a passo do estorno entra no diagnóstico só onde `DiagnosticoAtivo` (fora de produção).

## 7. Contrato de API

**Provisório até a seção Design.** Todas as rotas abaixo ficam no grupo `dono` de `AssinaturaEndpoints.cs` (`RequireRole(Papeis.Organizer)`), com a conta tirada do token por `ComConta`.

### 7.1. `GET /api/v1/assinatura/cancelamento` (nova)

Prévia do cancelamento. Não muda nada.

- Request: sem corpo.
- Response 200:

```json
{
  "caso": "Estorno",
  "valorEstorno": 179.00,
  "formaPagamento": "Pix",
  "prazoEstornoAte": "2026-12-17",
  "acessoAte": null,
  "trialTerminaEm": null
}
```

- `caso`: `TesteSemCobranca` | `TesteComEstorno` | `Estorno` | `SemEstorno` | `EmAtraso` (§5.3).
- `valorEstorno`: soma das cobranças a estornar (contratação + upgrades); 0 sem estorno.
- `prazoEstornoAte`: fim do prazo, quando houve pagamento de contratação; senão `null`.
- `acessoAte`: último dia liberado (`PagoAte` no `SemEstorno`, último dia do teste nos casos de teste); `null` quando bloqueia na hora.
- Não devolve id de cobrança, nome, e-mail nem documento.
- Erros:
  - 400 `validacao`: "Não há assinatura ativa para cancelar."
  - 401: sem conta no token.
  - 403: Membro ou Admin.

### 7.2. `POST /api/v1/assinatura/cancelar` (existe; muda request e response)

- Request (novo, obrigatório):

```json
{ "caso": "Estorno" }
```

- Response 200:

```json
{
  "mensagem": "Assinatura cancelada. Pedimos o estorno de R$ 179,00.",
  "caso": "Estorno",
  "estorno": { "valor": 179.00, "situacao": "Concluido" },
  "acessoAte": null,
  "diagnostico": null
}
```

- `estorno`: `null` sem estorno. `situacao`: `Concluido` (Asaas devolveu `REFUNDED`), `EmAndamento` (Asaas aceitou e ainda processa) ou `Pendente` (Asaas falhou; o sistema tenta de novo).
- `diagnostico`: só onde `DiagnosticoAtivo`, como hoje.
- Erros:
  - 400 `validacao`: corpo sem `caso`, `caso` desconhecido, ou "Não há assinatura ativa para cancelar."
  - 401: sem conta no token.
  - 403: Membro ou Admin.
  - 409 `cancelamento_mudou`: o caso calculado agora é outro (ex.: o prazo acabou à meia-noite). O corpo traz a prévia nova (formato do §7.1). Nada é feito.
  - 502 `asaas`: o Asaas recusou desativar a recorrência ou remover pendentes. Nada muda na conta, como hoje. Falha **só no estorno** não gera 502 (§5.6).

### 7.3. `GET /api/v1/assinatura` (existe; campo novo)

- `SituacaoLeitura` ganha `CanceladaComEstorno` (bool). Verdadeiro quando a conta está bloqueada por um cancelamento com estorno. Sem valor nem data, porque Membros também leem esta rota.
- Acesso: `Papeis.Equipe`, como hoje.

### 7.4. `GET /api/v1/assinatura/faturas` (existe; campo novo)

- `FaturaLeitura` ganha `Estorno`: `null` | `EmAndamento` | `Concluido` | `Pendente`.
- Acesso: só Dono, como hoje.

### 7.5. `GET /api/v1/admin/contas/{contaId}/assinatura` (existe; campo novo)

- `ContaAssinaturaLeitura` ganha `Estornos`: lista com `valor`, `situacao`, `solicitadoEm`, `tentativas` e `erro`.
- O histórico já traz o registro `Estorno` (§5.7).
- Acesso: só `Papeis.Admin`, como hoje.

### 7.6. `POST /api/v1/webhooks/asaas` (existe; sem mudança de contrato)

- Continua validando o header `asaas-access-token` com `CryptographicOperations.FixedTimeEquals`. Sem token ou token diferente: 401.
- Muda só o processamento (§5.5).

## 8. Telas

### 8.1. Configurações → Assinatura (`src/frontend/src/app/pages/assinatura/assinatura.page.ts`)

- `cancelar()` passa a chamar a prévia (`GET /cancelamento`) antes de abrir o `ConfirmaDialog` (`src/frontend/src/app/shared/confirma-dialog.ts`). Hoje o texto é fixo: "A conta segue liberada até o fim do período já pago e depois é bloqueada."
- Textos do diálogo por caso (proposta para o ui-ux-design):

| Caso | Texto | Botão |
|---|---|---|
| `TesteSemCobranca` | "Você está no teste grátis até DD/MM. Ao cancelar, nada é cobrado e você usa até o fim do teste. Nenhum dado é apagado." | Cancelar assinatura |
| `TesteComEstorno` | "Você está no teste grátis até DD/MM. Ao cancelar, devolvemos os R$ X,XX que você pagou e você usa até o fim do teste. Nenhum dado é apagado." | Cancelar e receber estorno |
| `Estorno` | "Você está no prazo de arrependimento, até DD/MM. Ao cancelar, devolvemos R$ X,XX no {Pix\|cartão} e o acesso à conta é bloqueado na hora, para você e sua equipe. Nenhum dado é apagado e os links dos seus clientes continuam funcionando. Para voltar, assine de novo, sem novo teste grátis." | Cancelar e receber estorno |
| `SemEstorno` | "O prazo de 7 dias para estorno terminou em DD/MM. Ao cancelar, não há estorno: a cobrança mensal para e a conta segue liberada até DD/MM. Depois, é bloqueada. Nenhum dado é apagado." | Cancelar assinatura |
| `EmAtraso` | "Há uma fatura vencida. Ao cancelar, ela é cancelada, não há estorno e a conta fica bloqueada. Nenhum dado é apagado." | Cancelar assinatura |

- `cliente.cancelar()` (`src/frontend/src/app/core/assinatura.client.ts`) passa a enviar `{ caso }` e a ler `estorno` e `acessoAte`.
- Toast depois de cancelar:
  - `Concluido` ou `EmAndamento`: "Assinatura cancelada. Pedimos o estorno de R$ X,XX."
  - `Pendente`: "Assinatura cancelada. O estorno de R$ X,XX está em processamento. Acompanhe em Faturas."
- 409: fecha o diálogo e reabre com a prévia nova, com o aviso "As condições do cancelamento mudaram. Confira antes de confirmar."
- Faturas: `statusFatura()` ganha `REFUND_IN_PROGRESS: 'Estorno em andamento'`. Fatura com `estorno = 'Pendente'` mostra "Estorno em processamento".
- Depois do cancelamento com estorno, a conta não tem `PagoAte`: o bloco "Reativar assinatura" não aparece e o formulário de assinar volta, como numa conta bloqueada.

### 8.2. Conta bloqueada (`src/frontend/src/app/pages/conta-bloqueada/conta-bloqueada.page.ts`)

- Com `canceladaComEstorno`, o título passa a "Assinatura cancelada" (hoje: "Sua conta está bloqueada").
- Texto do Dono: "Você cancelou a assinatura e pediu o estorno. Seus dados estão guardados. Assine para voltar a usar a plataforma. Os links dos seus clientes continuam funcionando."
- Texto do Membro: o de hoje.

### 8.3. Admin → Contas → conta (`src/frontend/src/app/pages/admin/conta-admin.page.ts`)

- O histórico já lista o registro `Estorno`.
- Novo bloco "Estornos": valor, situação, data do pedido, tentativas e erro. Destaque para "Estorno não concluído" (10 tentativas sem sucesso).

## Design (ui-ux-design)

28/11/2026. Fontes: `docs/design-system.md` (v5), `docs/marca/regras-de-design.md` e o código atual de `assinatura.page.ts`, `confirma-dialog.ts`, `conta-bloqueada.page.ts` e `conta-admin.page.ts`. Nenhum token, componente compartilhado ou padrão novo. Datas no formato que o app já usa (`gdData`, dd/mm/aaaa); valores com `currency: 'BRL'` (R$ 179,00).

### D1. Diálogo "Cancelar assinatura"

**Por que não o `ConfirmaDialog`:** ele tem o botão fixo "Cancelar", que ao lado de "Cancelar assinatura" fica ambíguo, e só aceita um parágrafo. O diálogo fica na pasta da tela (`pages/assinatura/cancelar-assinatura.dialog.ts`), como o `aviso-mudanca.dialog.ts` do #83. Não é componente compartilhado novo.

**Padrões reaproveitados:** modal 5.10 com `DIALOG_PEQUENO` (448px) e `app-fechar-modal`; lista de dados `dl` da agenda (`agenda.page.ts`, `grid grid-cols-1 gap-y-3 [&_dt]:text-xs [&_dt]:font-semibold [&_dt]:text-muted [&_dd]:m-0 [&_dd]:mt-0.5`); alerta 5.8; botão `botao-perigo`.

**Layout (mesmo para os 5 casos, só o texto muda):**

```
┌ Cancelar assinatura ─────────────────── [X] ┐
│ [alerta: só depois de um 409 ou de um erro] │
│ Frase de abertura (1 linha, com a data)     │
│                                             │
│ ESTORNO | COBRANÇA        ← dt              │
│ R$ 179,00 de volta no Pix ← dd, font-semibold│
│ Mensalidade R$ 149,00 + upgrade R$ 30,00    │
│   ← só com upgrade, text-xs text-muted      │
│ ACESSO                                      │
│ [lock] Bloqueado ao confirmar, para você e  │
│ toda a equipe                               │
│ SEUS DADOS                                  │
│ Guardados. Os links dos clientes continuam  │
│ funcionando.                                │
│                                             │
│ Nota (text-sm text-muted), quando houver    │
├─────────────────────────────────────────────┤
│        [Manter assinatura] [Botão vermelho] │
└─────────────────────────────────────────────┘
```

Hierarquia: o dinheiro primeiro, o acesso depois, os dados por último. Os três itens respondem às três dúvidas de quem cancela, sem parágrafo longo.

**Textos finais por caso** (título sempre "Cancelar assinatura"; botão secundário sempre "Manter assinatura"):

| Caso | Abertura | 1º item | Acesso | Nota | Botão vermelho |
|---|---|---|---|---|---|
| `TesteSemCobranca` | "Você está no teste grátis até {trialTerminaEm}." | **Cobrança:** "Nada é cobrado" | "Liberado até {acessoAte}, fim do teste" | — | Cancelar assinatura |
| `TesteComEstorno` | "Você está no teste grátis até {trialTerminaEm} e já pagou a 1ª mensalidade." | **Estorno:** "{valorEstorno} de volta no {Pix \| cartão}" | "Liberado até {acessoAte}, fim do teste" | "O prazo para o valor voltar depende do banco ou da operadora do cartão. Para voltar a usar, assine de novo, sem novo teste grátis." | Cancelar e receber estorno |
| `Estorno` | "Você está no prazo de arrependimento, até {prazoEstornoAte}." | **Estorno:** "{valorEstorno} de volta no {Pix \| cartão}" | ícone `lock` + "Bloqueado ao confirmar, para você e toda a equipe" | Igual ao `TesteComEstorno` | Cancelar e receber estorno |
| `SemEstorno` | "O prazo de 7 dias para estorno terminou em {prazoEstornoAte}." Sem `prazoEstornoAte`: "Esta assinatura não tem estorno." | **Cobrança:** "A cobrança mensal para. Nada é devolvido" | "Liberado até {acessoAte}. Depois, bloqueado" | — | Cancelar assinatura |
| `EmAtraso` | "A fatura de {vencidaEm} está vencida." Sem data: "Há uma fatura vencida." | **Cobrança:** "A fatura vencida é cancelada e não é cobrada" | ícone `lock` + "Bloqueado ao confirmar, para você e toda a equipe" | — | Cancelar assinatura |

- "Seus dados" é igual nos 5 casos: "Guardados. Os links dos clientes continuam funcionando."
- Forma de pagamento: `Pix` → "no Pix"; `Cartao` → "no cartão".
- Linha do upgrade (regra 4 do §5.2): "Mensalidade R$ 149,00 + upgrade R$ 30,00". Só aparece quando há mais de uma cobrança a estornar (ver Ajuste A1).
- O botão de confirmar é vermelho (`botao-perigo`) **nos 5 casos**, não só no `Estorno`: cancelar a assinatura é ação destrutiva (design-system §1, regra 2), e o código atual já faz assim.
- Os textos do §8.1 da spec ficam substituídos por estes. Mudanças: frases mais curtas (até 20 palavras), o dado na frente e o "para você e toda a equipe" separado, para o bloqueio na hora não passar despercebido (Riscos, "Bloqueio na hora").

**Estados do diálogo e do botão da página:**

| Momento | O que aparece |
|---|---|
| Toque em "Cancelar assinatura" na página | O botão fica desabilitado (`enviando`) enquanto a prévia (`GET /cancelamento`) carrega. Nenhum diálogo vazio abre. |
| Prévia falhou | Não abre o diálogo. Toast de erro com `mensagemDeErro`. No 400 "Não há assinatura ativa para cancelar.", a página recarrega a situação. |
| Confirmando (`POST /cancelar`) | O diálogo **continua aberto**; os dois botões e o X ficam desabilitados (`disableClose` enquanto envia). O texto do botão não muda. |
| 409 `cancelamento_mudou` | O diálogo não fecha: troca o conteúdo pela prévia nova e mostra no topo o alerta de atenção `div.flex.items-center.gap-3.rounded.p-4.mb-4.bg-light-warning.text-warning` com `role="status"`, ícone `info` e o texto "As condições do cancelamento mudaram. Confira antes de confirmar." Assim ninguém confirma um estorno que já não existe. |
| 502 ou outro erro | O diálogo não fecha. Alerta de erro no topo (`bg-light-error text-error`, `role="alert"`, ícone `error`): no 502, "Não conseguimos cancelar agora. Nada mudou na sua assinatura. Tente de novo em alguns minutos."; nos outros, `mensagemDeErro`. Os botões voltam a funcionar. |
| Sucesso | O diálogo fecha e mostra o toast de sucesso (texto em `mensagem`, Ajuste A3). Casos `Estorno` e `EmAtraso`: vai direto para `/conta-bloqueada` (sem esperar um 402 levar a conta para lá). Outros casos: recarrega a página. |

**Toasts de sucesso** (vêm prontos em `mensagem`):

| Caso / estorno | Texto |
|---|---|
| `TesteSemCobranca` | "Assinatura cancelada. O teste segue até {dd/mm/aaaa}." |
| `SemEstorno` | "Assinatura cancelada. A conta segue liberada até {dd/mm/aaaa}." |
| `EmAtraso` | "Assinatura cancelada. A fatura vencida foi cancelada." |
| Com estorno `Concluido` ou `EmAndamento` | "Assinatura cancelada. Pedimos o estorno de R$ 179,00." |
| Com estorno `Pendente` | "Assinatura cancelada. O estorno de R$ 179,00 está em andamento. Acompanhe em Faturas." |

### D2. Página Assinatura depois de cancelar com estorno

- **Caso `TesteComEstorno`** (a conta segue no teste): alerta de informação no topo do `mat-card-content`, `div.flex.items-center.gap-3.rounded.p-4.mb-6.bg-light-info.text-info`, `role="status"`, ícone `info`: "Você cancelou a assinatura e pedimos o estorno. O teste segue até {trialTerminaEm}." Abaixo, o formulário de assinar volta, como hoje.
- A frase atual do formulário "A primeira cobrança vence no último dia do teste: você não perde os dias que faltam." **não pode aparecer** depois de um `TesteComEstorno` se a nova assinatura vencer no dia (ver Ajuste A2). Nesse caso: "Como você já usou o teste grátis, a cobrança vence no dia da assinatura."
- Bloco "Reativar assinatura" não aparece (sem `PagoAte`), como diz o §8.1.

### D3. Faturas

A tabela continua a mesma (`table.tabela`, 4 colunas). Muda só a coluna Situação, com esta ordem de leitura: `estorno` vence `status`.

| Dado | Texto na coluna Situação |
|---|---|
| `estorno = Concluido` ou `status = REFUNDED` | Estornada |
| `estorno = EmAndamento` ou `Pendente`, ou `status = REFUND_IN_PROGRESS` | Estorno em andamento |
| Os demais | Os textos de hoje (`statusFatura`) |

- **Mudança em relação ao §8.1:** o Dono vê um texto só, "Estorno em andamento", para `EmAndamento` e `Pendente`. "Em andamento" e "Em processamento" querem dizer a mesma coisa para quem lê, e nos dois casos o Dono não precisa fazer nada. A diferença fica para o Admin (D5).
- Com alguma fatura em "Estorno em andamento", aparece abaixo da tabela: `p.text-sm.text-muted.mt-2` "O prazo para o estorno chegar depende do banco ou da operadora do cartão."
- "Abrir fatura" continua na fatura estornada (o Asaas mostra o estorno lá).

### D4. Conta bloqueada

Mesmo `app-estado` de hoje, com ícone `lock`. Com `canceladaComEstorno`:

| Quem | Título | Texto | Ação |
|---|---|---|---|
| Dono | Assinatura cancelada | "Você cancelou a assinatura e pedimos o estorno. Seus dados estão guardados e os links dos seus clientes continuam funcionando. Acompanhe o estorno em Assinatura." | `mat-flat-button` "Assinar de novo" → `/configuracoes/assinatura` |
| Membro | Assinatura cancelada | "A assinatura da assessoria foi cancelada. Fale com o responsável pela conta." | — |

Sem `canceladaComEstorno`, os textos de hoje ficam como estão. "Assinar de novo" no lugar de "Assinar" deixa claro que é a mesma conta, com os dados de volta.

### D5. Admin → Contas → conta: bloco "Estornos"

- Fica entre os ajustes e o Histórico, com o mesmo formato do Histórico: `h3.font-semibold.mt-8.mb-2` "Estornos". Só aparece com pelo menos 1 estorno.
- Alerta, quando há estorno `NaoConcluido`: `div.flex.items-center.gap-3.rounded.p-4.mb-4.bg-light-error.text-error`, `role="status"`, ícone `error`: "Estorno não concluído depois de 10 tentativas. Faça o estorno pelo painel do Asaas. O aviso do Asaas fecha o registro aqui."
- Tabela `table.tabela` (lista curta, sem paginação, como Faturas) dentro de `div.relative.overflow-auto`:

| Coluna | Conteúdo |
|---|---|
| Pedido em | dd/mm/aaaa hh:mm |
| Cobrança | "Mensalidade" ou "Upgrade"; abaixo, `span.block.text-xs.text-muted` com o id da cobrança no Asaas, para achar no painel |
| Valor | `.valor` (à direita) |
| Situação | Etiqueta `STATUS`: `Concluido` → "Estornada" (`sucesso`); `EmAndamento` → "Em andamento no Asaas" (`info`); `Pendente` → "Tentando de novo" (`alerta`); `NaoConcluido` → "Não concluído" (`erro`) |
| Tentativas | "3 de 10" |
| Último erro | `span.text-xs.text-muted` com `erro`; vazio mostra "—" |

- **Histórico, registro `Estorno`:** a 2ª linha de hoje ("valor anterior → valor novo") não faz sentido para estorno. Para `tipo = "Estorno"`, mostrar "R$ 179,00 estornado · {detalhe}", com `detalhe` no formato "2 cobranças · prazo até 17/12/2026". O "Motivo" continua.

### D6. E-mail "Estorno solicitado"

Segue a regras-de-design §9 (`EmailModelo.cs`):

- Assunto: "Assinatura cancelada e estorno de R$ 179,00 pedido"
- Preheader: "O prazo para o valor voltar depende do banco ou da operadora do cartão."
- Título: "Pedimos o seu estorno"
- Texto: "Sua assinatura da Aralu foi cancelada e pedimos o estorno de R$ 179,00 no {Pix | cartão}." / "O prazo para o valor voltar depende do banco ou da operadora do cartão." / "Seus dados continuam guardados. Para voltar a usar, assine de novo."
- Botão: "Abrir assinatura" → `{PublicUrl}/configuracoes/assinatura`. Link alternativo abaixo.
- Rodapé: "Você recebe este e-mail porque cancelou a assinatura da Aralu."

### D7. Celular (< 960px)

- O diálogo já encosta embaixo abaixo de 640px (`_aralu.scss`). Em telas estreitas, "Manter assinatura" e "Cancelar e receber estorno" não cabem numa linha: o rodapé quebra em 2 linhas (`flex-wrap` do `mat-dialog-actions`) e o vermelho fica na linha de baixo, à direita, ao alcance do polegar. Conferir no print a 360px.
- O `dl` já é de 1 coluna. Nada de tabela no diálogo.
- Faturas: as 4 colunas cabem a 360px com "Estorno em andamento" quebrando em 2 linhas. Sem mudança.
- Admin: a tabela rola na horizontal (`overflow-auto`). Tela de uso no computador.

### D8. Acessibilidade

- O diálogo tem `aria-labelledby` no título (Material) e `ariaDescribedBy` apontando para a frase de abertura e o `dl`, para o leitor de tela ler a consequência antes dos botões.
- O foco inicial fica no X (`autoFocus: 'first-tabbable'` do `DIALOG_PEQUENO`), nunca no botão vermelho.
- O alerta do 409 usa `role="status"`; o de erro usa `role="alert"`. Os dois têm ícone e texto, nunca só cor.
- O ícone `lock` do item Acesso é decorativo (`aria-hidden="true"`); o texto já diz "Bloqueado".
- **Contraste que já falha hoje (não é deste card):** o `botao-perigo` (texto branco sobre `--mat-sys-error`, rgb(250 137 107)) fica em cerca de 2,4:1, abaixo de 4,5:1, e as etiquetas e alertas `bg-light-error text-error` / `bg-light-warning text-warning` ficam entre 1,5 e 2:1. Este card usa os dois. A correção é a P2 do mapa de design (estados com as cores do manual), que precisa de ok do humano (Proposta 1).

### D9. O que a tela precisa da API

| Tela | Dado | Rota |
|---|---|---|
| Diálogo | `caso`, `valorEstorno`, `formaPagamento`, `prazoEstornoAte`, `acessoAte`, `trialTerminaEm`, cobranças a estornar com origem e valor (A1), data da fatura vencida (A4) | `GET /assinatura/cancelamento` |
| Diálogo | `mensagem` pronta (A3), `caso`, `estorno.situacao`, 409 com a prévia nova | `POST /assinatura/cancelar` |
| Página e Conta bloqueada | `canceladaComEstorno` (A2) | `GET /assinatura` |
| Faturas | `estorno` | `GET /assinatura/faturas` |
| Admin | `estornos[]` com os campos de A5 | `GET /admin/contas/{contaId}/assinatura` |

### D10. Ajustes pedidos ao contrato

- **A1. Prévia com as cobranças a estornar.** `GET /cancelamento` ganha `cobrancasEstorno: [{ "origem": "Mensal" | "Upgrade", "valor": 149.00 }]` (sem id). A tela mostra "Mensalidade R$ 149,00 + upgrade R$ 30,00" quando há upgrade.
- **A2. `canceladaComEstorno` também no teste.** Verdadeiro depois de qualquer cancelamento com estorno (`Estorno` e `TesteComEstorno`) até a próxima assinatura, não só com a conta bloqueada. E confirmar a regra do vencimento ao assinar de novo ainda no teste, depois de um `TesteComEstorno`: vence no dia (o documento já usou o teste) ou no fim do teste? A frase do formulário depende disso (D2).
- **A3. Textos do toast em `mensagem`.** `POST /cancelar` devolve em `mensagem` os textos da tabela de toasts do D1. O frontend só mostra.
- **A4. Data da fatura vencida.** No caso `EmAtraso`, a prévia traz `vencidaEm` (data da fatura vencida), para a frase de abertura.
- **A5. Estornos no Admin.** Cada item de `estornos` ganha `origem` (`Mensal` | `Upgrade`), `cobrancaAsaasId` (o Admin precisa dele para achar a cobrança no painel do Asaas; a rota é só de Admin) e `concluidoEm`. `situacao` passa a ter `NaoConcluido`, calculado no servidor (10 tentativas sem sucesso), em vez de o frontend contar tentativas.
- **A6. `detalhe` do registro `Estorno`** no formato "2 cobranças · prazo até 17/12/2026" (D5).

### D11. Propostas (precisam de ok do humano; não entram neste card sem aprovação)

1. **Cores de estado e do botão de perigo com contraste AA (P2 do mapa).** Problema: o botão vermelho e os alertas deste diálogo ficam abaixo de 4,5:1. Proposta: as famílias de estado do manual (tom 700 sobre o 50) em `--color-error/warning/info/success` e no `--mat-sys-error`. Impacto: alto (o app inteiro). Esforço: P para as cores. **É mudança de token: precisa de ok do humano.**
2. **"Estorno não concluído" na lista de contas do Admin.** Problema: o Admin só vê o alerta abrindo a conta. Proposta: etiqueta `STATUS.erro` "Estorno não concluído" na linha da conta em Admin → Contas (e, se fizer sentido, e-mail ao Admin depois da 10ª falha). Impacto: médio (dinheiro de cliente parado). Esforço: P.

## 9. Critérios de aceite

1. Dono que assinou no teste, com 1ª cobrança vencida e paga em D, cancela em D+7: recebe estorno integral; a conta fica `Bloqueada` na hora para Donos e Membros.
2. Mesmo Dono cancela em D+8: não há estorno; a conta fica `Cancelada` e liberada até `PagoAte`.
3. Dono que pagou por Pix no 2º dia do teste e cancela no 10º dia: recebe estorno e segue em `Trial` até o fim do teste; depois, `Expirada`.
4. Mesmo Dono do critério 3 cancela no 21º dia (vencimento no 14º + 7): recebe estorno. No 22º: sem estorno.
5. Cancelar no teste sem pagamento continua sem cobrança e sem chamada de estorno ao Asaas.
6. Assinante na 2ª mensalidade (renovação) cancela 2 dias depois do pagamento: sem estorno.
7. Com upgrade pago dentro do prazo da contratação, cancelar estorna a contratação e a avulsa do upgrade; `valorEstorno` é a soma.
8. Com upgrade pago fora do prazo da contratação, cancelar não estorna nada e a conta usa o plano novo até `PagoAte`.
9. Com upgrade pendente ou downgrade agendado, cancelar remove a avulsa pendente e descarta o downgrade, como hoje.
10. A prévia mostra o caso, o valor e as datas. O texto do diálogo bate com o caso.
11. Prévia diz `Estorno`, mas o prazo acaba antes de confirmar: o cancelar responde 409 com a prévia nova e nada muda.
12. Dois pedidos de cancelar ao mesmo tempo geram um único `POST /refund` no Asaas.
13. Cancelar de novo depois do estorno responde 400 "Não há assinatura ativa para cancelar."
14. Asaas falha no estorno: o cancelamento vale, a conta fica bloqueada, a resposta traz `estorno.situacao = "Pendente"` e o job tenta de novo; com sucesso, a fatura mostra "Estornada".
15. Depois de 10 falhas, o job para e o Admin vê "Estorno não concluído".
16. Asaas falha ao desativar a recorrência: responde 502, nada muda na conta e nenhum estorno é pedido.
17. Aviso `PAYMENT_REFUNDED` de estorno pedido pelo cancelamento não muda a situação (no teste, continua `Trial`). O mesmo aviso repetido não muda nada.
18. Aviso `PAYMENT_REFUNDED` sem pedido de cancelamento (estorno no painel do Asaas) bloqueia a conta, como hoje.
19. Aviso `PAYMENT_CONFIRMED` ou `PAYMENT_RECEIVED` atrasado de uma cobrança estornada não ativa a conta, não muda `PagoAte` e não manda e-mail.
20. Depois do estorno, **Reativar** não aparece e `POST /reativar` responde 400. Assinar de novo cobra no dia, sem novo teste.
21. O histórico do Admin mostra o registro `Estorno` com quem cancelou, quando, o valor e o motivo.
22. **Permissão:** Membro recebe 403 em `GET /cancelamento` e `POST /cancelar`. O Dono da conta B só vê e cancela a assinatura da conta B: nenhuma rota aceita id de conta ou de cobrança, e cancelar na conta B não toca cobranças nem a assinatura da conta A.
23. Webhook sem `asaas-access-token` válido responde 401 e não muda nada.
24. Nenhum log e nenhuma resposta do estorno trazem nome, e-mail, telefone ou CPF/CNPJ. Em produção, `diagnostico` vem sempre `null`.
25. Os Donos recebem o e-mail "Estorno solicitado" uma vez por cancelamento.

## 10. Riscos

- **Pix sem saldo:** o estorno de Pix sai do saldo da conta Asaas da Aralu. Com saque automático, pode faltar saldo e o estorno fica pendente. Mitigação: nova tentativa de hora em hora e alerta ao Admin.
- **Taxas do Asaas:** o estorno devolve o valor integral ao cliente; a taxa da cobrança pode não voltar para a Aralu. Custo por cancelamento no prazo.
- **Uso repetido:** assinar, usar 7 dias, cancelar com estorno e assinar de novo. Cada ciclo dá até 7 dias sem pagar. Ver Pergunta 3.
- **Nomes e status do Asaas:** `REFUND_IN_PROGRESS`, `PAYMENT_REFUND_IN_PROGRESS` e `PAYMENT_REFUND_DENIED` precisam ser conferidos no sandbox antes de fechar o código.
- **Bloqueio na hora:** a equipe da conta perde o acesso no meio do trabalho. O texto do diálogo precisa deixar isso claro.
- **Assinaturas anteriores à migration:** sem `CobrancaContratacaoId`, não há estorno automático. Se houver assinante pago nos últimos 7 dias no deploy, o Admin estorna pelo painel do Asaas.
- **`PagaEm` é a hora do aviso, não a do pagamento:** aviso atrasado empurra o prazo para frente. Favorece o cliente; aceitável.
- **Cancelamento pela metade (já existe hoje):** se a recorrência for desativada no Asaas e a gravação local falhar, a conta fica `Ativa` aqui. Cancelar de novo resolve.

## 11. Tarefas

### dev-backend

- Migration `EstornoArrependimento` (§6.1) e `deploy/schema.sql` regerado.
- `IAsaas`/`AsaasHttp`: `EstornarCobrancaAsync` e `CobrancaAsync` (§6.2).
- `AssinaturaServico`:
  - `CancelamentoAsync` (prévia) com o cálculo do caso, do prazo e do valor (§5.1 a §5.3). Cálculo do prazo como método puro em `Assinatura` ou em classe de domínio, com testes unitários.
  - `CancelarAsync` com o caso confirmado, a ordem do §5.4, a marcação condicional e a auditoria. Recebe o id do usuário.
  - `ReprocessarEstornosPendentesAsync`, chamado no laço de `ControleDiarioAssinaturas`.
  - `ProcessarAsync`/`GuardarCobrancaAsync`: busca pelo `AsaasPaymentId`, avisos de estorno e proteção contra pagamento atrasado (§5.5).
  - `AssinarAsync` esvazia `CobrancaContratacaoId` ao criar assinatura nova; o aviso de pagamento grava.
  - `TrocarPlanoAsync`/`ProcessarUpgradeAsync` gravam `Origem = 'Upgrade'`.
- `AssinaturaEndpoints`: rota `GET /cancelamento`, corpo do `POST /cancelar`, 409 e o novo formato de resposta (§7).
- Campos novos em `SituacaoLeitura`, `FaturaLeitura` e `ContaAssinaturaLeitura`.
- `EmailsAssinatura.EstornoSolicitado` e o envio em `AvisosAssinaturaServico`.
- Na aprovação: registrar RF-129 em `docs/requirements.md` e ajustar o §7 da SPEC-062.

### dev-frontend

- `assinatura.client.ts`: `cancelamento()`, novo `cancelar({ caso })` e os tipos novos.
- `assinatura.page.ts`: prévia antes do diálogo, textos por caso, toast, tratamento do 409, status de estorno nas faturas.
- `conta-bloqueada.page.ts`: título e texto com `canceladaComEstorno`.
- `conta-admin.page.ts`: bloco "Estornos".
- Seguir a seção Design quando preenchida.

### qa

- Integração em `tests/Project.IntegrationTests/Conta/AssinaturaAsaasTests.cs` e `TrocaDePlanoTests.cs`, com `EstornarCobrancaAsync` e `CobrancaAsync` no Asaas simulado (`tests/Project.IntegrationTests/Suporte/AsaasDeTeste.cs`): critérios 1 a 21, 23 e 25.
- Unitários do cálculo do prazo: limites D+7 e D+8, pagamento antecipado, fuso de Brasília perto da meia-noite.
- Isolamento (critério 22) em `tests/e2e/specs/06-isolamento/isolamento.spec.ts` e no teste de integração de permissões.
- E2E do diálogo por caso em `tests/e2e/specs/02-assinaturas/ciclo.spec.ts`.
- Conferir no sandbox do Asaas (staging), nunca em produção: estorno de Pix e de cartão, status e avisos que chegam.
- Conferir logs e respostas sem dados pessoais (critério 24).

### ui-ux-design

- Diálogo de cancelamento com os 5 casos: hierarquia de valor, prazo e consequência; botão destrutivo no caso `Estorno`.
- Estados "Estorno em andamento", "Estorno em processamento" e "Estornada" na lista de faturas.
- Tela de conta bloqueada depois do estorno.
- Bloco "Estornos" no Admin.
- Revisar os textos do §8 e do e-mail.

## 12. Perguntas em aberto

1. **Renovações mensais:** o estorno vale só para a contratação (1ª cobrança paga de cada assinatura), como esta spec propõe, ou também para cada renovação paga há até 7 dias? O CDC fala da contratação; a decisão é de produto e jurídica.
2. **Dia da 1ª cobrança:** a decisão diz "só começa a ser cobrado depois do 14º dia". O código faz a 1ª cobrança vencer **no** 14º dia (último dia do teste). Manter assim, ou passar o vencimento para o 15º dia? Com a regra 2 do §5.2, o Dono não perde nada nos dois casos.
3. **Limite de estornos:** limitar o estorno de arrependimento a um por conta (ou por CPF/CNPJ) para evitar o uso repetido? Ou sempre estornar?
