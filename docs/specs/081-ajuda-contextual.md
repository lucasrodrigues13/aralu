# 081. Ajuda contextual: botão (?) em cada tela abrindo a seção do manual daquela tela

**Status: rascunho (28/11/2026).** Fonte: card #95 do Trello. Depende da [SPEC-080](080-manual-por-secoes.md) (card #80): os ids de seção vêm de lá e são os mesmos. Decisão do dono (28/11/2026): assim que o manual por seções existir, adicionar o botão que leva ao trecho do manual nas telas pertinentes. Usa o iframe do manual liberado no commit `efce5a05` (`X-Frame-Options SAMEORIGIN` só em `/manual/*`, em `src/frontend/Caddyfile`).

## 1. Identificador e nome

SPEC-081. Ajuda contextual: um botão (?) no topo de cada tela pertinente e nos modais de cadastro principais, que abre um painel lateral com o manual já na seção daquela tela.

## 2. Objetivo

Quem está numa tela e tem dúvida hoje precisa ir em **Principal › Manual de uso** e procurar o capítulo. Com o (?), um clique abre a parte certa do manual sem sair da tela e sem perder o que estava sendo preenchido.

Exemplo do card: no cadastro de evento, o (?) no canto abre a seção "Cadastrar e editar evento" (`tela-evento-cadastro`).

## 3. Fora do escopo

- O conteúdo do manual: é a SPEC-080.
- (?) nas telas sem login (RSVP, proposta, briefing, link do cliente, equipe, portaria, lead) e nas telas de acesso (entrar, cadastro, senha, convite). O público delas não é quem usa o app, e o manual é da assessoria.
- (?) em todo modal. Só os modais da tabela 5.5.
- Ajuda por campo (tooltip explicando cada campo), tour guiado, vídeo, chat.
- Saber quais seções foram abertas (métrica de uso). Não há registro nem chamada à API.
- Mudar o `Caddyfile` ou a CSP.

## 4. Atores e permissões

| Ator | Pode |
|---|---|
| Qualquer pessoa logada (Dono, membro de grupo, Admin operando uma conta) | Ver o (?) em toda tela que consegue abrir e que está no mapa (5.4). Abrir o painel e o manual. |
| Membro de grupo | O (?) segue a tela: se o guard não deixa abrir a tela, o (?) dela também não aparece. Nada novo a liberar. |
| Sistema | Sem regra no backend. O manual é estático. |

## 5. Comportamento

### 5.1. O componente `app-botao-ajuda`

1. Arquivo novo: `src/frontend/src/app/shared/ajuda/botao-ajuda.ts`.
2. Entrada obrigatória `secao`, do tipo `SecaoManual` (de `src/frontend/src/app/shared/ajuda/secoes-manual.ts`, criado pela SPEC-080). Não aceita texto livre: um id fora da lista não compila.
3. Desenho: `mat-icon-button` com o ícone `help`, `aria-label` "Ajuda: <título da seção>" e `matTooltip` "Ajuda desta tela" (provisório até a seção Design).
4. Clique: abre o painel de ajuda (5.3) na seção recebida.
5. Entrada opcional `origem`: `'tela'` (padrão) ou `'modal'`. Muda só o rodapé do painel (5.3, item 5).

### 5.2. Onde o botão fica

**Nas telas: no topo da casca, não em cada página.**

1. Não existe um componente de cabeçalho de página compartilhado. Cada página monta o próprio título num `mat-card` (`div.p-6` com `mat-card-title`, padrão do `docs/design-system.md` 5.1). Pôr o (?) página por página espalharia a regra por cerca de 35 arquivos.
2. Por isso o (?) fica uma vez só, no `mat-toolbar.topbar` de `src/frontend/src/app/layout/casca.component.ts`, à esquerda do botão de tema. É o "canto" de toda tela, no computador e no celular.
3. A casca descobre a seção pela rota atual:
   - a cada `NavigationEnd`, desce até o filho mais fundo da rota da casca e lê `routeConfig.path` (o **padrão** da rota, como `eventos/:id/convidados`);
   - procura esse padrão em `AJUDA_POR_ROTA` (5.4);
   - achou: mostra `<app-botao-ajuda [secao]="...">`; não achou: não mostra nada.
4. A casca nunca usa `router.url` para isso. O id do evento, da conta ou qualquer parâmetro da URL não entra na busca nem no link.

**Nos modais: na linha do título, ao lado do X.**

5. Nos modais da tabela 5.5, o `app-botao-ajuda` entra no `h2[mat-dialog-title]`, logo antes do `app-fechar-modal`, com `origem="modal"`.
6. O id vem da constante `AJUDA_POR_MODAL` do mesmo arquivo do mapa, nunca escrito direto no modal.

### 5.3. O que o (?) abre: painel lateral

Proposta (provisória até a seção Design): um **painel lateral à direita**, em cima da tela atual.

1. É um `MatDialog` preso à direita: `position: { top: '0', right: '0' }`, altura `100dvh`, largura `min(560px, 100vw)`, `panelClass: 'painel-ajuda'`. No celular (< 960px) ocupa a tela inteira.
2. Por que painel e não a tela de Ajuda: ir para `/ajuda` tira a pessoa da tela e, num modal, fecha o modal e perde o que foi digitado. Nova aba funciona, mas tira o foco do app e no celular é ruim. O painel funciona igual em página e em modal (um `MatDialog` abre por cima de outro).
3. Conteúdo:
   - título "Manual de uso" e, abaixo, o título da seção (de `SECOES_MANUAL`);
   - X no topo (`app-fechar-modal`);
   - um iframe com `src="/manual/index.html"` fixo, `title="Manual de uso da Aralu"`, e depois do `load` a casca do painel põe o hash: `iframe.contentWindow.location.hash = secao` (mesma origem). O manual inteiro carrega e rola até a seção, que aparece destacada pelo `:target` da SPEC-080.
4. Sem `DomSanitizer.bypassSecurityTrustResourceUrl`. O `src` do iframe é sempre o mesmo texto fixo; o id só entra pelo hash, e só se estiver em `SECOES_MANUAL`.
5. Rodapé:
   - **Abrir em nova aba**: `href="/manual/index.html#<id>"`, `target="_blank"`, `rel="noopener noreferrer"`;
   - **Ver no Manual de uso**: vai para `/ajuda?secao=<id>` e fecha o painel. Só aparece com `origem="tela"`. Com `origem="modal"` não aparece, para não fechar o modal por navegação;
   - **Fechar**.
6. Esc fecha. Ao fechar, o foco volta ao (?) (`restoreFocus` do `MatDialog`).
7. Clicar no (?) com o painel já aberto não abre um segundo painel: leva o painel aberto para a seção nova.
8. Navegar para outra rota fecha o painel (`closeOnNavigation`, padrão do `MatDialog`).

### 5.4. Mapa rota → seção (um arquivo só)

Arquivo novo: `src/frontend/src/app/shared/ajuda/ajuda-por-tela.ts`. É o único lugar que liga tela a seção. Tem três constantes:

- `AJUDA_POR_ROTA: Record<string, SecaoManual>`: padrão da rota (igual ao `path` em `app.routes.ts`) → id;
- `AJUDA_POR_MODAL`: nome do modal → id (5.5);
- `ROTAS_SEM_AJUDA: string[]`: rotas da casca que, por decisão, não têm (?).

`AJUDA_POR_ROTA`:

| Rota (`path`) | Tela | Seção |
|---|---|---|
| `hoje` | `pages/hoje/hoje.page.ts` | `tela-hoje` |
| `gestao-financeira` | `pages/gestao-financeira/gestao-financeira.page.ts` | `tela-gestao-financeira` |
| `eventos` | `pages/eventos/eventos.page.ts` | `tela-eventos` |
| `eventos/:id` | `pages/eventos/evento-home.page.ts` | `tela-evento-resumo` |
| `eventos/:id/convidados` | `pages/convidados/convidados.page.ts` | `tela-evento-convidados` |
| `eventos/:id/fornecedores` | `pages/eventos/evento-fornecedores.page.ts` | `tela-evento-fornecedores` |
| `eventos/:id/dinheiro` | `pages/dinheiro/evento-dinheiro.page.ts` | `tela-evento-financeiro` |
| `eventos/:id/contratos` | `pages/eventos/evento-contratos.page.ts` | `tela-evento-contratos` |
| `tarefas` | `pages/tarefas/tarefas.page.ts` | `tela-tarefas` |
| `clientes` | `pages/clientes/clientes.page.ts` | `tela-clientes` |
| `fornecedores` | `pages/fornecedores/fornecedores.page.ts` | `tela-fornecedores` |
| `agenda` | `pages/agenda/agenda.page.ts` | `tela-agenda` |
| `oportunidades` | `pages/oportunidades/oportunidades.page.ts` | `tela-oportunidades` |
| `leads-rsvp` | `pages/leads-rsvp/leads-rsvp.page.ts` | `tela-leads-rsvp` |
| `contratos-funil` | `pages/contratos-funil/contratos-funil.page.ts` | `tela-contratos-funil` |
| `orcamentos-funil` | `pages/orcamentos-funil/orcamentos-funil.page.ts` | `tela-orcamentos-funil` |
| `tarefas-funil` | `pages/tarefas-funil/tarefas-funil.page.ts` | `tela-tarefas-funil` |
| `relatorios-funil` | `pages/relatorios-funil/relatorios-funil.page.ts` | `tela-relatorios-funil` |
| `modelos-evento` | `pages/modelos-evento/modelos-evento.page.ts` | `tela-modelos-evento` |
| `modelos-evento/:id` | `pages/modelos-evento/modelo-evento-editor.page.ts` | `tela-modelo-evento-editor` |
| `contratos` | `pages/contratos/contratos.page.ts` | `tela-modelos-contrato` |
| `modelos-briefing` | `pages/modelos-briefing/modelos-briefing.page.ts` | `tela-modelos-briefing` |
| `modelos-roteiro` | `pages/modelos-roteiro/modelos-roteiro.page.ts` | `tela-modelos-roteiro` |
| `modelos-cronograma` | `pages/modelos-cronograma/modelos-cronograma.page.ts` | `tela-modelos-cronograma` |
| `modelos-inspiracoes` | `pages/modelos-inspiracoes/modelos-inspiracoes.page.ts` | `tela-modelos-inspiracoes` |
| `modelos-mensagens` | `pages/modelos-mensagens/modelos-mensagens.page.ts` | `tela-modelos-mensagens` |
| `modelos-servicos-funil` | `pages/modelos-funil/modelos-funil.page.ts` (`ModelosServicosFunilPage`) | `tela-modelos-servicos` |
| `modelos-orcamento-funil` | `pages/modelos-funil/modelos-funil.page.ts` (`ModelosOrcamentoFunilPage`) | `tela-modelo-orcamento` |
| `perfil` | `pages/perfil/perfil.page.ts` | `tela-perfil` |
| `configuracoes/assinatura` | `pages/assinatura/assinatura.page.ts` | `tela-assinatura` |
| `configuracoes/propostas` | `pages/configuracoes-propostas/configuracoes-propostas.page.ts` | `tela-propostas` |
| `configuracoes/equipe` | `pages/assistentes/assistentes.page.ts` | `tela-assistentes` |
| `configuracoes/grupos` | `pages/grupos/grupos.page.ts` | `tela-grupos` |
| `conta` | `pages/conta/area-usuario.page.ts` | `tela-minha-conta` |

`ROTAS_SEM_AJUDA`: `ajuda` (já é o manual), `sem-acesso` e `conta-bloqueada` (telas de aviso), `anexos`, `equipe` e `aniversarios` ("em breve"), `admin`, `admin/planos` e `admin/contas/:contaId` (internas, fora do manual). Rotas com `redirectTo` não contam: não mostram tela.

### 5.5. Modais com (?)

| Modal (`AJUDA_POR_MODAL`) | Arquivo | Seção |
|---|---|---|
| `NovoEventoDialog` | `pages/eventos/novo-evento.dialog.ts` | `tela-evento-cadastro` |
| `EventoFormPage` (Editar evento, abre em modal) | `pages/eventos/evento-form.page.ts` | `tela-evento-cadastro` |
| `AplicarModeloDialog` | `pages/eventos/aplicar-modelo.dialog.ts` | `tela-evento-aplicar-modelo` |
| `LinkClienteDialog` | `pages/eventos/link-cliente.dialog.ts` | `tela-evento-link-cliente` |
| `EquipeEventoDialog` | `pages/eventos/equipe-evento.dialog.ts` | `tela-evento-equipe-apoio` |
| `OportunidadeDialog` | `pages/oportunidades/oportunidades.page.ts` | `tela-oportunidade-cadastro` |

O `NovoEventoDialog` também abre pelo botão **+** da barra inferior do celular; o (?) vem junto, porque está no modal.

### 5.6. Critério de "tela pertinente"

Uma rota recebe o (?) quando cumpre os três itens:

1. Está dentro da casca (precisa de login) e é de quem usa a conta. Telas sem login e de acesso ficam de fora (seção 3).
2. É tela de trabalho: lista, detalhe, editor ou configuração. Tela de aviso, de "em breve", de redirecionamento ou o próprio manual ficam de fora.
3. Tem seção própria no Guia das telas da SPEC-080.

Um modal recebe o (?) quando é cadastro ou configuração principal de uma área e tem seção "Função" própria no Guia. Modal de confirmação, de leitura ou de passo pequeno (excluir, mover prazos, subitens, comprovante) não recebe.

Tela nova no app: entra em `AJUDA_POR_ROTA` (com seção nova na SPEC-080) ou em `ROTAS_SEM_AJUDA`. O teste do item 5.8 falha se ela não estiver em nenhum dos dois.

### 5.7. Tela de Ajuda abrindo numa seção

1. `src/frontend/src/app/pages/ajuda/manual.page.ts` (`/ajuda`) passa a aceitar `?secao=<id>`.
2. Se o valor estiver em `SECOES_MANUAL`, depois do `load` do iframe aplica o hash, como no painel. Se não estiver (vazio, id antigo, texto qualquer), ignora e mostra o manual do início. Sem mensagem de erro.
3. O link **Abrir em nova aba** da tela passa a levar o mesmo hash quando a seção é válida.
4. O `src` do iframe continua o texto fixo `/manual/index.html`.

### 5.8. Segurança

1. Os links do (?) só levam o id da seção, uma constante do código. Nunca levam id de evento, de conta, nome, e-mail, token ou qualquer parte de `router.url`.
2. `?secao=` é validado contra a lista fechada `SECOES_MANUAL` antes de ser usado. Valor fora da lista não chega ao iframe.
3. Sem `bypassSecurityTrust*`. O `src` do iframe é fixo; o hash é aplicado por `contentWindow.location.hash` com um id da lista.
4. Os iframes do manual (painel e `/ajuda`) ganham `sandbox="allow-same-origin"`: o manual não tem script (SPEC-080) e não precisa abrir janela nem navegar o app. `allow-same-origin` é necessário para a casca aplicar o hash.
5. "Abrir em nova aba" usa `rel="noopener noreferrer"`.
6. Cabeçalhos sem mudança: o app segue com `X-Frame-Options DENY` e `frame-ancestors 'none'`; só `/manual/*` tem `SAMEORIGIN` e `frame-ancestors 'self'`. A CSP ainda está em Report-Only; quem bloqueia de fato é o `X-Frame-Options`.
7. O card pede conferir em staging que o iframe abre depois do `efce5a05`. Entra como critério (item 12) e tarefa do qa.

### 5.9. Testes automatizados (frontend, vitest)

- Toda chave de `AJUDA_POR_ROTA` e de `ROTAS_SEM_AJUDA` existe como `path` nos filhos da casca em `app.routes.ts`.
- Todo filho da casca com `loadComponent` está em `AJUDA_POR_ROTA` ou em `ROTAS_SEM_AJUDA`, nunca nos dois.
- Os ids do mapa são `SecaoManual` (checado pelo tipo) e existem no `index.html` (teste de âncoras da SPEC-080).
- Casca: em `/eventos` mostra o (?) com `tela-eventos`; em `/eventos/123/convidados` mostra `tela-evento-convidados` e o link não contém `123`; em `/sem-acesso` não mostra o (?).
- Painel: o iframe tem `src="/manual/index.html"` e recebe o hash da seção; com `origem="modal"` não mostra "Ver no Manual de uso".
- `ManualPage`: `?secao=tela-eventos` aplica o hash; `?secao=x"><img src=x>` e `?secao=javascript:alert(1)` são ignorados.
- Ajustar `src/frontend/src/app/layout/casca.component.spec.ts` para o botão novo no topo.

## 6. Dados e migrations

Sem migration. Sem dado novo no banco. Nada guardado no navegador.

## 7. Contrato de API

Sem mudança de API. O contrato do componente (`secao`, `origem`) e o desenho do painel são provisórios até a seção Design.

## 8. Telas

- `src/frontend/src/app/layout/casca.component.ts`: (?) no `mat-toolbar.topbar`, escolhido pela rota.
- `src/frontend/src/app/pages/ajuda/manual.page.ts`: `?secao=`, hash no iframe e no "Abrir em nova aba", `sandbox`.
- Modais da tabela 5.5: (?) no título, ao lado do `app-fechar-modal` (`src/frontend/src/app/shared/fechar-modal.ts`).
- Novos em `src/frontend/src/app/shared/ajuda/`: `botao-ajuda.ts`, `painel-ajuda.dialog.ts`, `ajuda-por-tela.ts`. O `secoes-manual.ts` vem da SPEC-080.
- Estilo do painel (`.painel-ajuda`) em `src/frontend/src/styles/_aralu.scss`, se o template não tiver um drawer equivalente.

## Design (ui-ux-design)

_A preencher pelo ui-ux-design._

## 9. Critérios de aceite

1. Em cada rota de `AJUDA_POR_ROTA`, o topo da casca mostra o (?) à esquerda do botão de tema, com `aria-label` "Ajuda: <título da seção>".
2. Em `/ajuda`, `/sem-acesso`, `/conta-bloqueada`, telas "em breve", `/admin/*`, telas sem login e telas de acesso não há (?).
3. Clicar no (?) de `/eventos` abre o painel à direita com o manual rolado até "Eventos", destacada. O mesmo para cada linha da tabela 5.4.
4. No modal **Novo evento**, o (?) ao lado do X abre o painel em "Cadastrar e editar evento". Fechar o painel volta ao modal com os campos como estavam.
5. O mesmo vale para os outros modais da tabela 5.5, cada um na sua seção.
6. No painel aberto de um modal não aparece "Ver no Manual de uso". No painel aberto de uma tela, "Ver no Manual de uso" leva a `/ajuda?secao=<id>` com o manual na seção.
7. "Abrir em nova aba" abre `/manual/index.html#<id>` em aba nova, sem `window.opener`.
8. Esc fecha o painel e o foco volta ao (?). O painel é navegável por teclado e lido por leitor de tela (título do diálogo e do iframe).
9. No celular (< 960px) o (?) aparece no topo e o painel ocupa a tela inteira.
10. Em `/eventos/<id>/fornecedores`, o link do painel e o `?secao=` não contêm o id do evento nem outro dado da URL ou do usuário.
11. `/ajuda?secao=<qualquer coisa fora da lista>` abre o manual do início, sem erro e sem refletir o valor na página.
12. Em staging: `/ajuda` mostra o manual dentro da tela (não bloqueado); `/manual/index.html` responde `X-Frame-Options: SAMEORIGIN` e `/hoje` responde `X-Frame-Options: DENY`; o console não mostra violação de CSP do iframe do manual.
13. O `Caddyfile` não mudou. O código não usa `bypassSecurityTrust*` para o manual.
14. Os testes do item 5.9 passam. Criar uma rota nova na casca sem colocá-la no mapa ou em `ROTAS_SEM_AJUDA` faz o teste falhar.

## 10. Riscos

- **Depende da SPEC-080.** Sem as seções, o (?) abre o manual no topo. Mitigação: implementar depois da SPEC-080 ou no mesmo PR; o teste de âncoras pega id que falta.
- **Painel estreito.** O manual foi feito para A4. Mitigação: o CSS de 360px da SPEC-080.
- **Manual pesado.** O painel carrega o `index.html` inteiro com ~47 prints a cada abertura. O navegador guarda em cache depois da primeira vez; se ficar lento, avaliar com o ui-ux-design (pergunta 3).
- **Rota com padrão diferente.** Se alguém mudar o `path` em `app.routes.ts`, o (?) some daquela tela. Mitigação: teste do mapa contra as rotas.
- **Hash aplicado antes do load.** Se o hash for posto antes do `load`, a rolagem pode não acontecer. Mitigação: aplicar no evento `load` e testar.
- **Dois diálogos empilhados.** Painel sobre modal sobre a tela pode confundir o foco. Mitigação: `restoreFocus` e critério 8.

## 11. Tarefas

- **ui-ux-design**: preencher a seção Design: ícone e tooltip do (?), posição no topo, desenho do painel (largura, título, rodapé), comportamento no celular. Confirmar painel lateral em vez de navegar para `/ajuda` (pergunta 1).
- **dev-frontend**: `botao-ajuda.ts`, `painel-ajuda.dialog.ts`, `ajuda-por-tela.ts` com as tabelas 5.4 e 5.5 e `ROTAS_SEM_AJUDA`; (?) na casca e nos 6 modais; `?secao=` e `sandbox` na `ManualPage`; testes do item 5.9.
- **dev-backend**: nada.
- **qa**: percorrer cada tela do mapa e cada modal da tabela 5.5 em staging (computador e celular, claro e escuro), conferir a seção aberta, o teclado, o critério 10 (nada do usuário na URL) e os cabeçalhos e o iframe do critério 12.
- **Conteúdo do manual**: não muda nesta spec. Quem escreve as seções é o ui-ux-design, na SPEC-080.

## 12. Perguntas em aberto

1. Painel lateral (proposta) ou levar direto para a tela de Ajuda na seção? O painel não perde o que está no modal; a tela de Ajuda é mais simples.
2. O (?) fica no topo da casca (proposta, um lugar só) ou o dono quer ele ao lado do título de cada página?
3. O painel mostra o manual inteiro rolado até a seção (proposta) ou só a seção? Mostrar só a seção pede um HTML por seção ou script no manual, o que a SPEC-080 evita.
4. A lista de modais (5.5) está boa? Candidatos que ficaram de fora: Novo convite (`shared/convite-form.dialog.ts`), Contratar fornecedor (`ContratarDialog`), Nova tarefa (`pages/tarefas/tarefa-form.dialog.ts`) e Gerenciar estágios (`EstagiosFunilDialog`).
5. A pessoa da equipe de apoio e a portaria (telas sem login) devem ter alguma ajuda própria? A proposta é não, nesta versão.
