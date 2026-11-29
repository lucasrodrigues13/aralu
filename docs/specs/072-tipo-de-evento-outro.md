# 072. Tipo de evento "Outro" com nome livre

**Status: rascunho (28/11/2026).** Fonte: card #85 do Trello. Segue a regra de campos por tipo do card #67 (`src/frontend/src/app/shared/campos-por-tipo.ts`, sem spec própria) e o padrão de "Outro" com texto livre que já existe na origem do lead (`OrigensFunil.Outro` + `Oportunidade.FonteOutro`, SPEC-031 §6.4).

## 1. Identificador e nome

SPEC-072. Tipo de evento "Outro": a organizadora escolhe "Outro", digita o nome do tipo (ex.: "Bodas de prata", "Chá revelação") e o evento usa um conjunto padrão de campos.

## 2. Objetivo

O tipo é obrigatório e só tem cinco opções (`TipoEvento`: `Casamento`, `QuinzeAnos`, `Aniversario`, `Corporativo`, `Formatura`). Quem organiza outro tipo de evento escolhe um tipo errado. A opção "Outro" com nome livre resolve isso sem criar um tipo novo para cada caso.

Decisão do dono (28/11/2026): só a opção "Outro", configurável pela organizadora. "Outro" não tem os campos específicos dos outros tipos; usa um conjunto padrão.

## 3. Fora do escopo

- Bodas e Chá revelação como tipos próprios. Quem quiser usa "Outro" e digita o nome.
- Campos específicos por nome livre (ex.: "Bodas" pedir dois nomes). Todo "Outro" usa o mesmo conjunto.
- Lista de nomes livres reaproveitáveis (sugestões, autocompletar). Cada evento guarda o seu texto.
- Trocar o tipo de um evento já criado. Hoje a edição não muda o tipo (`EventoServico.AtualizarAsync` usa `evento.Tipo`) e continua assim. Só o nome livre do "Outro" pode ser editado.
- Filtrar por nome livre. O filtro por tipo traz todos os "Outro"; a busca por nome do evento continua igual.
- Modelo de evento com nome livre. O modelo do tipo "Outro" não tem nome livre (o nome do modelo já é livre).

## 4. Atores e permissões

| Ator | Pode |
|---|---|
| Organizer (dona) | Criar evento "Outro" com nome livre, editar o nome livre, filtrar por "Outro". Escolher "Outro" na oportunidade e no modelo de evento. |
| Assistant | O mesmo que hoje nas telas de evento, oportunidade e modelo (`Papeis.Equipe`). Com "só os dela" (SPEC-032 §6.4), só nos eventos em que está marcada. |
| Visitante do formulário público de lead | Escolher "Outro" e digitar o nome do tipo, como escolhe os outros tipos hoje. |
| Outra conta | Nada. Todo acesso continua filtrado pela conta (`ComConta`, `ObterEventoAsync(contaId, id)`, `ObterOportunidadeAsync(contaId, id)`). |

## 5. Comportamento

### 5.1. Valor e rótulo

1. `TipoEvento` ganha o valor `Outro` (último da lista). A coluna `Tipo` já é texto (`HasConversion<string>()` em `Mapa.cs`) e não tem `CHECK`: o valor novo não pede migration.
2. O rótulo "Outro" aparece só na lista de escolha. Depois de escolhido, o evento mostra o **nome livre** no lugar do rótulo do tipo (lista, cabeçalho, agenda, tags).
3. Uma regra única monta o texto do tipo: tipo diferente de `Outro` usa o rótulo atual ("15 anos", "Aniversário"...); `Outro` usa o nome livre; `Outro` sem nome livre (só em dado antigo ou inválido) mostra "Outro". Mesmo padrão de `OrigensFunil.Texto(fonte, outro)`.

### 5.2. Nome livre

1. Obrigatório quando o tipo é `Outro`. Sem ele, não grava: "Informe o tipo do evento."
2. De 1 a 40 caracteres depois de tirar os espaços das pontas (`Texto.Limpo`). Acima disso: "O tipo do evento pode ter até 40 caracteres." 40 cabe no chip, na linha da lista e no nome do lead ("Bodas de prata Marina").
3. Uma linha só: recusa quebra de linha, tab e outros caracteres de controle ("Use só letras, números e pontuação no tipo do evento.").
4. Tipo diferente de `Outro`: o nome livre que vier no pedido é ignorado e gravado como nulo.
5. Pode repetir o nome de um tipo existente (ex.: "Casamento"). Não bloqueia.

### 5.3. Campos padrão do "Outro"

Em `campos-por-tipo.ts`, os cinco tipos compartilham: nome, data, horário do convite, orçamento, convidados estimados, tempo de festa, um horário de início, o local principal (`recepcao`), foto, tags, agenda e assistentes. O que é específico: o segundo local (`cerimonia`, só Casamento e Formatura) e padrinhos/damas (só Casamento).

O "Outro" usa só o que é comum, com rótulos neutros:

| Campo (`CamposDoTipo`) | Valor do "Outro" | Por quê |
|---|---|---|
| `rotuloNome` | "Nome do evento" | O texto do Casamento e do "tipo não escolhido" (`TUDO`). Não supõe homenageado. |
| `doisLocais` | `false` | 3 dos 5 tipos têm um local só. Segundo local é específico. |
| `rotuloLocal` | "Local do evento" | Igual a `UM_LOCAL`. |
| `rotuloInicio` | "Início do evento" | Igual ao Corporativo. "Festa" supõe festa; um chá ou uma palestra não é. |
| `padrinhosEDamas` | `false` | Específico do Casamento. |

Ficam iguais aos outros tipos: data, horário do convite, orçamento, convidados estimados, tempo de festa, URL do site, assistentes, tags, agenda e foto.

No backend, o "Outro" é tipo de um local só:
- `EventoDaOportunidade.UmLocal` passa a incluir `TipoEvento.Outro` (o local da oportunidade vai para a recepção).
- `AvisoMudancaEvento.RotulosDosLocais` já devolve `null` para tipos fora da lista: não muda.

### 5.4. Onde o "Outro" aparece

| Lugar | Arquivo atual | O que muda |
|---|---|---|
| Novo evento (chips de tipo) | `pages/eventos/novo-evento.dialog.ts` | Chip "Outro". Ao escolher, aparece o campo **Tipo do evento** (obrigatório) antes do nome. |
| Editar evento | `pages/eventos/evento-form.page.ts` | Evento "Outro" mostra o campo **Tipo do evento** com o nome livre, editável. Campos conforme §5.3. |
| Lista de eventos (cartão e filtro) | `pages/eventos/eventos.page.ts` | O cartão mostra o nome livre. O filtro ganha "Outro" (traz todos). |
| Cabeçalho do evento | `pages/eventos/evento-home.page.ts` | Mostra o nome livre no lugar do tipo. |
| Resumo na agenda | `pages/agenda/agenda.page.ts` | Hoje mostra o valor cru (`QuinzeAnos`). Passa a usar o texto do tipo (§5.1.3), em todos os tipos. |
| Oportunidade (modal e cartão) | `pages/oportunidades/oportunidades.page.ts` | Opção "Outro" e campo **Qual evento?** quando escolhida. O cartão mostra o nome livre. O filtro ganha "Outro". |
| Oportunidade vira evento (card #66) | `oportunidades.page.ts` (`criarEvento`) e `EventoDaOportunidade.Completar` | O nome livre vai junto para o novo evento. |
| Formulário público de lead | `pages/lead-publico/lead-publico.page.ts` | Opção "Outro" e campo **Qual evento?**. Lead nasce "Bodas de prata Marina". |
| Modelos de evento | `pages/modelos-evento/modelos-evento.page.ts`, `modelo-evento-editor.page.ts`, `importar-tarefas-modelo.dialog.ts` | Opção "Outro". Sem nome livre. Modelo "Outro" aplica em qualquer evento "Outro" (`ModeloImportacaoServico` compara só `Tipo`). |
| Tag de contrato `{{evento_tipo}}` | `ContratoPreenchimento.RotuloTipo` | Usa o texto do tipo da oportunidade (nome livre no "Outro"). |
| Tag `{{tipo_evento}}` (orçamento, página de aceite, mensagens) | `ParametrosOrcamento.RotuloTipo` | Idem. Hoje `Outro` cairia em `""`. |
| Nome do lead público | `OportunidadeServico.RotuloTipoLead` | Idem. |
| Link do cliente, RSVP, equipe, portaria | `link-cliente`, `rsvp`, `equipe-publica`, `portaria` | Nada: essas telas não mostram o tipo (conferido no código). |
| Estatísticas e relatórios do funil | `RelatorioFunilServico` e estatísticas de eventos | Nada: não agrupam por tipo. |

As três funções `RotuloTipo`/`RotuloTipoLead` repetidas no backend viram uma só, com o nome livre. Os quatro `rotuloTipo` do frontend (`eventos.page.ts`, `evento-home.page.ts`, `modelos-evento.page.ts`, `ROTULO_TIPO` de `oportunidades.page.ts`) viram uma função só, junto de `TIPOS` em `core/negocio.client.ts`.

### 5.5. Por que a oportunidade entra

As tags de contrato e de orçamento leem o tipo da **oportunidade** (`Oportunidade.TipoEvento`), não do evento. E o card #66 cria o evento a partir da oportunidade. Sem o "Outro" na oportunidade, o lead de bodas fica sem tipo, as tags saem em branco e o nome livre não chega ao evento. `TIPOS` também é uma lista única usada nas três telas.

## 6. Dados e migrations

- **Precisa de migration.** Nome sugerido: `TipoDeEventoOutro`. **Não é destrutiva**: só acrescenta colunas que aceitam nulo.
  - `Eventos."TipoOutro"`: `text`, nulo, `HasMaxLength(40)`.
  - `Oportunidades."TipoEventoOutro"`: `text`, nulo, `HasMaxLength(40)`.
- Domínio: `Evento.TipoOutro` (`Project.Domain/Eventos/Evento.cs`) e `Oportunidade.TipoEventoOutro` (`Project.Domain/Funil/Oportunidade.cs`), como `Oportunidade.FonteOutro`.
- `ModeloEvento` não ganha coluna.
- Nenhum dado existente muda. Nenhum evento antigo vira "Outro".
- Regra do texto do tipo (§5.1.3): função nova no domínio, ao lado de `TipoEvento` (ex.: `TipoEventoTexto.Rotulo(TipoEvento? tipo, string? outro)` em `Project.Domain/Eventos/`, arquivo novo).
- `deploy/schema.sql` regerado.

## 7. Contrato de API

**Provisório até a seção Design.**

Todas as rotas já existem. Só ganham campos. Mesmas permissões de hoje.

| Rota | Método | Muda | Quem acessa |
|---|---|---|---|
| `/api/v1/eventos` | `POST` | Request: `tipo` aceita `"Outro"`; campo novo `tipoOutro` (string, obrigatório se `tipo = "Outro"`). | Organizer, Assistant (`Papeis.Equipe`) |
| `/api/v1/eventos/{id}` | `PUT` | Request: `tipoOutro` (usado só se o evento for "Outro"). `tipo` continua ignorado na edição. | Organizer, Assistant (`Papeis.Equipe`), no evento da própria conta |
| `/api/v1/eventos/{id}/aviso-mudanca/previa` | `POST` | Recebe o mesmo `SalvarEvento`; aceita `tipoOutro` e ignora (não é mudança avisada). | Igual |
| `/api/v1/eventos` | `GET` | Response (`EventoResumo`): campo novo `tipoOutro`. Filtro `?tipo=Outro` aceito. | `ComAcesso`, com o escopo da SPEC-032 |
| `/api/v1/eventos/{id}` | `GET` | Response (`EventoDetalhe`): campo novo `tipoOutro`. | Igual |
| `/api/v1/oportunidades` e `/api/v1/oportunidades/{id}` | `POST`, `PUT` | Request: `tipoEvento` aceita `"Outro"`; campo novo `tipoEventoOutro`. | Organizer, Assistant (`Papeis.Equipe`) |
| `/api/v1/oportunidades`, `/api/v1/oportunidades/{id}` | `GET` | Response (`OportunidadeLeitura`): campo novo `tipoEventoOutro`. Filtro `tipoEvento=Outro` aceito. | Igual |
| `/api/v1/public/leads/{contaId}` | `POST` | Request (`LeadPublicoPedido`): `tipoEvento` aceita `"Outro"`; campo novo `tipoEventoOutro`. Response não muda. | Público, com os limites atuais (`publico-ip`, `lead-conta`) |
| `/api/v1/modelos`, `/api/v1/modelos/{id}` | `POST`, `PUT` | `tipo` aceita `"Outro"` (já aceita pelo `Enum.IsDefined`). Sem campo novo. | Organizer, Assistant (`Papeis.Equipe`) |

Exemplo (criar):

```json
{ "tipo": "Outro", "tipoOutro": "Bodas de prata", "primeiroNome": "Bodas de prata de Rosa e Luís", "data": "2027-03-10" }
```

Erros (corpo `ErroResposta` de hoje):

| Situação | Status | Mensagem |
|---|---|---|
| `tipo = "Outro"` sem `tipoOutro` (ou só espaços) | 400 | "Informe o tipo do evento." |
| `tipoOutro` com mais de 40 caracteres | 400 | "O tipo do evento pode ter até 40 caracteres." |
| `tipoOutro` com quebra de linha ou caractere de controle | 400 | "Use só letras, números e pontuação no tipo do evento." |
| `tipo` fora da lista | 400 | "Escolha o tipo do evento." (evento) / "Tipo de evento inválido." (oportunidade, lead) — como hoje |
| Evento ou oportunidade de outra conta, ou inexistente | 404 | "Indisponível." — como hoje |
| Sem login | 401 | Como hoje |
| Papel sem acesso | 403 | Como hoje |

Os mesmos erros valem para `tipoEventoOutro` na oportunidade e no lead público.

## 8. Telas

- `src/frontend/src/app/core/negocio.client.ts`: `TIPOS` ganha `{ valor: 'Outro', rotulo: 'Outro' }`. `EventoResumo` e `EventoDetalhe` ganham `tipoOutro`; `Oportunidade` ganha `tipoEventoOutro`. Função única para o texto do tipo.
- `src/frontend/src/app/shared/campos-por-tipo.ts`: entrada `Outro` conforme §5.3.
- `src/frontend/src/app/pages/eventos/novo-evento.dialog.ts`: chip "Outro" (ícone em `ICONES`, hoje cai em `'event'`); campo **Tipo do evento** obrigatório quando "Outro"; validação de vazio e de 40 caracteres antes de enviar; `tipoOutro` no pedido; `NovoEventoDados` ganha `tipoOutro` (card #66).
- `src/frontend/src/app/pages/eventos/evento-form.page.ts`: evento "Outro" mostra **Tipo do evento** com o valor salvo; envia `tipoOutro`.
- `src/frontend/src/app/pages/eventos/eventos.page.ts`: cartão com o texto do tipo; filtro com "Outro".
- `src/frontend/src/app/pages/eventos/evento-home.page.ts`: cabeçalho com o texto do tipo.
- `src/frontend/src/app/pages/agenda/agenda.page.ts`: resumo do evento usa o texto do tipo, não o valor cru.
- `src/frontend/src/app/pages/oportunidades/oportunidades.page.ts`: modal com "Outro" e **Qual evento?** (como `fonteOutro`); cartão e filtro; `criarEvento` passa `tipoOutro`.
- `src/frontend/src/app/pages/lead-publico/lead-publico.page.ts`: "Outro" e **Qual evento?**.
- `src/frontend/src/app/pages/modelos-evento/*`: só a opção "Outro" na lista (vem de `TIPOS`).

## Design (ui-ux-design)

_A preencher pelo ui-ux-design._

## 9. Critérios de aceite

1. Criar evento com tipo "Outro" e tipo "Bodas de prata" grava e abre o resumo com "Bodas de prata" no cabeçalho.
2. Criar evento "Outro" sem o tipo digitado responde 400 "Informe o tipo do evento." e não grava.
3. `tipoOutro` com 41 caracteres responde 400. Com 40, grava. Com quebra de linha, responde 400.
4. Evento "Outro" mostra só um local ("Local do evento"), "Início do evento" e não mostra padrinhos e damas, na criação e na edição.
5. Na edição, trocar o tipo livre para "Chá revelação" grava e aparece na lista, no cabeçalho e na agenda. O `tipo` continua `Outro`.
6. Evento de outro tipo com `tipoOutro` no pedido grava `TipoOutro` nulo.
7. A lista de eventos mostra o nome livre no cartão. O filtro "Outro" traz todos os eventos "Outro" e só eles.
8. O resumo da agenda mostra "15 anos" (não `QuinzeAnos`) e o nome livre no "Outro".
9. Oportunidade "Outro" com "Bodas de ouro": `{{evento_tipo}}` no contrato do funil e `{{tipo_evento}}` no orçamento e na página de aceite saem "Bodas de ouro". Em HTML, o valor sai escapado (`<b>` vira texto).
10. Oportunidade "Outro" contratada vira evento "Outro" com o mesmo nome livre e o local na recepção.
11. Lead público com "Outro" e "Chá revelação" nasce com o nome "Chá revelação <contato>". Sem o texto, 400.
12. Modelo de evento "Outro" é criado e aplicado num evento "Outro". Não aplica em evento de outro tipo (404, como hoje).
13. Eventos e oportunidades existentes continuam com o mesmo tipo e o mesmo texto em todas as telas e tags.
14. **Permissão:** com login de outra conta, `GET` e `PUT /api/v1/eventos/{id}` de um evento "Outro" respondem 404, e a lista e o filtro "Outro" não trazem eventos da outra conta. O mesmo para `/api/v1/oportunidades/{id}`.
15. Assistente "só os dela" não vê nem edita evento "Outro" em que não está marcada.
16. O nome livre não aparece em log da aplicação nem em URL (só o valor `Outro` no filtro).

## 10. Riscos

- **Conflito com a SPEC-073.** As duas mexem em `SalvarEvento`, `EventoServico.AtualizarAsync` e no bloco de nome de `evento-form.page.ts`. Ver ordem de merge na entrega.
- **`switch` sem `Outro`.** Há três `RotuloTipo` e um `UmLocal` com lista fechada. Esquecer um deixa tag em branco ou local no lugar errado. Mitigação: função única e teste por tipo.
- **Texto livre vindo do público.** Entra no funil e nas tags. Mitigação: limite de 40, sem caracteres de controle, Angular escapa na tela, `ParametrosOrcamento.Trocar` e `Mesclagem.Preencher` já usam `HtmlEncode` em HTML.
- **Filtro por nome livre.** Não existe. Se a organizadora tiver muitos "Outro", só a busca por nome ajuda.
- **Grafias diferentes** ("Bodas", "bodas de prata", "Bodas Prata"). Aceito: não há lista para unificar.
- **Lista de tipos cresce na tela pública.** "Outro" aparece no formulário de lead de todas as contas.

## 11. Tarefas

- **dev-backend**
  - `TipoEvento.Outro`; `Evento.TipoOutro`, `Oportunidade.TipoEventoOutro`; mapeamento com `HasMaxLength(40)`; migration `TipoDeEventoOutro`; `deploy/schema.sql` regerado.
  - Validação do §5.2 em `EventoServico.CriarAsync` e `AtualizarAsync`, em `OportunidadeServico` (salvar e lead público) e em `LeadPublicoPedido`.
  - `tipoOutro` em `SalvarEvento`, `EventoResumo`, `EventoDetalhe`, `EventoLinha` (`DadosEf.ListarEventosAsync`) e `EventoMapeamento`; `tipoEventoOutro` em `OportunidadeLeitura` e no salvar.
  - Função única do texto do tipo, usada em `ContratoPreenchimento`, `ParametrosOrcamento` e `OportunidadeServico.RotuloTipoLead`.
  - `EventoDaOportunidade.UmLocal` com `Outro`; `Completar` copia o nome livre se o pedido não trouxer.
  - Testes: unitários da função de texto e do `UmLocal`; integração em `NegocioFluxoTests` (criar, editar, filtrar, erros do §7), `FunilFluxoTests` (oportunidade, lead público, tags), `ContratoPreenchimentoTests` e `ParametrosOrcamentoTests`; isolamento em `IsolamentoContasTests`.
- **dev-frontend**
  - Telas do §8, conforme a seção Design.
  - Função única do texto do tipo; trocar os quatro `rotuloTipo` locais por ela.
  - Testes de `campos-por-tipo` (entrada `Outro`), da função de texto e da validação do campo no novo evento.
- **ui-ux-design**
  - Onde fica o campo **Tipo do evento** no novo evento e na edição, rótulo e exemplo ("Ex.: Bodas, Chá revelação").
  - Ícone do chip "Outro".
  - Como o nome livre longo (40) cabe no cartão da lista e no cartão da oportunidade.
  - Campo **Qual evento?** no modal da oportunidade e no formulário público.
- **qa**
  - Critérios 1 a 16, inclusive o 14 com duas contas.
  - Regressão dos cinco tipos atuais: criação, edição, locais, tags de contrato e de orçamento.
  - Atualizar `docs/testes/e2e-matriz.md` com os casos do "Outro".
  - Texto para o manual (`docs/manual/fonte` e `src/frontend/public/manual/index.html`), em seção sobre criar evento.

## 12. Perguntas em aberto

1. O formulário público de lead deve mostrar "Outro"? Esta spec diz que sim, porque `TIPOS` é uma lista única e o lead vira evento (card #66). Se o dono não quiser texto livre do visitante, o "Outro" sai só dessa tela.
