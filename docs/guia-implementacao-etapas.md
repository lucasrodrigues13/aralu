# Guia de implementação: etapas no modelo e no evento

Este guia é o pedido completo para uma sessão nova. Implemente tudo de uma vez, numa única branch criada a partir da `staging`, sem dividir em entregas nem parar para pedir aprovação entre as partes. Só pare se encontrar um conflito real com o que está escrito aqui.

## O que é para fazer

Hoje as tarefas do modelo de evento são agrupadas por **serviço** (ex.: Música → contratar banda da cerimônia, contratar banda da festa, contratar DJ, contratar caixas de som). Queremos um segundo tipo de grupo, a **etapa**, com nome livre (ex.: Reta final → checar lista de presença, fazer atividade de intimidade com o casal, deixá-los otimistas).

Regras:

- Etapa e serviço ficam **no mesmo nível**. Os dois contêm tarefas e os dois recolhem e expandem.
- Cada tarefa pertence a um serviço, **ou** a uma etapa, **ou** a nenhum ("Sem serviço"). Nunca a serviço e etapa ao mesmo tempo; a API recusa.
- Etapa é só nome e ordem. Não tem valor, fornecedor, contrato nem vínculo com o cadastro de serviços da conta.
- Existe etapa no modelo e etapa no evento. A do evento é uma cópia, editável sem mexer no modelo.
- A aba de tarefas do evento passa a ter as mesmas duas visões do editor de modelo: **Por serviço** (serviços e etapas) e **Por tempo faltante**.

Fora do escopo: pacotes, tarefa opcional e sugestões, "para conferir", novos grupos de prazo, nova tela `/tarefas`, visão calendário, arrastar para reordenar.

## Onde está o código hoje

Back (`src/backend`):

- `Project.Domain/Eventos/ModeloEvento.cs`: `ModeloEvento`, `ServicoModelo`, `TarefaModelo` (tem `ServicoModeloId`).
- `Project.Domain/Eventos/Evento.cs`: `ServicoEvento` (tem `Ordem`).
- `Project.Domain/Tarefas/Tarefa.cs`: `Tarefa` (tem `ServicoEventoId`).
- `Project.Application/Negocio/ModeloServico.cs`: leitura e gravação do modelo.
- `Project.Application/Negocio/ModeloImportacaoServico.cs`: aplicar modelo ao evento (`TarefaDoModelo`), salvar evento como modelo, importação por planilha.
- `Project.Application/Negocio/TarefaServico.cs`: criar, editar e ler tarefa do evento.
- `Project.Api/Negocio/NegocioEndpoints.cs`: rotas.
- `Project.Infrastructure/Persistencia`: `AppDbContext.cs`, `Mapa.cs`, `DadosEf.cs`, `Migrations/`.

Front (`src/frontend/src/app`):

- `pages/modelos-evento/modelo-evento-editor.page.ts`: aba "Serviços e tarefas", blocos recolhíveis (`BlocoServico`), seletor "Por serviço | Por tempo faltante".
- `pages/tarefas/evento-tarefas.component.ts`: aba de tarefas do evento, hoje agrupada só por tempo (`secoesAteEvento`).
- `pages/tarefas/grupo-tarefa.ts`: funções de agrupamento e filtro.
- `pages/tarefas/tarefa-form.dialog.ts`: formulário da tarefa, usado no evento e no modelo (campo Serviço com `app-seletor-servico`).
- `pages/tarefas/tarefa-leitura.dialog.ts`, `pages/tarefas/tarefas.page.ts`, `pages/relatorios/relatorio-tarefas*.ts`: lugares que mostram o serviço da tarefa.
- `core/negocio.client.ts`: tipos e chamadas da API.

## Banco e API

1. Tabelas novas: etapa do modelo (`ModeloId`, `Nome`, `Ordem`) e etapa do evento (`EventoId`, `Nome`, `Ordem`), as duas com `ContaId` no padrão `ITemConta`.
2. Campos novos, opcionais: etapa em `TarefaModelo` e em `Tarefa`. Dados existentes não mudam.
3. Migration nova **com o `deploy/schema.sql` regerado no mesmo commit**.
4. Modelo: ler e gravar o modelo levando as etapas junto com serviços e tarefas. Nome de etapa obrigatório e único dentro do modelo (sem diferenciar maiúsculas).
5. Evento: criar, renomear e remover etapa. A leitura da tarefa devolve o id e o nome da etapa; criar e editar tarefa aceitam a etapa.
6. Remover etapa com tarefas: as tarefas ficam sem grupo ("Sem serviço"). Nenhuma tarefa é apagada. Vale no modelo e no evento.
7. Aplicar modelo ao evento: copia as etapas e liga as tarefas. Etapa com o mesmo nome já existente no evento é reaproveitada, como já acontece com serviço; a prévia conta as etapas novas.
8. Salvar evento como modelo e duplicar modelo levam as etapas.
9. Permissões: as mesmas das tarefas e dos modelos (confira `PermissaoPorRota.cs` e `EscopoAssistente.cs`).

## Editor do modelo

- Botão "Adicionar etapa" ao lado de "Adicionar serviços"; pede só o nome.
- A etapa aparece como bloco recolhível igual ao do serviço, com a etiqueta "Etapa" no lugar do valor estimado, botão "+ Tarefa" e menu com Renomear e Remover.
- No formulário da tarefa, o campo "Serviço" vira "Serviço ou etapa" e lista os dois.
- Em "Por tempo faltante", o nome da etapa aparece embaixo da tarefa, como já é feito com o serviço.
- A busca e o resumo do topo passam a considerar as etapas.

## Aba de tarefas do evento

- Seletor "Por serviço | Por tempo faltante", com o mesmo visual do editor de modelo.
- **Por tempo faltante** é a lista de hoje, sem mudança, e continua sendo a visão inicial. A escolha fica lembrada no navegador.
- **Por serviço**: um bloco por serviço e por etapa do evento, que recolhe e expande, com contagem de tarefas e "+ Tarefa" já apontando para aquele grupo. As linhas de tarefa mantêm tudo o que têm hoje (checklist, situação, responsáveis, ações).
- Ordem dos blocos: serviços (na ordem do evento), depois etapas (na ordem de criação), "Sem serviço" por último.
- Serviços e etapas sem tarefa aparecem mesmo assim.
- Botão "Adicionar etapa" e menu Renomear e Remover em cada etapa.
- O filtro "Serviço" passa a listar também as etapas.
- "Expandir todos" funciona nas duas visões.
- Tire a lógica de blocos de dentro do editor de modelo e ponha num utilitário compartilhado (em `grupo-tarefa.ts` ou ao lado), para modelo e evento usarem o mesmo código.

## Reflexos

- Onde hoje aparece o serviço da tarefa (`/tarefas`, leitura da tarefa, relatório de tarefas), mostre a etapa quando a tarefa for de etapa.
- Importação por planilha e adição em massa não ganham campo de etapa agora.
- Confira o que a cliente vê pelo link do evento: tarefa de etapa deve aparecer como qualquer outra.

## Regras do repositório

- Leia o `CLAUDE.md` da raiz.
- Rode testes e build, porque a mudança toca `src/`.
- Escreva a spec `docs/specs/083-etapas-nas-tarefas.md` no formato das specs vizinhas e atualize a seção de tarefas e de modelos do manual.
- Tags e parâmetros em tela seguem o padrão `{{nome_tag}}`.
- Não teste em `staging`: é o ambiente de homologação do sócio. Use ambiente local.
- Não abra PR para a `main` sem rodar a skill `versao-release` (mudança **minor**). Faça commits na branch; não faça push nem PR sem eu pedir.

## Testes

Back:

- Tarefa com serviço e etapa ao mesmo tempo é recusada.
- Aplicar modelo com etapas cria as etapas no evento e liga as tarefas; aplicar de novo não duplica.
- Remover etapa deixa as tarefas sem grupo e não apaga nenhuma.
- Salvar evento como modelo e duplicar modelo preservam as etapas.
- Tarefas e modelos antigos (sem etapa) continuam lendo e gravando igual.

Front:

- O agrupamento "Por serviço" devolve serviços, depois etapas, depois "Sem serviço", com blocos vazios incluídos.
- O filtro por etapa funciona na aba do evento.

## Pronto quando

- No modelo: crio a etapa "Reta final" com três tarefas, ao lado do serviço "Música" com quatro, salvo e reabro sem perda.
- Aplico o modelo a um evento e, na aba de tarefas em "Por serviço", vejo "Música" e "Reta final" como blocos recolhíveis com as tarefas certas.
- Alterno para "Por tempo faltante" e a lista é a de hoje.
- Crio, renomeio e removo uma etapa direto no evento.
- Testes e build passam, a migration e o `deploy/schema.sql` estão no commit, a spec e o manual estão atualizados.
- Entregue no fim: o que mudou, como testar e prints da aba do evento e do editor de modelo, no computador e em 375px de largura.
