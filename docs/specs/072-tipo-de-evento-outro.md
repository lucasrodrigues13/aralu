# 072. Tipo de evento "Outro" com nome livre

**Status: aprovada para implementação (29/11/2026).** Fonte: card #85 do Trello. Segue a regra de campos por tipo do card #67 (`src/frontend/src/app/shared/campos-por-tipo.ts`, sem spec própria) e o padrão de "Outro" com texto livre que já existe na origem do lead (`OrigensFunil.Outro` + `Oportunidade.FonteOutro`, SPEC-031 §6.4).

> **Contrato fechado pelo staff em 29/11/2026**, depois da seção Design. Vale o contrato desta spec com os ajustes abaixo. Propostas da seção Design marcadas "precisa de ok do humano" não entram.
>
> - Ajustes ao contrato: nenhum (seção Design D10). Toda leitura de evento usada pela agenda também devolve `tipoOutro`.
> - Merge depois do #86 (SPEC-073): a branch é atualizada com a staging antes do código.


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

28/11/2026. Fontes: `docs/design-system.md` (v5), `docs/marca/regras-de-design.md` e o código de `novo-evento.dialog.ts`, `evento-form.page.ts`, `eventos.page.ts`, `evento-home.page.ts`, `oportunidades.page.ts` e `lead-publico.page.ts`. **Feito depois da SPEC-073 (#86) e em cima dela:** a edição usa o bloco de nome no topo da aba desenhado lá (SPEC-073, Design D1). Nenhum token, componente ou padrão novo: o campo de texto livre segue o "Origem → Outro → De onde veio?" que a oportunidade já tem.

### D1. Textos finais

| Elemento | Texto |
|---|---|
| Chip e opção de lista | Outro |
| Campo livre na criação, na oportunidade e no lead público | **Qual tipo de evento?** (pergunta, como o "De onde veio?" da origem; não repete o "Tipo do evento" dos chips logo acima) |
| Campo livre na edição do evento (não tem chips) | **Tipo do evento** |
| Placeholder | "Ex.: Bodas de prata, chá revelação" |
| Contador (`mat-hint align="end"`) | "{n}/40" |
| Dica na edição (`mat-hint`) | "Aparece no lugar de "Outro" na lista e no evento." |
| Dica no modelo de evento "Outro" | "Vale para todos os eventos do tipo Outro, qualquer que seja o nome." |
| Erro: vazio | "Informe o tipo do evento." |
| Erro: acima de 40 (só se a API recusar; o `maxlength="40"` já impede) | "O tipo do evento pode ter até 40 caracteres." |
| Erro: caractere de controle (só ao colar texto com tab) | "Use só letras, números e pontuação no tipo do evento." |
| Nome do evento no "Outro" (`rotuloNome`) | Nome do evento |
| Local (`rotuloLocal`) e início (`rotuloInicio`) | Local do evento · Início do evento |

### D2. Novo evento (`novo-evento.dialog.ts`)

```
Tipo do evento *
[♥ Casamento] [✦ 15 anos] [🎂 Aniversário] [💼 Corporativo] [🎓 Formatura] [📅 Outro]

(só com "Outro" escolhido)
Qual tipo de evento? *                         [col-span-2]
[Ex.: Bodas de prata, chá revelação            ]     0/40

Nome do evento *                               [col-span-2]
Data              │ Horário
Convidados        │ Local do evento
Cliente                                        [col-span-2]
```

- Chip "Outro" por último, com o ícone `event` (`mat-icon[matChipAvatar]`), o mesmo que hoje é o ícone de reserva de `ICONES`: um evento genérico, sem supor festa, homenageado ou casal. Entra explícito em `ICONES`.
- "Qual tipo de evento?" aparece logo abaixo dos chips, antes do nome: é a resposta ao "qual tipo", e o nome vem depois, como nos outros tipos. Campo 5.2 com asterisco (`<span class="text-error" aria-hidden="true">*</span>`), `required`, `maxlength="40"` e contador.
- Trocar de "Outro" para outro chip esconde o campo e não envia `tipoOutro`; o texto digitado fica guardado na tela, caso ela volte para "Outro".
- Os campos seguem a tabela do §5.3: um local só ("Local do evento"), sem padrinhos e damas.
- Com o card #66 (oportunidade que vira evento), o campo já vem preenchido com o `tipoEventoOutro` da oportunidade.

### D3. Editar evento (`evento-form.page.ts`)

Evento "Outro", aba "Informações gerais", no bloco de nome da SPEC-073:

```
Nome do evento *                               [col-span-2]
[Bodas de prata de Rosa e Luís                       ]
Aparece na lista, na agenda e nos links dos clientes.

Tipo do evento *          │
[Bodas de prata        ]  │
Aparece no lugar de…  14/40

Foto · Data · … (como na SPEC-073)
```

- "Tipo do evento" ocupa 1 coluna no computador (o texto tem até 40 caracteres) e fica logo abaixo do nome.
- O tipo em si (`Outro`) não muda na edição (§3). Os outros tipos não mostram esse campo.
- Salvar com o campo vazio segue a regra da SPEC-073 (D4): volta para a aba "Informações gerais", marca o campo e põe o foco nele.

### D4. Onde o nome livre aparece

| Lugar | Como |
|---|---|
| Lista de eventos (`eventos.page.ts`) | Linha de apoio abaixo do nome (`span.block.text-xs.text-muted`), com o texto do tipo. Essa linha ganha `whitespace-normal`: a célula do nome é `whitespace-nowrap` e, sem isso, um tipo de 40 letras alarga a coluna. O nome do evento continua numa linha. |
| Filtro "Tipo" da lista de eventos e da oportunidade | Opção "Outro" por último, depois dos 5 tipos ("Todos" continua primeiro). |
| Cabeçalho do evento (`evento-home.page.ts`) | "Bodas de prata · {data}", no lugar do rótulo do tipo. |
| Agenda (diálogo do evento) | Subtítulo "Evento · Bodas de prata". Os outros tipos passam a mostrar o rótulo ("15 anos"), não o valor cru. |
| Cartão da oportunidade | "Bodas de prata · {data prevista}". Quebra em 2 linhas se precisar; não corta com reticências (o texto é curto e cortar esconde a informação). |
| Modelos de evento | Opção "Outro" na lista de tipos, com a dica do D1 quando escolhida. Na lista de modelos, o tipo aparece como "Outro". |

### D5. Oportunidade e formulário público de lead

- **Modal da oportunidade:** abaixo do select "Tipo" (bloco "Evento"), com "Outro" escolhido, aparece "Qual tipo de evento?" no mesmo formato do "De onde veio?" da origem: campo 5.2, placeholder e contador do D1. Não tem asterisco: na oportunidade o tipo é opcional, mas com "Outro" o texto é obrigatório (mesma regra do `fonteOutro`), com o erro "Informe o tipo do evento.".
- **Formulário público de lead** (`lead-publico.page.ts`, dentro de `app-pagina-publica`, sempre tema claro): mesmo campo, abaixo de "Tipo de evento", com o mesmo texto. É a única tela pública com o campo.
- **Pergunta 1 da §12:** do lado da experiência, recomendo **mostrar** "Outro" no formulário público. Sem ele, quem organiza bodas escolhe um tipo errado ou deixa em branco, e o erro chega à oportunidade e às tags. A decisão é do dono.

### D6. Estados

| Momento | O que aparece |
|---|---|
| Campo livre vazio ao criar ou salvar | `mat-error` "Informe o tipo do evento." no campo. Na criação, o botão "Criar evento" continua habilitado e a validação roda ao tocar nele, como no nome. |
| Erro da API | Como hoje em cada tela (toast de erro no evento e na oportunidade; mensagem no formulário público). |
| Dado antigo "Outro" sem nome livre | O texto do tipo mostra "Outro" (§5.1.3). Na edição, o campo abre vazio e pede o tipo ao salvar. |
| Lista e filtro | Sem estado novo: o filtro "Outro" sem resultado usa o "Nada encontrado" de hoje. |

### D7. Celular (< 960px)

- Os 6 chips quebram em 2 ou 3 linhas a 360px, como os 5 de hoje. "Outro" fica por último, ainda na área do polegar.
- O campo livre ocupa a largura toda. Com o teclado aberto, o contador fica visível abaixo do campo.
- Lista e cartão: o tipo longo quebra em 2 linhas, sem rolagem lateral.

### D8. Acessibilidade

- `aria-label` igual ao rótulo ("Qual tipo de evento?" / "Tipo do evento").
- O campo aparece logo depois dos chips na ordem do DOM: o Tab seguinte, depois de escolher "Outro", cai nele. O foco **não** pula sozinho ao escolher o chip, para não desorientar quem navega pelo teclado.
- O contador fica em `mat-hint` (o Material liga ao campo); o leitor de tela lê "14/40" junto com a dica.
- O ícone do chip é decorativo (o texto "Outro" já diz o tipo).
- Erro com `mat-error` e frase de correção.

### D9. O que a tela precisa da API

| Tela | Dado | Rota |
|---|---|---|
| Lista e filtro de eventos | `tipo`, `tipoOutro`; filtro `?tipo=Outro` | `GET /api/v1/eventos` |
| Cabeçalho, edição, agenda | `tipo`, `tipoOutro` | `GET /api/v1/eventos/{id}` |
| Criar e editar | `tipoOutro` | `POST /api/v1/eventos`, `PUT /api/v1/eventos/{id}` |
| Oportunidade (modal, cartão, filtro, vira evento) | `tipoEventoOutro` | `/api/v1/oportunidades` |
| Lead público | `tipoEventoOutro` | `POST /api/v1/public/leads/{contaId}` |

### D10. Ajustes pedidos ao contrato

Nenhum. O contrato do §7 atende as telas. Só um registro: a agenda abre o evento pelo `GET /api/v1/eventos/{id}`, que já ganha `tipoOutro`; se o diálogo da agenda usar outra leitura, ela também precisa do campo.

### D11. Propostas (precisam de ok do humano; não entram neste card sem aprovação)

1. **Sugestões dos tipos já usados.** Problema: "Bodas", "bodas de prata" e "Bodas Prata" viram três tipos diferentes (Riscos). Proposta: o campo livre vira `mat-autocomplete` com os nomes de "Outro" já usados na conta, sem impedir texto novo (o padrão de busca do design-system 5.3). Impacto: médio (grafia única e menos digitação no celular). Esforço: M (precisa de uma rota que liste os nomes usados). Está fora do escopo da §3: **precisa de ok do humano.**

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
