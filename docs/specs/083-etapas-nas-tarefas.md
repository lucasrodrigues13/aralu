# 083. Etapas nas tarefas: grupos de nome livre no modelo e no evento

**Status: implementada (03/12/2026)** no ramo `feat/etapas-nas-tarefas`, a partir do guia [guia-implementacao-etapas.md](../guia-implementacao-etapas.md), escrito pelo dono. Estende a [SPEC-012](012-modelos-de-evento.md) (modelo de evento e editor) e a [SPEC-003](003-tarefas-do-evento.md) (tarefas do evento); reflete na [SPEC-082](082-central-de-relatorios.md) (relatório de tarefas).

> **Decisões do dono (guia de 03/12/2026)**
>
> - Etapa e serviço ficam no **mesmo nível**: os dois contêm tarefas e os dois se recolhem e se expandem.
> - Cada tarefa pertence a **um serviço, ou a uma etapa, ou a nenhum** ("Sem serviço"). Nunca aos dois: a API recusa.
> - A etapa é só **nome e ordem**. Sem valor estimado, sem fornecedor, sem prazo próprio.
> - A etapa existe no **modelo** e no **evento**. A do evento é uma cópia: editar no evento não mexe no modelo.
> - A aba de tarefas do evento ganha as duas visões do editor de modelo: **Por serviço** (serviços e etapas) e **Por tempo faltante** (a lista de sempre, que continua sendo a inicial).

## 1. Identificador e nome

SPEC-083. Etapas nas tarefas: um grupo de tarefas com nome livre ("Reta final", "Pós-evento"), ao lado dos serviços, no modelo de evento e no evento.

## 2. Objetivo

Hoje a tarefa só se agrupa por serviço. Tarefas que não são de fornecedor nenhum (conferências da última semana, pós-evento, reuniões com a cliente) caem todas em "Sem serviço", sem ordem nem nome. A etapa dá a essas tarefas um grupo com nome escolhido pela assessoria, que vai junto com o modelo e pode ser ajustado em cada evento.

## 3. Fora de escopo

Pacotes (a etapa não tem relação com pacote), tarefa opcional e sugestões, "para conferir", grupos novos de prazo, mudanças na tela `/tarefas` além do filtro, visão de calendário e reordenar etapas arrastando. Importar planilha e "Adicionar em massa" não ganham campo de etapa.

## 4. Regras

1. **Um ou outro.** A tarefa (do modelo ou do evento) com serviço e etapa ao mesmo tempo é recusada: "A tarefa fica em um serviço ou em uma etapa, não nos dois." O banco repete a regra com uma restrição de verificação nas duas tabelas de tarefa.
2. **Nome.** Obrigatório, até 200 caracteres, único no modelo e único no evento, sem diferenciar maiúsculas nem acentos (`Texto.ChaveComparacao`).
3. **Ordem.** A da criação. No modelo, a ordem em que as etapas vêm no pedido de salvar.
4. **Remover a etapa nunca exclui tarefa.** No modelo e no evento, as tarefas dela ficam sem grupo ("Sem serviço").
5. **Aplicar modelo.** Copia as etapas do modelo para o evento e liga as tarefas. Etapa de mesmo nome no evento é reaproveitada (aplicar de novo não duplica). A prévia conta as etapas novas e as que o evento já tem. A tarefa repetida continua sendo a de mesmo título no mesmo grupo (serviço ou etapa).
6. **Salvar evento como modelo e clonar modelo** levam as etapas e as ligações das tarefas.
7. **Permissões.** As mesmas das tarefas e dos modelos: as rotas de etapa do evento ficam no módulo Tarefas (`PermissaoPorRota`), ler é de quem lê as tarefas, criar, renomear e remover é da Equipe. O escopo da assistente por evento vale igual, porque as rotas ficam sob `/eventos/{id}`.
8. **Evento encerrado.** Criar, renomear e remover etapa só com o evento em andamento, como as tarefas.
9. **O que a cliente vê.** A tarefa de etapa aparece para a cliente pela visibilidade, como qualquer outra; nada filtra por serviço. No relatório para a cliente, o grupo não aparece (como o serviço).

## 5. Dados

- `EtapasModelo` (`Id`, `ContaId`, `ModeloId`, `Nome`, `Ordem`): apagada em cascata com o modelo.
- `EtapasEvento` (`Id`, `ContaId`, `EventoId`, `Nome`, `Ordem`): apagada em cascata com o evento.
- `TarefasModelo.EtapaModeloId` e `Tarefas.EtapaEventoId`: opcionais, `ON DELETE SET NULL`.
- Restrições `CK_TarefaModelo_ServicoOuEtapa` e `CK_Tarefas_ServicoOuEtapa`.
- As duas tabelas novas têm `ContaId` (`ITemConta`), com o filtro por conta de sempre.
- Migration `EtapasNasTarefas`, com o `deploy/schema.sql` regerado no mesmo commit. Tarefas e modelos antigos não mudam: os campos novos nascem nulos.

## 6. API

### 6.1. Modelo de evento

- `GET /api/v1/modelos/{id}`: ganha `etapas` (`id`, `nome`, `ordem`) e, em cada tarefa, `etapaModeloId`.
- `PUT /api/v1/modelos/{id}`: aceita `etapas` (`chave`, `nome`) e, em cada tarefa, `etapaChave` (a chave de uma etapa do mesmo pedido). Pedido sem `etapas` continua valendo (modelo sem etapa).
- `POST /api/v1/modelos/{id}/clonar`: a cópia leva as etapas.

### 6.2. Evento

- `GET /api/v1/eventos/{id}/etapas`: etapas do evento, na ordem.
- `POST /api/v1/eventos/{id}/etapas` (`nome`): cria.
- `PUT /api/v1/eventos/{id}/etapas/{etapaId}` (`nome`): renomeia.
- `DELETE /api/v1/eventos/{id}/etapas/{etapaId}`: remove; as tarefas ficam sem grupo.
- Leitura da tarefa: ganha `etapaEventoId` e `etapa` (nome).
- Criar e editar tarefa: aceita `etapaEventoId`. Na edição, o grupo só muda com `atualizarServico: true` (como já era com o serviço); mandar a etapa sem ele é recusado. A etapa precisa ser do mesmo evento.
- Prévia e aplicação do modelo: `etapasNovas` e `etapasExistentes`. Prévia de "Salvar como modelo": `etapas`.
- Relatório de tarefas (`GET /api/v1/relatorios/tarefas`): cada tarefa ganha `etapa`.

## 7. Telas

### 7.1. Editor do modelo de evento

- Botão **Adicionar etapa**, ao lado de "Adicionar serviços". Pede só o nome.
- A etapa é um bloco recolhível igual ao do serviço: a etiqueta **Etapa** no lugar do valor estimado, a contagem de tarefas, o botão **+ Tarefa** e o menu ⋮ com **Renomear** e **Remover**.
- Formulário da tarefa: o campo "Serviço" vira **Serviço ou etapa** e lista os dois (as etapas num grupo próprio da lista). A lista tem **Adicionar etapa**, logo abaixo de "Adicionar serviço": pede o nome, cria a etapa (no evento, grava na hora; no modelo, entra com o Salvar) e já a escolhe para a tarefa. Vale igual no formulário da tarefa do evento.
- Em "Por tempo faltante", o nome da etapa aparece embaixo da tarefa, como o do serviço.
- A busca ("Serviço, etapa ou tarefa") e o resumo do topo ("N serviços · N etapas · N tarefas · Estimado") consideram as etapas.

### 7.2. Aba de tarefas do evento

- Seletor **Por serviço | Por tempo faltante**, com o mesmo visual do editor de modelo.
- **Por tempo faltante** é a lista de hoje, sem mudança, e continua sendo a visão inicial. A escolha fica guardada no navegador (`localStorage`, chave `aralu.tarefas-evento.modo`).
- **Por serviço**: um bloco por serviço do evento (na ordem do evento), depois um por etapa (na ordem de criação) e "Sem serviço" por último, quando há tarefa sem grupo. Serviço e etapa sem tarefa aparecem mesmo assim. Cada bloco é recolhível, mostra a contagem de tarefas e tem **+ Tarefa**, que abre o formulário já apontando para o grupo. Os blocos começam recolhidos; com busca ou filtro, abrem sozinhos e os vazios saem.
- As linhas de tarefa são as mesmas nas duas visões (checklist, situação, responsáveis, ações).
- **Adicionar etapa** na barra de ações (no celular, em "Mais ações") e menu ⋮ com **Renomear** e **Remover** em cada etapa.
- O filtro **Serviço** lista também as etapas. **Expandir todos** funciona nas duas visões.

### 7.3. Reflexos

Onde aparece o serviço da tarefa, aparece a etapa quando a tarefa é de etapa: a coluna "Serviço ou etapa" da aba do evento, a janela de leitura da tarefa, o filtro "Serviço" de `/tarefas` e a coluna "Serviço ou etapa" da planilha do relatório de tarefas.

## 8. Implementação

- **Backend:** `EtapaModelo` e `EtapaEvento` (domínio), `Mapa.cs`, `DadosEf.cs`, `ModeloServico` (validação, leitura, gravação e clone), `ModeloImportacaoServico` (aplicar e salvar como modelo), `TarefaServico` (etapas do evento e grupo da tarefa), `RelatorioTarefas`, `NegocioEndpoints` e `PermissaoPorRota`.
- **Frontend:** a lógica de blocos saiu do editor de modelo para `pages/tarefas/grupo-tarefa.ts` (`blocosPorServico`, `filtrarBlocos`, `tarefaNoGrupo`), usada pelo editor (`modelo-evento-editor.page.ts`) e pela aba (`evento-tarefas.component.ts`). `EtapaNomeDialog` pede o nome nas duas telas. O estilo do seletor de visão foi para `styles/_aralu.scss`.
- **Testes:** `EtapasFluxoTests` (integração: serviço e etapa juntos recusados; aplicar modelo com etapas cria e liga, reaplicar não duplica; remover etapa deixa as tarefas sem grupo; salvar como modelo e clonar preservam; modelos antigos leem e gravam igual), `grupo-tarefa.spec.ts` (ordem dos blocos com os vazios, busca, filtro) e `evento-tarefas.component.spec.ts` (as duas visões, a escolha lembrada, filtro por etapa, "+ Tarefa" do bloco).
- **Manual:** capítulos 5 e 16 e as seções do Guia das telas; os prints a refazer estão em `docs/manual/pendencias.md`.

## 9. Como conferir

1. Em Modelos › Modelos de Evento, abra um modelo, adicione o serviço "Música" com 4 tarefas e a etapa "Reta final" com 3. Salve e reabra: nada se perde.
2. Aplique o modelo a um evento. Na aba Resumo, em "Tarefas do evento", escolha **Por serviço**: "Música" e "Reta final" aparecem como blocos recolhíveis.
3. Troque para **Por tempo faltante**: a lista é a de sempre.
4. No evento, crie uma etapa, renomeie e remova: as tarefas dela ficam em "Sem serviço".
