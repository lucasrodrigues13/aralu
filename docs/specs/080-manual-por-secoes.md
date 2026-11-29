# 080. Manual de uso por seções: uma seção por tela, com finalidade e exemplo prático

**Status: rascunho (28/11/2026).** Fonte: card #80 do Trello. Decisão do dono (28/11/2026): implementar conforme o card; a versão do manual está quase fechada. A [SPEC-081](081-ajuda-contextual.md) (card #95) aponta para as seções definidas aqui e usa os mesmos ids.

## 1. Identificador e nome

SPEC-080. Manual de uso por seções: um **Guia das telas** dentro do manual atual, com uma seção por tela ou área do app, cada uma com endereço próprio e estável.

## 2. Objetivo

Hoje o manual é uma história contada em capítulos (Helena, o Ateliê Flor de Lis e o casamento de Beatriz e Gustavo). É bom para quem segue do começo ao fim. É ruim para quem está numa tela e quer saber só para que ela serve.

O Guia das telas resolve isso. Cada seção diz para que serve a tela, o que dá para fazer nela e traz um exemplo prático tirado da mesma história. Cada seção tem um id fixo, para o botão (?) da SPEC-081 abrir direto nela.

A história fica como está. O Guia é uma consulta rápida que aponta para o capítulo da história com o passo a passo completo.

## 3. Fora do escopo

- Reescrever os capítulos da história. Eles só ganham ids e links (seção 5.5).
- Aplicar as pendências abertas de `docs/manual/pendencias.md` nos capítulos da história e refazer prints. Podem ir junto se der tempo, mas não são critério de aceite (pergunta 4).
- Novos roteiros de captura (`s61.js` em diante). O Guia reaproveita os prints que já existem em `src/frontend/public/manual/shots/`.
- Busca dentro do manual, versão em outro idioma, manual por perfil de usuário.
- O botão (?) nas telas: é a SPEC-081.
- Telas de administração da plataforma (`/admin/*`): são internas e não entram no manual.

## 4. Atores e permissões

| Ator | Pode |
|---|---|
| Qualquer pessoa logada (Dono, membro de grupo, Admin) | Ler o manual inteiro em **Principal › Manual de uso** (`/ajuda`) ou em `/manual/index.html`. O conteúdo é o mesmo para todos. |
| Membro de grupo (Assistente) | Lê também as seções de telas que não vê. Cada seção diz quem vê a tela (linha "Quem vê"), para a pessoa entender por que não acha o item no menu. |
| Sem login | `/manual/index.html` já é um arquivo estático público, como hoje. Por isso o manual não pode ter dado pessoal real (seção 5.7). |

## 5. Comportamento

### 5.1. Formato de entrega

1. O manual continua com **uma fonte só**: `src/frontend/public/manual/index.html`, servido em `/manual/index.html`.
2. Não vira várias páginas. Um arquivo com âncoras basta: o PDF sai do mesmo HTML, não precisa de etapa de build e a regra de `X-Frame-Options SAMEORIGIN` do `src/frontend/Caddyfile` já cobre `/manual/*`.
3. Cada seção do Guia tem endereço próprio: `/manual/index.html#<id>`. Exemplo: `/manual/index.html#tela-eventos`.
4. O PDF continua gerado pelos roteiros: `docs/manual/fonte/roteiros/pdf.js` lê o mesmo `index.html` e grava `docs/manual/manual-de-utilizacao-aralu.pdf`. Os links internos (`href="#..."`) viram links clicáveis no PDF.
5. O manual continua **sem JavaScript**. Âncoras, destaque da seção e leitura no celular são só HTML e CSS. Isso mantém a CSP do `/manual/*` como está (`script-src 'self'`, sem exceção nova) e funciona igual no PDF.
6. Nenhum recurso externo novo. Só as fontes do Google que já estão no `<head>` e já são permitidas pela CSP.

### 5.2. Onde o Guia entra no manual

1. Novo bloco **Guia das telas**, logo depois da Parte 4 (capítulo 23) e antes dos capítulos complementares.
2. Organização por grupo do menu, na mesma ordem da casca (`src/frontend/src/app/layout/casca.component.ts`):
   - um `h1` por grupo, com `<span class="num">Guia das telas</span>` (quebra de página no PDF, como os capítulos);
   - um `h2` por tela;
   - um `h3` por função que tem endereço próprio (os modais da tabela 5.4 marcados com "função").
3. O **Sumário** ganha o bloco "Guia das telas" com os grupos. Todos os itens do Sumário viram links para os ids.
4. **Como usar este manual** ganha um parágrafo: dá para seguir a história na ordem ou consultar o Guia das telas; o botão (?) de cada tela abre a seção dela.

### 5.3. Modelo de cada seção

Toda seção do Guia segue o mesmo molde. Os blocos reaproveitam as classes que o manual já tem (`bloco objetivo`, `bloco contexto`, `ui`).

```html
<section class="tela" id="tela-eventos">
  <h2>Eventos</h2>
  <p class="onde"><b>Onde:</b> Gestão de Eventos › Eventos. <b>Quem vê:</b> Dono e grupos com o módulo Eventos.</p>
  <div class="bloco objetivo"><b class="rot">Para que serve</b>Uma ou duas frases.</div>
  <h3 class="sub">O que dá para fazer</h3>
  <ul class="funcoes">
    <li><span class="ui">Novo evento</span>: para que serve, em uma linha.</li>
    …
  </ul>
  <div class="bloco contexto"><b class="rot">Exemplo prático</b>Duas a quatro frases com a história.</div>
  <p class="passo"><b>Passo a passo completo:</b> <a href="#cap-15">capítulo 15, Nasce o evento</a>.</p>
</section>
```

Regras do texto:

1. **Para que serve**: o problema que a tela resolve, não a lista de campos. Até 2 frases.
2. **O que dá para fazer**: uma linha por ação ou botão, com o nome exato da tela em `span.ui` e a finalidade. Sem passo a passo.
3. **Exemplo prático**: sempre a história que já existe (Helena, Bianca, Beatriz, Gustavo, Larissa, Pedro, os fornecedores da tabela "Personagens e cenário"), com os mesmos dados e datas. Nada de personagem novo sem necessidade.
4. **Passo a passo completo**: link para o capítulo ou subcapítulo da história. Tela sem capítulo (por exemplo, Configurações › Propostas) aponta para o trecho mais próximo ou fica sem a linha.
5. Print: opcional. Se houver, reaproveita um arquivo de `shots/`. Não é obrigatório criar print.
6. Frase curta, português do Brasil, nomes de botão iguais aos da tela atual (inclusive as mudanças listadas em `pendencias.md`, "Padronização de interface").

### 5.4. Lista de seções e ids

Esta tabela é o contrato com a SPEC-081. A coluna "Rota" usa o caminho das rotas em `src/frontend/src/app/app.routes.ts`.

**Principal** (`guia-principal`)

| Id | Título | Rota ou origem | Passo a passo |
|---|---|---|---|
| `tela-hoje` | Hoje | `hoje` | cap. 1 (A tela Hoje), 8.4 |
| `tela-gestao-financeira` | Gestão Financeira | `gestao-financeira` | cap. 14, 23.1 |

**Gestão de Eventos** (`guia-gestao-eventos`)

| Id | Título | Rota ou origem | Passo a passo |
|---|---|---|---|
| `tela-eventos` | Eventos (lista e estatísticas) | `eventos` | 15.1, 23.4, complementar C |
| `tela-evento-cadastro` | Função: cadastrar e editar evento | modais `NovoEventoDialog` e `EventoFormPage` | 15.1, 15.3 |
| `tela-tarefas` | Tarefas | `tarefas` | 16.3 |
| `tela-clientes` | Clientes | `clientes` | cap. 13, complementar C |
| `tela-fornecedores` | Serviços e Fornecedores | `fornecedores` | 4.1, 4.2 |

**O evento por dentro** (`guia-evento`)

| Id | Título | Rota ou origem | Passo a passo |
|---|---|---|---|
| `tela-evento-resumo` | Resumo do evento (com tarefas e o menu Mais) | `eventos/:id` | cap. 15, 16, 23 |
| `tela-evento-aplicar-modelo` | Função: aplicar modelo | modal `AplicarModeloDialog` | 15.2 |
| `tela-evento-link-cliente` | Função: link do cliente | modal `LinkClienteDialog` | cap. 20 |
| `tela-evento-equipe-apoio` | Função: equipe de apoio | modal `EquipeEventoDialog` | cap. 22 |
| `tela-evento-convidados` | Convidados do evento | `eventos/:id/convidados` | cap. 21 |
| `tela-evento-fornecedores` | Fornecedores do evento | `eventos/:id/fornecedores` | cap. 17 |
| `tela-evento-financeiro` | Financeiro do evento | `eventos/:id/dinheiro` | cap. 18, 23.1 |
| `tela-evento-contratos` | Contratos do evento | `eventos/:id/contratos` | cap. 19 |

**Agenda** (`guia-agenda`)

| Id | Título | Rota ou origem | Passo a passo |
|---|---|---|---|
| `tela-agenda` | Minha Agenda | `agenda` | 16.3 |

**Funil de Vendas** (`guia-funil`)

| Id | Título | Rota ou origem | Passo a passo |
|---|---|---|---|
| `tela-oportunidades` | Oportunidades (quadro, estágios, briefing, retorno, descarte) | `oportunidades` | cap. 6 a 9, 11 |
| `tela-oportunidade-cadastro` | Função: nova e editar oportunidade | modal `OportunidadeDialog` | 7.2, 8.1 |
| `tela-leads-rsvp` | Oportunidades de RSVP | `leads-rsvp` | 21.5 |
| `tela-contratos-funil` | Contratos | `contratos-funil` | cap. 12 |
| `tela-orcamentos-funil` | Orçamentos | `orcamentos-funil` | cap. 10 |
| `tela-tarefas-funil` | Tarefas do Funil | `tarefas-funil` | 8.3 |
| `tela-relatorios-funil` | Relatórios | `relatorios-funil` | 23.4 |

**Modelos** (`guia-modelos`)

| Id | Título | Rota ou origem | Passo a passo |
|---|---|---|---|
| `tela-modelos-evento` | Modelos de Evento (lista) | `modelos-evento` | cap. 5, 23.2 |
| `tela-modelo-evento-editor` | Função: editor do modelo de evento | `modelos-evento/:id` | cap. 5 |
| `tela-modelos-contrato` | Modelos de Contrato | `contratos` | 3.3 |
| `tela-modelos-briefing` | Modelos de Briefing | `modelos-briefing` | 4.3 |
| `tela-modelos-roteiro` | Modelos de Roteiro | `modelos-roteiro` | 4.4 |
| `tela-modelos-cronograma` | Modelos de Cronograma | `modelos-cronograma` | 4.5 |
| `tela-modelos-inspiracoes` | Modelos de Inspirações | `modelos-inspiracoes` | 4.6 |
| `tela-modelos-mensagens` | Modelos de Mensagens | `modelos-mensagens` | 4.7 |
| `tela-modelos-servicos` | Modelos de Serviços | `modelos-servicos-funil` | 3.1 |
| `tela-modelo-orcamento` | Modelo de Orçamento | `modelos-orcamento-funil` | 3.2 |

**Configurações e conta** (`guia-configuracoes`)

| Id | Título | Rota ou origem | Passo a passo |
|---|---|---|---|
| `tela-perfil` | Perfil da assessoria | `perfil` | cap. 2 |
| `tela-assinatura` | Assinatura (inclui conta bloqueada) | `configuracoes/assinatura` | complementar D |
| `tela-propostas` | Propostas (validade padrão) | `configuracoes/propostas` | 10.3 (dica Validade da proposta) |
| `tela-assistentes` | Assistentes (convidar para a equipe) | `configuracoes/equipe` | A.2 |
| `tela-grupos` | Grupos de acesso | `configuracoes/grupos` | A.1 |
| `tela-minha-conta` | Minha conta, senha e aparência | `conta` | complementar B |

**O que o cliente, o convidado e a equipe veem** (`guia-publicas`)

Estas seções explicam as telas sem login, para a Organizer saber o que a outra pessoa recebe. Não recebem (?) (SPEC-081).

| Id | Título | Rota ou origem | Passo a passo |
|---|---|---|---|
| `tela-acesso` | Criar conta, entrar e recuperar a senha | `entrar`, `cadastro`, `esqueci-senha`, `reenviar-confirmacao`, `redefinir-senha`, `confirmar-email`, `convite` | cap. 1, A.2 |
| `tela-publica-lead` | Formulário de contato (link do lead) | `lead/:contaId` | 7.1 |
| `tela-publica-proposta` | Proposta por link (tela de aceite) | `proposta/:token` | 10.4 |
| `tela-publica-briefing` | Briefing preenchido pelo cliente | `briefing/:token` | sem capítulo: a história não mostra o briefing da [SPEC-066](066-briefing-preenchido-pelo-cliente.md). O exemplo usa a Beatriz e aponta para 8.2 |
| `tela-publica-cliente` | Link do cliente (como a cliente vê) | `cliente/:token` | cap. 20 (Como a cliente vê) |
| `tela-publica-rsvp` | Confirmação de presença (RSVP) | `rsvp/:token` | 21.4 |
| `tela-publica-equipe` | Link da equipe de apoio e portaria | `equipe/:token`, `equipe/:token/portaria` | cap. 22 |

Ficam sem seção: `ajuda` (é o próprio manual), `sem-acesso`, `anexos`, `equipe` e `aniversarios` ("em breve"), `admin/*` (interno). A tela `conta-bloqueada` é explicada dentro de `tela-assinatura`.

### 5.5. Ids da história

Os capítulos da história também ganham id fixo, para o Guia e o Sumário apontarem para eles:

- `antes-apresentacao`, `antes-organizacao` (h2 "Como a tela é organizada"), `antes-personagens`, `antes-como-usar`, `sumario`;
- `cap-01` a `cap-23` nos `h1` dos capítulos;
- `cap-NN-M` nos `h2` numerados (exemplo: `cap-15-2` em "15.2 Aplicar o modelo");
- `comp-a` a `comp-d` nos complementares, `comp-a-1` etc. nos `h2` numerados;
- `checklist-final`.

### 5.6. Como manter as âncoras estáveis

1. O id é escrito à mão no HTML. Nunca é gerado do título.
2. Formato: minúsculas, sem acento, palavras separadas por hífen, com prefixo `guia-`, `tela-`, `cap-`, `comp-` ou `antes-`.
3. Trocar o título de uma tela **não** troca o id. Exemplo: se "Serviços e Fornecedores" mudar de nome, o id continua `tela-fornecedores`.
4. Id publicado não é apagado nem renomeado. Se uma tela sair do app, a seção fica com uma frase curta apontando para onde a função foi. Se duas seções se juntarem, a que some vira um `<span id="id-antigo"></span>` no início da que fica.
5. A lista oficial dos ids de seção (`guia-*` e `tela-*`) fica em código, em `src/frontend/src/app/shared/ajuda/secoes-manual.ts`: um objeto `SECOES_MANUAL` (id → título) e o tipo `SecaoManual` derivado dele. A SPEC-081 só aceita ids desse tipo.
6. Um teste automatizado lê o `index.html` como texto e confere: todo id de `SECOES_MANUAL` existe no HTML; todo `id="tela-..."` e `id="guia-..."` do HTML está em `SECOES_MANUAL`; nenhum id se repete; todo `href="#..."` aponta para um id que existe.
7. As regras acima entram no `docs/manual/fonte/README.md`, numa seção "Seções e âncoras".

### 5.7. Leitura na tela, no painel e no PDF

1. Ao abrir `#tela-...`, a seção fica um pouco abaixo do topo (`scroll-margin-top`) e ganha um destaque leve com `:target` (borda à esquerda na cor da marca). Só CSS.
2. O manual fica legível de 360px de largura (celular e o painel lateral da SPEC-081) até a largura A4: em `@media screen and (max-width: 640px)` o padding diminui, o Sumário vira uma coluna e as tabelas largas ganham rolagem horizontal própria. O `@media print` e o `@page` não mudam.
3. Não usar `loading="lazy"` nas imagens sem conferir que o `pdf.js` ainda imprime todos os prints.

### 5.8. Segurança e dados

1. A história é fictícia e continua assim. Nada de dado pessoal real: e-mails só com domínio `.test`, telefones e documentos inventados, prints só da conta da história em base local.
2. Revisar os dados que já estão no texto. O CPF `529.982.247-25` (capítulo 10) tem dígitos válidos e é muito usado como exemplo na internet; pode pertencer a alguém. Trocar por um número claramente fictício que a validação do sistema aceite, ou marcar "CPF fictício" ao lado.
3. Os prints novos ou refeitos não podem mostrar dados de conta real de staging ou produção. Captura só em `just up` local com a conta da história.
4. Sem mudança no `src/frontend/Caddyfile`. O app continua com `X-Frame-Options DENY` e `frame-ancestors 'none'`; só `/manual/*` tem `SAMEORIGIN` e `frame-ancestors 'self'`.

## 6. Dados e migrations

Sem migration. Sem dado novo no banco. A única "estrutura" nova é o arquivo `secoes-manual.ts` no frontend (lista de ids).

## 7. Contrato de API

Sem mudança de API.

## 8. Telas

- `src/frontend/public/manual/index.html`: recebe o Guia das telas, os ids, os links do Sumário e o CSS de âncora e de tela estreita.
- `src/frontend/src/app/pages/ajuda/manual.page.ts` (`/ajuda`): sem mudança nesta spec. O iframe já mostra o `index.html`; os links internos navegam dentro do iframe. Abrir a tela de Ajuda já numa seção é a SPEC-081.
- `src/frontend/src/app/shared/ajuda/secoes-manual.ts`: novo, só a lista de ids.
- `docs/manual/fonte/README.md` e `docs/manual/pendencias.md`: regras de âncora e registro da mudança.

## Design (ui-ux-design)

_A preencher pelo ui-ux-design._

## 9. Critérios de aceite

1. O `index.html` tem o bloco **Guia das telas** depois do capítulo 23 e antes do complementar A, com um `h1` por grupo e uma seção para cada id da tabela 5.4, com o id exatamente igual.
2. Cada seção `tela-*` que é tela (não "Função") tem as linhas **Onde** e **Quem vê** e os blocos **Para que serve**, **O que dá para fazer** e **Exemplo prático**. Cada seção "Função" tem pelo menos **Para que serve** e **Exemplo prático**.
3. Todo **Exemplo prático** usa personagens e dados que já estão em "Personagens e cenário" ou nos capítulos.
4. Os nomes de botão e menu citados no Guia batem com a tela atual em staging (conferência do qa, tela por tela).
5. Abrir `/manual/index.html#tela-eventos` no navegador rola até a seção Eventos, que aparece destacada. O mesmo vale para todo id da tabela 5.4.
6. Na tela `/ajuda`, clicar num item do Sumário ou num link "Passo a passo completo" rola o manual dentro do iframe, sem sair do app e sem abrir aba nova.
7. O teste de âncoras (5.6, item 6) passa e falha se alguém renomear ou apagar um id da lista, ou se criar um `id="tela-..."` fora da lista.
8. Os capítulos da história mantêm o texto. O diff neles se limita a atributos `id`, links e o parágrafo novo de "Como usar este manual".
9. O PDF é gerado de novo pelo `pdf.js`, tem o Guia das telas, o Sumário com os grupos do Guia e links internos que funcionam ao clicar.
10. O `index.html` não tem `<script>`, nem `on*=` em elementos, nem recurso externo além das fontes do Google que já existem.
11. Em 360px de largura o texto não tem rolagem horizontal fora das tabelas.
12. Não há e-mail fora do domínio `.test` no `index.html`, e o CPF do capítulo 10 foi trocado ou marcado como fictício.
13. Em staging, a resposta de `/manual/index.html` traz `X-Frame-Options: SAMEORIGIN`, e a de `/hoje` traz `X-Frame-Options: DENY`. O `Caddyfile` não mudou.
14. O `docs/manual/fonte/README.md` tem a seção "Seções e âncoras", e o `pendencias.md` registra o Guia em "Aplicadas".

## 10. Riscos

- **Texto repetido.** O Guia e a história falam das mesmas telas. Mitigação: o Guia não tem passo a passo; aponta para o capítulo.
- **Guia desatualizado.** Toda mudança de tela passa a pedir revisão de duas partes do manual. Mitigação: o modelo de item do `pendencias.md` ganha o campo "Seção do Guia".
- **Id quebrado.** Renomear um id quebra o (?) da SPEC-081 em silêncio. Mitigação: teste de âncoras e regra 5.6.
- **PDF maior.** Cerca de 40 seções curtas somam algo como 20 a 30 páginas. Aceitável; os grupos começam em página nova.
- **Dados que parecem reais.** CPF de exemplo com dígitos válidos e prints refeitos fora da base local. Mitigação: 5.8 e critério 12.
- **README desalinhado.** O `docs/manual/fonte/README.md` cita a conta `julia@atelieflordelis.test`, mas a história usa `helena@atelieflordelis.test`. Corrigir junto, para os roteiros não serem rodados com a conta errada.

## 11. Tarefas

- **ui-ux-design**: preencher a seção Design (aparência do bloco "Onde/Quem vê", destaque `:target`, regras de 360px). **Escreve o conteúdo do manual**: o texto de cada seção do Guia (Para que serve, O que dá para fazer, Exemplo prático), direto no `index.html` ou entregue ao dev-frontend para colar.
- **dev-frontend**: estrutura do Guia no `index.html` (grupos, seções, ids da tabela 5.4 e da 5.5, links do Sumário e do passo a passo), CSS de âncora e de tela estreita, `secoes-manual.ts`, teste de âncoras, troca do CPF, atualização do README (seção "Seções e âncoras" e conta da história) e do `pendencias.md`, e a geração do PDF pelo `pdf.js`.
- **dev-backend**: nada.
- **qa**: conferir em staging cada seção contra a tela real (nomes, botões, quem vê), os links do Sumário dentro do iframe de `/ajuda`, a leitura em 360px, o PDF e os cabeçalhos do critério 13.

## 12. Perguntas em aberto

1. O Guia fica depois da Parte 4 e antes dos complementares. O dono prefere no começo, logo depois de "Como usar este manual"?
2. As telas sem login (grupo `guia-publicas`) entram no Guia? A proposta é sim, para a Organizer saber o que o cliente, o convidado e a equipe veem.
3. O README diz que o PDF só é gerado quando alguém pedir. Geramos o PDF ao fim deste card (proposta: sim, a estrutura mudou)?
4. Aproveitamos para aplicar as pendências abertas da história (Padronização de interface) e refazer os prints, ou fica para outro card?
5. Os capítulos complementares B, C e D viram redundantes com o Guia. Mantemos (proposta: sim, a história cita esses capítulos) ou juntamos ao Guia?
