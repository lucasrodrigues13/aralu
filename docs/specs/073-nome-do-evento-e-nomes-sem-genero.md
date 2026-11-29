# 073. Editar evento: "Nome do evento" e nomes do casal sem gênero

**Status: aprovada para implementação (29/11/2026).** Fonte: card #86 do Trello. Revisa a regra de nome da edição de casamento da [SPEC-008](008-cadastro-completo-de-evento.md) v4 (§ regras, item "Na edição de casamento, o nome da noiva e o do noivo continuam opcionais: com os dois preenchidos, o nome do evento é a junção deles com `&`"). A criação não muda.

> **Contrato fechado pelo staff em 29/11/2026**, depois da seção Design. Vale o contrato desta spec com os ajustes abaixo. Propostas da seção Design marcadas "precisa de ok do humano" não entram.
>
> - Ajustes ao contrato: nenhum (seção Design D8).
> - Decisão do dono (29/11/2026): o nome do evento é **obrigatório** no `PUT /api/v1/eventos/{id}`. Sem `nome`, ou com `nome` vazio, responde 400 "Informe o nome do evento.". A regra antiga ("A & B" montado dos nomes do casal) sai da edição, e o critério 9 deixa de valer.


## 1. Identificador e nome

SPEC-073. Editar evento: o campo **Nome do evento** aparece e renomeia o evento; no casamento, **Nomes do casal** com **Nome 1** e **Nome 2**, sem gênero.

## 2. Objetivo

Hoje a edição de casamento (`evento-form.page.ts`) mostra só "Nome da noiva" e "Nome do noivo" (`primeiroNome` / `segundoNome`). O casamento criado pelo modal curto grava o nome do evento em `PrimeiroNome`; a edição esconde esse valor (`nomesDosNoivos` descarta o nome gravado quando ele é igual ao nome do evento) e os dois campos abrem vazios. Para renomear, a organizadora precisa digitar os nomes, e o nome vira "A & B" (`NomeDoEvento.Montar`). Com um só nome, o evento vira esse nome. Com os dois vazios, não salva ("Informe o nome.").

Decisão do dono (28/11/2026): fazer como está no card.

## 3. Fora do escopo

- O modal de criação (`novo-evento.dialog.ts`). Já pede um campo só (SPEC-008 v4).
- O papel do cliente "Noiva" / "Noivo" (`PapelCliente`, `PAPEIS` e `ROTULO_PAPEL` em `negocio.client.ts`). Continua como está.
- Renomear colunas ou campos da API. `PrimeiroNome` / `SegundoNome` e `primeiroNome` / `segundoNome` ficam com o mesmo nome.
- Renomear a oportunidade de origem. O nome do evento e o da oportunidade são independentes (o `{{nome_evento}}` do orçamento lê `Oportunidade.Nome`, em `OrcamentoFunilServico`).
- Textos de exemplo com "noiva" em planilhas (`PlanilhaRoteiro`, `PlanilhaConvites`), a lista de senhas comuns (`SenhaComumValidador`) e as personas do manual. Não são rótulos de campo.
- Os rótulos dos outros tipos do card #67 ("Nome da debutante", "Nome do aniversariante"...).

## 4. Atores e permissões

| Ator | Pode |
|---|---|
| Organizer (dona) | Abrir a edição, renomear o evento e preencher os nomes do casal. |
| Assistant | O mesmo, como hoje (`PUT /api/v1/eventos/{id}` é `Papeis.Equipe`). Com "só os dela" (SPEC-032 §6.4), só nos eventos em que está marcada. |
| Outra conta | Nada. `EventoServico.AtualizarAsync` busca com `ObterEventoAsync(contaId, id)`: evento de outra conta responde 404. |

## 5. Comportamento

### 5.1. Edição de casamento

1. A aba **Informações gerais** mostra **Nome do evento** (obrigatório), preenchido com o nome atual (`evento.nome`).
2. Abaixo, o grupo **Nomes do casal**, com **Nome 1** e **Nome 2**, opcionais.
3. Nome 1 e Nome 2 **não mudam** o nome do evento. O nome do evento é só o que está no campo **Nome do evento**.
4. Preenchimento de Nome 1 e Nome 2, nesta ordem:
   1. O valor gravado (`primeiroNome` / `segundoNome`), quando não é igual ao nome do evento (regra de hoje, para eventos criados pelo modal curto).
   2. Se o campo ficar vazio, os clientes do evento com papel Noiva ou Noivo, na ordem da lista, sem repetir: o primeiro vai para o Nome 1 livre, o seguinte para o Nome 2 livre.
   - Mudança em relação a hoje: o valor gravado vem antes do papel do cliente (hoje o papel vence e apaga o que a organizadora digitou). E dois clientes com o mesmo papel preenchem os dois campos (casal do mesmo gênero).
5. Ao salvar, o pedido leva `nome` (o campo **Nome do evento**), `primeiroNome` (Nome 1) e `segundoNome` (Nome 2).
6. Casamento antigo com o nome do evento copiado em `PrimeiroNome`: o Nome 1 abre vazio (item 4.1) e, ao salvar, `PrimeiroNome` fica nulo. O nome do evento não muda.

### 5.2. Edição dos outros tipos

1. O campo de nome continua um só, com o rótulo do card #67 (`camposDoTipo(tipo).rotuloNome`).
2. Ele passa a abrir com `evento.nome` (hoje abre com `primeiroNome`, que nesses tipos é igual).
3. Ao salvar, o pedido leva `nome` com esse valor. O backend grava `PrimeiroNome = nome` e `SegundoNome = nulo`, como hoje.

### 5.3. Regras no backend (`EventoServico.AtualizarAsync`)

1. Com `nome` no pedido (diferente de `null`):
   - `Texto.Limpo(nome)` vazio: 400 "Informe o nome do evento."
   - Mais de 200 caracteres: 400 "O nome do evento pode ter até 200 caracteres."
   - Quebra de linha ou caractere de controle: 400 "O nome do evento deve ter uma linha só."
   - Grava `Evento.Nome = nome`.
   - Casamento: grava `PrimeiroNome` e `SegundoNome` como vieram (limpos).
   - Outros tipos: `PrimeiroNome = nome`, `SegundoNome = nulo`.
2. Sem `nome` no pedido (`null`): regra de hoje (`NomeDoEvento.Montar`). Mantém a compatibilidade dos testes e de quem chama a API sem o campo.
3. `PrimeiroNome` e `SegundoNome` com mais de 120 caracteres: 400 "Cada nome pode ter até 120 caracteres." Vale na criação e na edição.
4. Na criação (`CriarAsync`), o limite de 200 caracteres também passa a valer para o nome montado.

### 5.4. Onde o novo nome aparece

O nome do evento é `Evento.Nome`. Renomear muda tudo o que já lê esse campo, sem código novo:
- Lista de eventos, cabeçalho do evento, busca e Hoje.
- Agenda: `DadosEf.SincronizarAgendaAsync` já copia `evento.Nome` para a descrição do compromisso.
- Link do cliente, RSVP, painel da equipe (SPEC-067) e e-mail do aviso de mudança (`AvisoMudancaEvento`).
- Renomear **não** é mudança avisada ao cliente (o aviso do card #83 trata só data, horário e local).

### 5.5. O que não muda (conferido no código)

- **Tags de contrato.** Nenhuma tag usa `primeiroNome`, `segundoNome`, noiva ou noivo. A lista é `Mesclagem.Campos` (`Project.Domain/Contratos/Contratos.cs`): `contratante_*`, `contratada_*`, `evento_*` (lidos da oportunidade), `contrato_*` e `data_hoje`. Modelos de contrato salvos continuam iguais.
- **Tags de orçamento, página de aceite e mensagens** (`ParametrosOrcamento`, `ParametrosMensagem.Todos` em `ModeloMensagem.cs`): não têm nome do casal. `{{nome_evento}}` lê a oportunidade.
- **Convites e link do cliente**: não leem `primeiroNome` / `segundoNome`.
- **Iniciais do cabeçalho** (`evento-home.page.ts`, `iniciais`): continuam usando `primeiroNome` / `segundoNome` e, sem eles, o nome do evento.
- **Diálogo do aviso de mudança** (`aviso-mudanca.dialog.ts`): já diz "o casal", sem gênero.

## 6. Dados e migrations

- **Não precisa de migration.** As colunas `Eventos."Nome"`, `"PrimeiroNome"` e `"SegundoNome"` já existem (`text`). Os limites de tamanho ficam na validação do serviço, sem mudar o banco.
- Nenhum dado é migrado. Casamentos antigos com o nome copiado em `PrimeiroNome` só se ajustam quando forem salvos (§5.1.6).

## 7. Contrato de API

**Provisório até a seção Design.**

| Rota | Método | Muda | Quem acessa |
|---|---|---|---|
| `/api/v1/eventos/{id}` | `PUT` | Request (`SalvarEvento`): campo novo `nome` (string, opcional). Response (`EventoDetalhe`) igual. | Organizer, Assistant (`Papeis.Equipe`), no evento da própria conta |
| `/api/v1/eventos/{id}/aviso-mudanca/previa` | `POST` | Recebe o mesmo `SalvarEvento`; aceita `nome` e ignora. | Igual |
| `/api/v1/eventos` | `POST` | Só os limites do §5.3.3 e 5.3.4. `nome` não é lido na criação. | Organizer, Assistant (`Papeis.Equipe`) |

Exemplo (casamento):

```json
{ "nome": "Casamento Ana e Bia", "primeiroNome": "Ana Souza", "segundoNome": "Bia Lima", "data": "2027-06-20", "...": "demais campos como hoje" }
```

Erros (corpo `ErroResposta` de hoje):

| Situação | Status | Mensagem |
|---|---|---|
| `nome` vazio ou só espaços | 400 | "Informe o nome do evento." |
| `nome` com mais de 200 caracteres | 400 | "O nome do evento pode ter até 200 caracteres." |
| `nome` com quebra de linha | 400 | "O nome do evento deve ter uma linha só." |
| `primeiroNome` ou `segundoNome` com mais de 120 caracteres | 400 | "Cada nome pode ter até 120 caracteres." |
| Evento não está em andamento | 400 | "O evento não está em andamento." (como hoje) |
| Evento de outra conta ou inexistente | 404 | "Indisponível." (como hoje) |
| Sem login | 401 | Como hoje |
| Papel sem acesso | 403 | Como hoje |

## 8. Telas

- `src/frontend/src/app/pages/eventos/evento-form.page.ts`
  - Casamento: troca "Nome da noiva" / "Nome do noivo" por **Nome do evento** (obrigatório) e o grupo **Nomes do casal** (**Nome 1**, **Nome 2**). `aria-label` iguais aos rótulos.
  - Outros tipos: o campo atual passa a ler e gravar o nome do evento.
  - O formulário ganha o controle `nome`. `pedido()` envia `nome`. Nome vazio não envia: marca o campo e mostra "Informe o nome do evento."
  - `preencherNoivos` passa a seguir o §5.1.4.
- `src/frontend/src/app/pages/eventos/noivos-do-evento.ts` e `noivos-do-evento.spec.ts`: a função `nomesDosNoivos` passa a devolver `{ nome1, nome2 }` com a ordem do §5.1.4 (nome sugerido: `nomesDoCasal`, no mesmo arquivo). Testes com casal do mesmo papel e com valor gravado vencendo o papel.
- `src/frontend/src/app/shared/campos-por-tipo.ts`: só o comentário de `rotuloNome` ("que pede noiva e noivo").
- Manual:
  - `src/frontend/public/manual/index.html`, seção 15.3: a linha "Nome do noivo" vira **Nomes do casal › Nome 2**; citar que **Nome do evento** renomeia o evento.
  - `docs/manual/fonte/roteiros/s33.js`, linha 7: `H.fill(p, 'Nome do noivo', ...)` passa a usar o rótulo **Nome 2**.

## Design (ui-ux-design)

28/11/2026. Fontes: `docs/design-system.md` (v5), `docs/marca/regras-de-design.md` (§7, linguagem inclusiva: "não presumir o casal") e o código de `evento-form.page.ts`, `novo-evento.dialog.ts` e `campos-por-tipo.ts`. Nenhum token, componente ou padrão novo. A SPEC-072 (#85) mexe no mesmo bloco e segue este desenho.

### D1. Layout da aba "Informações gerais"

O nome sobe para o topo da aba: é o que identifica o evento em todas as telas, e é o campo que a organizadora veio mudar. A foto desce para depois dos nomes.

**Casamento:**

```
┌ Informações gerais ─────────────────────────────────────┐
│ Nome do evento *                          [col-span-2]  │
│ [Casamento Ana e Bia                                 ]  │
│ Aparece na lista, na agenda e nos links dos clientes.   │
│                                                         │
│ Nomes do casal                            [col-span-2]  │
│ Opcional. Não mudam o nome do evento.                   │
│ Nome 1                    │ Nome 2                      │
│ [Nome e sobrenome      ]  │ [Nome e sobrenome        ]  │
│                                                         │
│ Foto                                      [col-span-2]  │
│ Data                      │ Horário do convite          │
│ … (resto como hoje)                                     │
└─────────────────────────────────────────────────────────┘
```

**Outros tipos:** um campo só no topo, com o rótulo do tipo (`campos().rotuloNome`), o mesmo asterisco e a mesma dica; depois Foto, Data e o resto como hoje.

### D2. Componentes e marcação

- Campo 5.2 (rótulo acima, `mat-form-field appearance="outline"`), dentro da grade `grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-4` que a aba já usa.
- **Nome do evento:** `div.campo.sm:col-span-2`; rótulo com o asterisco do modal de criação (`<span class="text-error" aria-hidden="true">*</span>`); `input` com `required`, `maxlength="200"` e `aria-label="Nome do evento"`; `mat-hint` com a dica.
- **Nomes do casal:** `fieldset.sm:col-span-2.grid.grid-cols-1.sm:grid-cols-2.gap-x-6.gap-y-4` sem borda nem margem; `legend.font-semibold.sm:col-span-2` "Nomes do casal" e, logo abaixo, `p.text-sm.text-muted.sm:col-span-2.m-0` com a dica. Cada nome é um campo 5.2 com `maxlength="120"`. O `fieldset` não é componente novo: é a marcação HTML do grupo, para o leitor de tela anunciar "Nomes do casal" antes de "Nome 1".

### D3. Textos finais

| Elemento | Texto |
|---|---|
| Rótulo (casamento) | Nome do evento |
| Placeholder | "Ex.: Casamento Ana e Bia" |
| Dica do nome (todos os tipos) | "Aparece na lista, na agenda e nos links dos clientes." |
| Título do grupo | Nomes do casal |
| Dica do grupo | "Opcional. Não mudam o nome do evento." |
| Rótulos | Nome 1 · Nome 2 |
| Placeholder de Nome 1 e Nome 2 | "Nome e sobrenome" (mostra o formato, sem presumir quem é quem) |
| Dica quando os nomes vieram dos clientes (§5.1.4, item 2) | "Preenchidos com os clientes do evento. Confira antes de salvar." (no lugar da dica do grupo) |
| Erro: nome vazio | "Informe o nome do evento." |
| Erro: nome longo (só se a API recusar; o `maxlength` já impede) | "O nome do evento pode ter até 200 caracteres." |
| Erro: Nome 1 ou 2 longo (idem) | "Cada nome pode ter até 120 caracteres." |

A dica "Aparece… nos links dos clientes" avisa, sem alarme, que renomear muda o que o cliente vê no link e no RSVP (§5.4).

### D4. Estados

| Momento | O que acontece |
|---|---|
| Abrindo | Como hoje: o formulário abre com os dados do evento. O Nome do evento já vem preenchido com `evento.nome`. |
| Nomes vindos dos clientes | `GET /eventos/{id}/clientes` chega depois. Só preenche Nome 1 ou Nome 2 se o campo **ainda estiver vazio e sem toque** (`pristine`): nunca apaga o que a organizadora começou a digitar. |
| Salvar com o nome vazio | O formulário não envia. O `mat-tab-group` volta para "Informações gerais" (`selectedIndex = 0`), o campo fica marcado (`markAsTouched`) com o `mat-error`, e o foco vai para ele. Sem isso, quem está na aba Detalhes ou Locais toca em Salvar e nada parece acontecer. |
| Erro da API | Como hoje (toast de erro com `mensagemDeErro`). O formulário continua aberto, com o que foi digitado. |
| Sucesso | Como hoje. Renomear sozinho não abre o aviso de mudança ao cliente (critério 12). |

Não há estado vazio: o nome é obrigatório e sempre existe.

### D5. Celular (< 960px)

- A grade vira 1 coluna abaixo de `sm`: Nome 1 fica em cima de Nome 2.
- O nome no topo da aba é o primeiro campo visível ao abrir a edição, sem rolar.
- O título e a dica do grupo cabem em 1 linha cada a 360px.

### D6. Acessibilidade

- `aria-label` igual ao rótulo em cada campo ("Nome do evento", "Nome 1", "Nome 2"); o `fieldset` com `legend` dá o contexto "Nomes do casal" a Nome 1 e Nome 2.
- O asterisco é `aria-hidden`; o obrigatório chega ao leitor de tela pelo `required` do `input`.
- A dica do nome fica em `mat-hint` (ligada ao campo pelo `aria-describedby` do Material); a do grupo fica no `fieldset`, lida junto com o `legend`.
- Erro com `mat-error`, com a frase de correção.
- Nenhum rótulo, dica ou placeholder fala em noiva ou noivo (critério 10).

### D7. O que a tela precisa da API

| Dado | Rota |
|---|---|
| `nome`, `primeiroNome`, `segundoNome`, `tipo` do evento | `GET /api/v1/eventos/{id}` (existe) |
| Clientes do evento com o papel, para o preenchimento do §5.1.4 | `GET /api/v1/eventos/{id}/clientes` (existe) |
| Salvar `nome`, `primeiroNome` e `segundoNome` | `PUT /api/v1/eventos/{id}` (§7) |

### D8. Ajustes pedidos ao contrato

Nenhum. O contrato do §7 atende a tela.

### D9. Propostas (precisam de ok do humano; não entram neste card sem aprovação)

1. **"Nome do evento" na edição de todos os tipos.** Problema: na edição do aniversário, o campo diz "Nome do aniversariante", mas guarda o nome do evento ("Aniversário de 50 anos do João"); com a §5.2 isso fica mais visível. Proposta: na edição, o rótulo é sempre "Nome do evento"; o rótulo do tipo fica só na criação, onde o nome digitado vira o nome do evento. Impacto: médio (o rótulo diz o que o campo guarda). Esforço: P. Mexe nos rótulos do card #67, que a §3 deixou fora: **precisa de ok do humano.**
2. **Papel do cliente sem gênero.** Problema: os papéis "Noiva" e "Noivo" do cliente (§3) presumem o casal, o que a marca pede para evitar. Proposta: acrescentar o papel "Casal" (ou "Pessoa do casal"), mantendo "Noiva" e "Noivo" para quem já usa, e aceitar os três no preenchimento de Nome 1 e Nome 2. Impacto: médio (linguagem inclusiva no cadastro de cliente). Esforço: P a M (muda o `PapelCliente`). É regra de produto: **precisa de ok do humano.**

## 9. Critérios de aceite

1. Casamento criado no modal como "Ana & Bia" abre a edição com **Nome do evento** = "Ana & Bia" e Nome 1 e Nome 2 vazios (sem clientes com papel Noiva ou Noivo).
2. Trocar o nome para "Casamento Ana e Bia" e salvar grava o nome novo. A lista, o cabeçalho e o compromisso da agenda mostram o nome novo.
3. Preencher Nome 1 "Ana" e Nome 2 "Bia" e salvar não muda o nome do evento. Ao reabrir, Nome 1 = "Ana" e Nome 2 = "Bia".
4. Evento com dois clientes de papel Noiva abre com os dois nomes, um em cada campo.
5. Nome 1 gravado "Ana" e cliente de papel Noiva "Ana Souza": abre com "Ana".
6. Nome do evento vazio não grava: a tela mostra o erro e a API responde 400 "Informe o nome do evento."
7. Nome do evento com 201 caracteres responde 400. Nome 1 com 121 responde 400.
8. Aniversário abre com o nome do evento no campo "Nome do aniversariante". Renomear grava e `primeiroNome` fica igual ao nome.
9. `PUT /api/v1/eventos/{id}` sem `nome`, com `primeiroNome` "Ana" e `segundoNome` "Bruno" num casamento, grava "Ana & Bruno" (regra de hoje).
10. A edição do evento não mostra "noiva" nem "noivo" em nenhum rótulo.
11. Um modelo de contrato com todas as tags de `Mesclagem.Campos` gera o mesmo texto antes e depois da mudança.
12. Renomear não abre o diálogo de aviso de mudança ao cliente (a prévia não tem mudança).
13. **Permissão:** com login de outra conta, `PUT /api/v1/eventos/{id}` com `nome` responde 404 e o nome do evento não muda.
14. Assistente "só os dela" não renomeia evento em que não está marcada.
15. O nome do evento e os nomes do casal não aparecem em log da aplicação nem em URL.

## 10. Riscos

- **Conflito com a SPEC-072.** As duas mexem em `SalvarEvento`, `EventoServico.AtualizarAsync` e no bloco de nome de `evento-form.page.ts`. Ver ordem de merge na entrega.
- **Casamento antigo perde a cópia do nome em `PrimeiroNome`** ao salvar (§5.1.6). Sem efeito visível: o nome do evento continua o mesmo e as iniciais passam a sair do nome.
- **Duas regras de nome na API** (com e sem `nome`). Aceito para não quebrar testes e chamadas antigas. Pode sair depois, quando nada mais chamar sem `nome`.
- **Script do manual quebra** se o rótulo mudar e o `s33.js` não for ajustado.
- **Limite de 200 na criação** recusa nome que hoje passa. Improvável no uso real.

## 11. Tarefas

- **dev-backend**
  - `SalvarEvento` ganha `string? Nome = null` (no fim do record, para não mudar as chamadas posicionais).
  - Regras do §5.3 em `AtualizarAsync`; limites em `CriarAsync`.
  - Testes: unitários das regras de nome (novo caminho e caminho antigo, mantendo os de `RegrasNegocioTests`); integração em `NegocioFluxoTests` (renomear casamento, nomes do casal não mudam o nome, erros do §7, agenda com o nome novo); isolamento em `IsolamentoContasTests` (PUT de outra conta).
- **dev-frontend**
  - Telas do §8, conforme a seção Design.
  - Testes de `noivos-do-evento.spec.ts` e do formulário (nome vazio não envia; casamento envia `nome`, `primeiroNome`, `segundoNome`).
  - Manual: `index.html` (seção 15.3) e `docs/manual/fonte/roteiros/s33.js`.
- **ui-ux-design**
  - Ordem e disposição de **Nome do evento** e **Nomes do casal** na aba Informações gerais (grupo com título ou dois campos soltos).
  - Texto de ajuda, se houver (ex.: "Os nomes do casal não mudam o nome do evento").
- **qa**
  - Critérios 1 a 15, inclusive o 13 com duas contas.
  - Regressão: criar casamento e outros tipos; aviso de mudança (card #83); contrato do funil com tags.
  - Atualizar `docs/testes/e2e-matriz.md`.

## 12. Perguntas em aberto

Nenhuma.
