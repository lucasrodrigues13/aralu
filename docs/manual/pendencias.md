# Pendências do manual

Mudanças no sistema que ainda não entraram no manual. Ao aplicar um item no `src/frontend/public/manual/index.html` e refazer os prints, mova o item para "Aplicadas".

Para cada item: o commit, o que mudou, onde está no manual, os prints a refazer, o roteiro que os captura e a **seção do Guia das telas** (`tela-...`) que também muda.

## Abertas

### Modelos Aralu (SPEC-084, 04/12/2026)

O manual ainda não fala do acervo. Falta:

- No capítulo de modelos e no Guia das telas (seções das 9 telas de modelo): a seção **Modelos Aralu** no topo da lista, com **Ver** (somente leitura) e **Usar este modelo** (copia para a conta; a cópia é da assinante e o original não muda). A seção só aparece quando a plataforma publicou algum modelo daquele tipo.
- Print novo de uma tela de modelo com a seção e do modal de leitura. Só dá para capturar depois que o Admin publicar o primeiro modelo.
- A tela **Administração → Modelos globais** é do Admin e fica fora do manual da assinante.

### Etapas nas tarefas (SPEC-083, 03/12/2026)

O texto do manual (capítulos 5 e 16 e as seções do Guia) já fala das etapas, do seletor "Por serviço | Por tempo faltante" na aba de tarefas do evento e do campo "Serviço ou etapa". Falta:

- **Prints a refazer:** `13c-modelo-evento-tarefas` (botão "Adicionar etapa" e um bloco de etapa), `32b-evento-resumo-final` (seletor de visão e "Adicionar etapa" na barra) e `35a-nova-tarefa-checklist` (campo "Serviço ou etapa").
- **Print novo, se o capítulo 16 ganhar um:** a aba de tarefas do evento na visão "Por serviço", com um serviço e uma etapa abertos.
- **Seções do Guia:** `tela-evento-resumo`, `tela-evento-aplicar-modelo`, `tela-modelo-evento-editor`, `tela-tarefa-cadastro` e `tela-tarefas`.
- **PDF:** gerar de novo pelo `pdf.js`.

### Visual novo e Manual de Uso no menu (30/11/2026, cards #128 a #143)

A interface mudou de cor, fonte e tamanho (manual da marca), o menu ganhou o grupo **Manual de Uso** e a tela **Modelos**, e a barra de topo mostra o título da tela. O texto das seções ganhou os blocos "O que é" e "Como não usar" (`fonte/o-que-e-e-como-nao-usar.json`, aplicado por `fonte/aplicar-blocos.js`). Falta:

- **Todos os prints** (`src/frontend/public/manual/shots/`) mostram o visual antigo: refazer na conta da história.
- **PDF** (`docs/manual/manual-de-utilizacao-aralu.pdf`): gerar de novo pelo `pdf.js`, com os blocos novos.
- **Texto da história** que cita o menu: "Modelos › Modelos de Evento" passa a ser "Modelos" e depois o tipo; "Principal › Manual de uso" passa a ser o grupo "Manual de Uso". Vale para "Como a tela é organizada" e para a linha "Onde" das seções de Modelos.
- **Valores com R$** e **datas "seg., 30/11"** nos prints e nos trechos que citam a tela Hoje.

### Prints que ainda mostram a tela antiga (card #80, 29/11/2026)

O texto do Guia e dos capítulos já usa os nomes dos cards abaixo, que ainda estão em PR. Os prints foram refeitos com as telas que estão hoje na staging. Quando cada card entrar, refaça os prints indicados (conta da história, dados fictícios, `README.md` desta pasta) e o qa confere a seção do Guia contra a tela real.

| Card | Prints a refazer depois | Seção do Guia |
|---|---|---|
| #84 Hoje com filtros | `02-hoje-vazio` (cartão "Tarefas dos próximos 7 dias"), `47a-tarefas-geral` (atalhos de período e "Nova tarefa" no topo) | `tela-hoje`, `tela-tarefas` |
| #85 Tipo Outro | `31b-novo-evento-da-oportunidade` (chip "Outro"), `17b-lead-beatriz-edicao` e o formulário do lead (`15b-lead-publico-preenchido`) | `tela-evento-cadastro`, `tela-oportunidade-cadastro`, `tela-publica-lead` |
| #86 Nome do evento | `32b-evento-resumo-final` (cabeçalho com o nome do evento) | `tela-evento-cadastro` |
| #87 Nova cobrança | `29a-gestao-financeira` (botão "Nova cobrança"), `38d-entrada-paga` (frase da aba Financeiro e link "Lançar cobrança do cliente") | `tela-gestao-financeira`, `tela-evento-financeiro` |
| #90 Tarefas | `32b-evento-resumo-final` (barra fixa), `35a-nova-tarefa-checklist` (formulário novo), `47a-tarefas-geral`, `13c-modelo-evento-tarefas` e `13d-colar-tarefas` ("Responsável") | `tela-tarefas`, `tela-tarefa-cadastro`, `tela-evento-resumo` |
| #91 Menu recolhível | todo print de página inteira (botão "Recolher menu" ao lado do logo): `02-hoje-vazio`, `29a`, `32b`, `39a`, `40c`, `45`, `47a`, `19b` e os demais | `tela-minha-conta` |
| #94 Estorno | nenhum print hoje; capturar o diálogo "Cancelar assinatura" se o capítulo D ganhar print | `tela-assinatura` |
| #95 Ajuda | todo print de página inteira (botão (?) no topo) | Textos fora das seções |

Prints que **não foram refeitos** neste card porque o roteiro quebrou com a tela atual e a captura exige dados longos (fornecedor contratado, parcelas pagas, descarte): `28a-descartar`, `37a-contratar-buffet`, `38d-entrada-paga`. Os demais prints da lista do ui-ux-design (modais da Padronização de interface) foram refeitos em 29/11/2026; os que não estavam na lista continuam como estavam.

### Roteiros de captura quebrados

Os roteiros `s03.js` a `s08.js` falham contra a tela atual: a "Tela de aceite" do Modelo de Orçamento virou um campo de HTML (`s03.js` já foi ajustado), "Live Preview" e "Adicionar vários" mudaram de lugar (`s04.js`, `s05.js`) e as telas de fornecedor e modelo de evento têm outros nomes (`s07.js`, `s08.js`). Os roteiros seguintes dependem dos dados deles. Os prints deste card foram capturados com um script de captura direta (Playwright) que monta a história da Helena pela API, fora desta pasta. Ao refazer os roteiros, siga a ordem do `README.md`.

## Aplicadas

- **Grupo Relatórios e relatório de tarefas para a cliente** (01/12/2026, SPEC-082 fase 1). Grupo novo `guia-relatorios` no Guia (9 grupos), com a seção nova `tela-relatorios-tarefas` e a `tela-relatorios-funil` (id mantido, título "Relatório do funil", "Onde" em Relatórios). Subcapítulo novo 16.4 (relatório da semana para a Beatriz), 23.4 com o caminho novo, tabela do menu em "Como a tela é organizada", botão "Relatório para a cliente" no Resumo do evento e o (?) da tela nova. Prints `47b-relatorio-tarefas`, `47c-relatorio-folha`, `47d-relatorio-enviar` e `47e-relatorio-email` novos e `50-relatorios` refeito, no visual novo (com a faixa do teste grátis), por captura direta (Playwright) com a história da Helena montada pela API, como na nota dos roteiros quebrados. Falta: o PDF não foi gerado de novo; o 16.4 acrescenta 2 tarefas ao casamento (10 no total), e os prints antigos do Resumo e de Tarefas ainda mostram 8.
- **Contrato em PDF** (30/11/2026, card #93, já na staging): print `27a-ver-contrato` refeito com o rodapé "Salvar em PDF" (sem "Imprimir"), com os dados fictícios da história.
- **Guia das telas e âncoras** (29/11/2026, card #80). `index.html` com o Guia depois do capítulo 23 (8 grupos, 47 seções, ids da SPEC-080 §5.4), ids nos capítulos e links no Sumário; capítulos complementares B e C viraram uma linha; leitura em 360 px; destaque `:target`; `loading="lazy"` nas imagens; rótulo "Parte · Capítulo" em petróleo; CPF fictício `123.456.789-09`; CNPJ da assessoria marcado como fictício. PDF gerado de novo (105 páginas, 46 prints). Teste de âncoras em `secoes-manual.spec.ts`.
- **Padronização de interface** (texto, 27/11/2026): "Criar conta", "Enviar link", "Reenviar e-mail", "Voltar para entrar", "Novo serviço", "Nova tarefa" no funil, "Importar planilha", "Vou" / "Não vou", "Enviar resposta" e os modais com X no topo e "Fechar". Prints de modal refeitos em 29/11/2026.
- **Texto do modelo de evento e das tarefas** (24/11/2026). Atualizados os capítulos 5, 15.2, 15.3, 16.1, 16.2 e 23.2: aba Serviços e tarefas, prazo relativo/data exata, sem Grupo, Adicionar em massa e as prévias de aplicar e de salvar como modelo.
- **"Honorários"** (29/11/2026): o nome não foi aprovado e a barra do celular segue "Financeiro", como na tela. O manual diz "Financeiro". A nota do `guia-das-telas.md` que cita "Honorários" (#87) fica como histórico do design.
- **Salvamento automático no modelo de evento** (03/12/2026): texto do capítulo 5 e do Guia das telas atualizado (sem botão "Salvar"; o cabeçalho mostra "Alterações salvas"). A refazer: os prints do editor de modelo que mostram o botão "Salvar" no cabeçalho.
