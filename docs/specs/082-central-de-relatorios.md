# 082. Central de relatórios: relatório de tarefas para a cliente e funil repensado

**Status: proposta para decisão do dono (01/12/2026).** Não é contrato fechado: a seção 11 lista o que precisa de resposta antes da seção Design e da implementação. Revisa a [SPEC-024](024-relatorios-do-funil.md) (relatórios do funil) e usa as regras de tarefas da [SPEC-003](003-tarefas-do-evento.md), da [SPEC-074](074-tela-hoje-com-filtros.md) §5.1 (períodos) e da [SPEC-075](075-tarefas-visibilidade-e-criacao-rapida.md) (visibilidade). Cobre o RF-077 do `requirements.md` e a seção 5.17 do `produto-v1.md`.

Já feito neste ramo (seção 10): as abas dos relatórios passaram para o padrão das abas do evento.

## 1. Identificador e nome

SPEC-082. Central de relatórios: um lugar só para relatórios, com o relatório de tarefas que a assessoria manda para a cliente (semana, mês, evento inteiro) e os relatórios do funil reunidos num painel.

## 2. Objetivo

Hoje o menu **Funil de Vendas › Relatórios** tem nove tabelas copiadas da Assessoria VIP. Elas respondem a perguntas comerciais, mas não ajudam no trabalho do dia a dia da assessoria. O que a assessoria precisa mostrar com frequência é o andamento do evento para a cliente: o que foi feito, o que vem a seguir, o que depende dela e o que está atrasado. Hoje ela monta isso à mão, num print da lista ou numa mensagem de WhatsApp.

A proposta tem três frentes:

1. **Relatório de tarefas do evento** (novo, prioridade): gerado em um clique, para a semana, o mês ou o evento inteiro, pronto para enviar à cliente.
2. **Painel do funil** (revisão): as nove tabelas viram um painel com indicadores, comparação com o período anterior e taxa de conversão.
3. **Relatórios fora do funil**: o item Relatórios sai do grupo Funil de Vendas e vira uma central com abas por assunto (Tarefas, Funil e, depois, Negócio).

## 3. Diagnóstico do que existe

### 3.1. Os nove relatórios do funil (`relatorios-funil.page.ts`, `RelatorioFunilServico.cs`)

Todos têm a mesma tabela Item / Qtd / Valor, com o período padrão no mês corrente.

| Relatório | Útil? | Por quê |
|---|---|---|
| 1. Fechados x perdidos | Sim, mas incompleto | Duas linhas soltas. Falta o que importa: a taxa de conversão e a comparação com o período anterior. |
| 2. Por fonte | Sim | Mostra de onde vem o contato, mas não quanto cada fonte fecha. "Instagram traz 30, fecha 2" é a informação que muda o investimento. |
| 3. Por serviço/produto | Pouco | Serve se o valor da proposta estiver preenchido. Sem isso, é só uma contagem. |
| 4. Por estágio | Pouco | O quadro do funil já mostra isso a qualquer momento. |
| 5. Por região | Pouco | Útil para quem atende várias cidades. Para a maioria, uma linha só. |
| 6. Por responsável | Sim, com equipe | Para quem tem assistente, mostra quem atende e quem fecha. Para quem trabalha sozinha, uma linha. |
| 7. Por data prevista | Não, como está | Lista cada data numa linha (`2027-05-01`, `2027-05-08`...). Vira uma tabela comprida sem leitura. Agrupado por mês, seria a "previsão de eventos". |
| 8. Motivos de descarte | Sim | Mostra por que se perde venda (preço, data ocupada, sem retorno). |
| 9. Oportunidades de RSVP | Sim, mas sem explicação | Sete números soltos, sem dizer o que é "geradas" ou "conversões anteriores". |

Problemas que valem para todos:

- Nenhum gráfico, nenhuma comparação, nenhum percentual. A pessoa precisa fazer a conta.
- Nada é clicável: ver "3 perdidos" não leva às três oportunidades.
- A numeração (1. a 9.) nas abas não ajuda a escolher. (Saiu nesta mudança.)
- O CSV exporta os nove blocos juntos num arquivo só.
- O item está no grupo Funil de Vendas e exige o módulo Funil. Um relatório de tarefas ou de eventos não cabe ali.

### 3.2. O que as tarefas já têm

A tarefa (`Project.Domain/Tarefas/Tarefa.cs`) tem título, descrição, prazo (exato ou relativo à data do evento), situação (Pendente, Em andamento, Concluída, Atrasada), prioridade, vários responsáveis com papel (Organizer, Assistente, Equipe, Cliente), visibilidade (Só eu, Cliente, Compartilhada), serviço do evento, checklist com responsável por item, comentários e anexos. Os períodos (Hoje, Próximos 7 dias, Atrasadas) já têm regra única no backend (`RegrasPeriodoTarefa`).

Faltam dados para um relatório semanal honesto:

- **Data de conclusão.** A tarefa não guarda quando foi concluída. Sem isso, não dá para listar "o que foi feito nesta semana", que é a primeira coisa que a cliente quer ver.
- **Data de criação.** Também não existe. É menos importante; serviria para "tarefas novas no período".

A visibilidade "Cliente/Compartilhada" já existe e é validada (SPEC-075), mas ainda não tem efeito em lugar nenhum. O relatório para a cliente é o primeiro uso real dela.

## 4. Quem usa e para quê

| Quem | Para quem | Pergunta que o relatório responde | Frequência |
|---|---|---|---|
| Assessoria | Cliente (noivos, aniversariante, empresa) | "Como está o meu evento? O que eu preciso fazer?" | Semanal ou quinzenal; mensal no começo, semanal perto da data |
| Assessoria | Ela mesma e a equipe | "O que está atrasado em todos os eventos? Quem está sobrecarregada?" | Diária ou semanal |
| Dona da assessoria | O negócio | "Estou vendendo bem? De onde vêm os clientes? Quanto recebi?" | Mensal |

A primeira linha é o pedido deste card e o que mais diferencia o produto: o relatório que a assessoria manda é a cara dela para a cliente.

## 5. Estrutura proposta

### 5.1. Menu e rotas

- O item **Relatórios** sai do grupo Funil de Vendas e vai para o grupo **Principal** (ou um grupo próprio "Relatórios", ver pergunta P1).
- Rota nova `/relatorios`, com abas no padrão das seções do evento (cartão próprio no topo, `nav[mat-tab-nav-bar]`):
  - **Tarefas** (`/relatorios/tarefas`): módulo Tarefas.
  - **Funil** (`/relatorios/funil`): módulo Funil.
  - **Negócio** (`/relatorios/negocio`, fase 4): módulo Financeiro para os valores.
- Cada aba só aparece para quem pode ver o módulo, como as abas do evento escondem o Financeiro.
- `/relatorios-funil` redireciona para `/relatorios/funil`, para não quebrar favoritos.
- Dentro do evento, o Resumo ganha o botão **Relatório para a cliente**, que abre `/relatorios/tarefas?evento={id}` já com o evento escolhido. É o caminho mais comum: a assessoria está no evento quando lembra de mandar o relatório.

## 6. Relatório de tarefas

### 6.1. Filtros

| Filtro | Opções | Padrão |
|---|---|---|
| Evento | Um evento (busca por nome) ou **Todos os eventos** | O evento de onde veio; senão, nenhum (pede para escolher) |
| Período | **Esta semana** (segunda a domingo, com setas ‹ › para semana anterior e seguinte), **Este mês** (com setas), **Evento inteiro**, **Personalizado** (início e fim) | Esta semana |
| Para quem | **Para a cliente** ou **Uso interno** | Para a cliente quando há um evento escolhido |
| Responsável | Todos, Eu, um membro da equipe, Cliente | Todos |

A semana segue a regra que o sistema já usa nos grupos de prazo (domingo fecha a semana, `GruposDePrazo.Domingo`), no fuso de Brasília.

### 6.2. Versão "Para a cliente" (um evento)

O relatório é uma folha só, pensada para PDF e para leitura no celular, nesta ordem:

1. **Cabeçalho**: logo e nome da assessoria (ver 6.5: o Perfil ainda não tem logo), nome do evento, data e local, "faltam N dias", período coberto ("Semana de 01/12 a 07/12/2026") e data de emissão.
2. **Resumo em números**: barra de progresso do evento (X de Y tarefas concluídas, Z%), e quatro números do período: concluídas, a fazer, atrasadas e "com você" (tarefas em que a cliente é responsável).
3. **Precisamos de você**: tarefas e itens de checklist com a Cliente como responsável, ainda abertos, com prazo. Fica em destaque, logo depois do resumo, porque é o motivo de a cliente ler o relatório.
4. **Feito no período**: tarefas concluídas entre o início e o fim do período (precisa da data de conclusão, 6.5).
5. **Próximos passos**: tarefas com prazo no período seguinte (na semana, a próxima semana; no mês, o próximo mês).
6. **Atrasadas**: prazo vencido e não concluídas. Pergunta P5: mostrar para a cliente ou só no uso interno.
7. **Lista completa** (opcional, desligada por padrão no período semanal e ligada no "Evento inteiro"): todas as tarefas do período, agrupadas por serviço do evento ou por mês do prazo.

Cada tarefa mostra: título, situação (com a mesma cor do sistema), prazo, responsáveis, prioridade (só Alta, para não poluir) e checklist "3 de 5". Opções para incluir: descrição e último comentário (pergunta P4).

**Privacidade**: na versão para a cliente só entram tarefas com visibilidade Cliente ou Compartilhada. Tarefa "Só eu" nunca sai, nem na contagem do resumo. Valores financeiros não aparecem neste relatório. Os responsáveis aparecem pelo nome; a pergunta P3 trata de mostrar nome ou só "Equipe".

### 6.3. Versão "Uso interno"

Mesma tela, sem o filtro de visibilidade, com colunas a mais: visibilidade, prioridade, grupo de prazo. Com **Todos os eventos**, a lista agrupa por evento e mostra no topo a carga por responsável (abertas, atrasadas e a vencer no período por pessoa). Serve para a reunião semanal da equipe.

Para não duplicar a tela Tarefas, o uso interno é só leitura e impressão. Editar continua na tela Tarefas e no evento; o título da tarefa no relatório abre a tarefa.

### 6.4. Como sai o relatório (por fase)

| Fase | Saída | Por quê |
|---|---|---|
| 1 | **Prévia na tela** + **Salvar em PDF** (impressão do navegador, como o contrato já faz em `folha-contrato.ts`) + **Copiar para WhatsApp** (resumo em texto com os blocos 2 a 5) + **Exportar planilha** (CSV/XLSX da lista) | Resolve o pedido sem servidor de PDF nem fila de e-mail. O WhatsApp é como a assessoria já fala com a cliente. |
| 2 | **Aba "Andamento" no link do cliente**: a mesma versão "Para a cliente", sempre atualizada | A cliente consulta quando quiser e a assessoria não precisa mandar nada. O link do cliente já existe, com código de acesso (SPEC-060/063). |
| 3 | **Envio automático por e-mail**: por evento, liga o envio semanal (dia e hora), com o relatório no corpo e o link do cliente | Tira a tarefa de lembrar de mandar. Usa o envio de e-mail que já existe (MailKit). Precisa de registro de envios e de opção de pausar. |

### 6.5. Dados que faltam

- `Tarefa.ConcluidaEm` (`timestamptz`, nulo): gravado quando a situação vira Concluída e limpo quando sai dela (inclusive pelo "Desfazer"). Tarefas concluídas antes da migration ficam sem data e entram como "concluídas antes deste relatório", nunca em "Feito no período". O mesmo vale para os itens do checklist, se o bloco "Feito no período" for listar itens (pergunta P6).
- **Logo da assessoria no Perfil.** Hoje o logo existe só no modelo de contrato (SPEC-056). O relatório precisa de um logo da conta; até lá, sai só o nome da assessoria.
- `Tarefa.CriadaEm` (`timestamptz`): opcional, só se quisermos "novas no período".
- Uma rota de leitura que devolva o relatório já montado (`GET /api/v1/relatorios/tarefas?eventoId=&inicio=&fim=&publico=cliente|interno`), com a regra de visibilidade aplicada no servidor, nunca só na tela. O link do cliente (fase 2) usa a mesma montagem.

## 7. Painel do funil (revisão da SPEC-024)

Uma tela só, no lugar das nove abas, com o mesmo filtro de período e a comparação automática com o período anterior de mesmo tamanho:

1. **Indicadores no topo**: novas oportunidades, fechadas, perdidas, taxa de conversão (fechadas ÷ decididas), valor fechado e ticket médio, cada um com a variação em relação ao período anterior (↑ 20%).
2. **Funil por estágio**: barras horizontais com quantidade e valor por estágio (o antigo "Por estágio", agora visual).
3. **Por fonte com conversão**: fonte, oportunidades, fechadas, taxa e valor fechado. Junta os antigos 1 e 2 na pergunta "qual fonte dá resultado".
4. **Motivos de descarte**: barras ordenadas, com percentual.
5. **Por responsável**: só aparece quando há mais de uma pessoa. Mesmas colunas da fonte.
6. **Previsão de eventos**: o antigo "Por data prevista", agrupado por mês.
7. **Oportunidades de RSVP**: os mesmos números, com uma linha de explicação embaixo de cada um.

"Por serviço/produto" e "Por região" viram filtros do painel (ou saem; pergunta P7). Cada número e cada linha abrem a lista de Oportunidades já filtrada, como os cartões da Hoje fazem (SPEC-074). A exportação passa a ser por bloco (ícone no canto do bloco) e o CSV completo continua no botão Exportar.

## 8. Relatórios do negócio (fase 4)

Já previstos no RF-077 e no `produto-v1.md` 5.17, vindos da Cerimonial Fácil: eventos no ano, contratado, recebido no ano, ticket médio, eventos por mês e por tipo, recebido por mês, fornecedores mais contratados e fechamento por origem. Ficam fora desta proposta além do lugar reservado na aba **Negócio**; merecem spec própria quando chegar a vez do financeiro.

## 9. Fases sugeridas

| Fase | Entrega | Depende de |
|---|---|---|
| 0 | Abas dos relatórios no padrão do evento | Feito (seção 10) |
| 1 | Central `/relatorios` com abas; relatório de tarefas do evento (prévia, PDF, WhatsApp, planilha); `ConcluidaEm`; botão no Resumo do evento | Respostas P1 a P6 |
| 2 | Painel do funil no lugar das nove abas | P7 |
| 3 | Aba "Andamento" no link do cliente | Fase 1 |
| 4 | Envio automático semanal por e-mail | Fase 3 |
| 5 | Relatórios do negócio | Spec própria |

## 10. Feito agora: abas dos relatórios no padrão do evento

- A barra de abas dos relatórios saiu de dentro do cartão (um `mat-tab-group` abaixo do filtro de período) e foi para um cartão próprio no topo, com `nav[mat-tab-nav-bar]`, igual a `app-evento-abas`. O conteúdo da aba fica no cartão de baixo, com o título do relatório, o período e o Exportar.
- A aba escolhida fica na URL (`/relatorios-funil?relatorio=fonte`): o link abre no relatório certo e o voltar do navegador volta para a aba anterior.
- As abas perderam a numeração ("1. Negócios fechados x perdidos" virou "Negócios fechados x perdidos").
- Diretiva nova `appAbaAtivaVisivel` (`shared/aba-ativa-visivel.ts`), usada nas duas barras: ao abrir a tela já numa aba do fim da lista, o Material rolava até ela antes de a fonte carregar e a aba ficava cortada. A diretiva rola de novo depois que a fonte carrega.
- `design-system.md` 5.4 registra o padrão.

## 11. Perguntas em aberto (para o dono)

- **P1.** Relatórios vai para o grupo Principal ou para um grupo próprio "Relatórios" no menu?
- **P2.** O relatório para a cliente usa só tarefas com visibilidade Cliente/Compartilhada (proposta) ou a assessoria escolhe na hora quais tarefas entram?
- **P3.** Responsável na versão para a cliente: nome da pessoa ("Ana") ou papel ("Equipe da assessoria")?
- **P4.** Descrição e último comentário da tarefa entram no relatório para a cliente? (Proposta: descrição como opção, comentários não, porque costumam ser conversa interna.)
- **P5.** Atrasadas aparecem para a cliente? (Proposta: sim, como "Em atraso", porque a cliente costuma ser a responsável por boa parte delas; a assessoria pode desligar.)
- **P6.** Itens de checklist concluídos entram em "Feito no período", ou só tarefas inteiras?
- **P7.** No painel do funil, "Por serviço/produto" e "Por região" viram filtro ou saem?
- **P8.** Fase 1 inclui "Copiar para WhatsApp" ou fica só no PDF e na planilha?
- **P9.** O envio automático por e-mail (fase 4) vale a pena para o seu público, ou o link do cliente sempre atualizado (fase 3) já resolve?
