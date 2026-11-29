# 079. Contrato de modelo Word: baixar também em PDF

**Status: aprovada para implementação (29/11/2026).** Fonte: card #93 do Trello. Parte do contrato do funil com modelo Word ([SPEC-050](050-contrato-do-funil-com-tags.md), [avaliação do upload de Word](../avaliacoes/upload-de-contrato-word.md)), do Live Preview ([SPEC-055](055-live-preview-do-modelo-de-contrato.md)) e da impressão do contrato do editor ([SPEC-056](056-logo-e-fundo-do-modelo-de-contrato.md) §5.2 e §9.5). Liga com o card #77 (envio para assinatura, em andamento), sem depender dele.

> **Contrato fechado pelo staff em 29/11/2026**, depois da seção Design. Vale o contrato desta spec com os ajustes abaixo. Propostas da seção Design marcadas "precisa de ok do humano" não entram.
>
> - Sem mudança de API. Botão "Salvar em PDF" (ícone `picture_as_pdf`), "Baixar Word" secundário.
> - Entra também, por segurança, a troca do `<script>` dentro da janela de impressão do contrato do editor por chamada feita pelo código do app (CSP `script-src 'self'`). O rótulo "Imprimir" do editor não muda sem ok do humano.
> - Aprovado pelo dono (29/11/2026): o contrato escrito no editor também passa de "Imprimir" para "Salvar em PDF", com a mesma janela sem `<script>`.


## 1. Identificador e nome

SPEC-079. Contrato gerado de modelo Word: botão **Baixar PDF** como ação principal, com o `.docx` como opção secundária.

## 2. Objetivo

Hoje o contrato gerado de modelo Word só tem **Baixar Word** (`.docx`). O cliente recebe um arquivo editável. O dono quer o PDF como formato principal. Quem quiser mudar o texto muda pelo sistema (no modelo) e gera de novo.

Decisão do dono (28/11/2026): seguir o precedente do sistema, se houver. Se não houver, o botão abre a impressão do navegador para salvar em PDF.

### 2.1. Precedentes encontrados

Busca feita em `src/`, `docs/`, `tests/`, Dockerfiles, `Caddyfile` e nos `packages.lock.json`/`package.json`.

| O que | Onde | Como funciona | Serve aqui? |
|---|---|---|---|
| **Imprimir** do contrato do editor | `src/frontend/src/app/pages/contratos/folha-contrato.ts` (`imprimirContrato`), chamado em `src/frontend/src/app/pages/contratos-funil/contratos-funil.page.ts` (`ContratoFunilVerDialog.imprimir`) | Abre uma janela nova (`window.open('', '_blank')`), escreve o HTML da folha (logo, texto, fundo), com `@page`, `print-color-adjust: exact` e um `<script>` que chama `window.print()` no `load`. O HTML passa por `limparHtml`. | **Sim. É o padrão a seguir.** |
| Live Preview do Word | `src/frontend/src/app/pages/contratos/previa-word.ts` (`PreviaWordComponent`) e `paginacao-word.ts` (`ajustarPaginasWord`) | Desenha o `.docx` no navegador com a biblioteca `docx-preview` (0.3.6, Apache-2.0, carregada sob demanda). Reparte em folhas, repete cabeçalho e rodapé, e estica a imagem de fundo do modelo à folha inteira. Já é usado no **Ver contrato** do contrato Word. | **Sim.** Já faz a conversão `.docx` → HTML. |
| Mesclagem do `.docx` | `src/backend/Project.Domain/Contratos/MesclagemWord.cs`, `src/backend/Project.Application/Negocio/ContratoFunilServico.cs` (`GerarWordAsync`) | Troca as tags no XML do `.docx` (zip + `XDocument`, sem biblioteca) e guarda o arquivo preenchido na conta (`DocumentoArquivoId`). | Sim: é a fonte do PDF. Não muda. |
| PDF do manual | `docs/manual/fonte/roteiros/pdf.js` | Puppeteer local (`page.pdf`) gera `docs/manual/manual-de-utilizacao-aralu.pdf`. Ferramenta de documentação, roda fora do servidor. | Não. Não está no produto nem na imagem Docker. |
| Bibliotecas no servidor | `Project.Infrastructure/packages.lock.json` | ClosedXML (traz `DocumentFormat.OpenXml`), ExcelDataReader, QRCoder, SkiaSharp, MailKit. Nenhuma gera PDF. | Não. |
| PDF recebido | Comprovantes, anexos de tarefa, contrato de fornecedor (`ArmazenamentoArquivo.cs`) | Só aceitam PDF enviado. Não geram. | Não. |
| `@media print` em CSS | Nenhum arquivo `.css`/`.scss` | — | — |

Não há QuestPDF, PdfSharp, DinkToPdf, Playwright/Puppeteer no servidor, LibreOffice nem Gotenberg. Não há geração de PDF no servidor (confirmado pela SPEC-056 §9.5 e pela avaliação §6.4).

### 2.2. Abordagem escolhida

Aplicar o mesmo padrão do **Imprimir**, com o HTML que o **Ver contrato** já desenha do `.docx`:

1. O diálogo **Ver contrato** já baixa o `.docx` preenchido e desenha as folhas com `docx-preview` + `ajustarPaginasWord`.
2. **Baixar PDF** abre uma janela de impressão só com essas folhas, uma por página, no tamanho da folha do Word.
3. A janela abre a impressão do navegador na hora. A pessoa escolhe **Salvar como PDF**.
4. **Baixar Word** continua, como opção secundária.

Sem backend novo, sem biblioteca nova, sem migration.

### 2.3. O que o navegador permite (e o que não permite)

- **Nenhum site consegue deixar "Salvar como PDF" marcado no diálogo de impressão.** O destino é escolha do navegador e da pessoa. Não há API web para isso.
- Também não dá para escolher o nome do arquivo, a pasta, nem pular o diálogo.
- O que dá para fazer:
  - Abrir o diálogo direto, sem passo extra.
  - Pôr o título da janela igual ao nome sugerido (`Contrato - <oportunidade>`). Chrome, Edge e Firefox costumam usar o título como nome do PDF. O QA confere em cada navegador.
  - Margem de página zero (`@page { margin: 0 }`). Assim o navegador não imprime cabeçalho e rodapé próprios (título, `about:blank`, data). O QA confere.
  - Uma instrução curta na tela, perto do botão: "Na janela que abrir, escolha **Salvar como PDF** em Destino."
  - O Chrome e o Edge costumam lembrar o último destino usado. Depois da primeira vez, o PDF tende a vir marcado. Isso é comportamento do navegador, não do sistema: não prometer na tela.

### 2.4. Alternativas avaliadas e descartadas

| Opção | Licença | Impacto na imagem Docker | Por que não |
|---|---|---|---|
| LibreOffice headless na imagem da API | MPL-2.0 | Centenas de MB a mais na imagem `aspnet` (estimativa, medir se for retomada) | Processo externo, fontes do cliente faltam no servidor e mudam a paginação, conversão lenta. Contraria a decisão do dono. |
| Gotenberg (contêiner com LibreOffice e Chromium) | MIT (o contêiner); LibreOffice MPL-2.0 | Mais um serviço no `compose.production.yaml`, imagem de mais de 1 GB (a conferir) | Mesmo problema de fontes; mais um serviço para manter no VPS. |
| Chromium/Playwright no servidor + `docx-preview` | Apache-2.0 | Centenas de MB (navegador e dependências) | Duplica o que o navegador do usuário já faz. |
| Aspose.Words, Syncfusion DocIO, GemBox | Comerciais | Pequeno | Custo de licença. Sem orçamento decidido. |
| QuestPDF | Community MIT com limite de receita; comercial acima | Pequeno | Monta PDF por código. Não converte `.docx`. |

Se um dia a assinatura (#77) exigir o PDF no servidor, a decisão volta. Esta spec não fecha essa porta.

## 3. Fora do escopo

- PDF gerado no servidor e guardado como arquivo.
- Envio para assinatura (#77) e qualquer anexo de PDF em e-mail ou WhatsApp.
- Mudar o **Imprimir** do contrato do editor (nome do botão, layout). Ver perguntas em aberto.
- Mudar o Live Preview do modelo Word (`contratos.page.ts`) e o **Baixar** do modelo.
- Editar o texto do contrato Word no sistema. Continua igual: muda o modelo e gera de novo.
- Contratos de fornecedor (SPEC-048): só recebem arquivo.

## 4. Atores e permissões

| Ator | Pode |
|---|---|
| Organizer (dona) | Abrir **Ver contrato** de um contrato Word, usar **Baixar PDF** e **Baixar Word**. |
| Assistant com o módulo **Orçamentos e contratos** (ver) | O mesmo que a Organizer, como hoje no **Ver contrato**. |
| Assistant sem o módulo | Não vê a tela de contratos do funil. A API de `/contratos-funil` responde 403 (`PermissaoPorRota`). |
| Usuário de outra conta | Não lista o contrato nem baixa o arquivo. A API responde 404. |
| Cliente (sem login) | Nada nesta spec. Recebe o PDF por fora, de quem gerou. |

## 5. Comportamento

### 5.1. Diálogo **Ver contrato** de contrato Word

Arquivo: `src/frontend/src/app/pages/contratos-funil/contratos-funil.page.ts` (`ContratoFunilVerDialog`).

1. O diálogo mostra as folhas como hoje (`app-previa-word`).
2. Botões no rodapé: **Fechar**, **Baixar Word** (secundário) e **Baixar PDF** (principal). A ordem e o estilo ficam com o Design.
3. **Baixar PDF** e **Baixar Word** ficam desabilitados até o documento ser desenhado. Se o desenho falhar, **Baixar PDF** fica desabilitado e **Baixar Word** continua.
4. Perto do botão, a instrução curta do §2.3.

### 5.2. Ao clicar em **Baixar PDF**

1. A janela de impressão abre no mesmo clique (sem chamada de rede antes, para o bloqueador de pop-up não barrar).
2. A janela tem só as folhas do contrato: sem barra, sem botões, sem sombra, sem fundo cinza.
3. Cada folha sai numa página, no tamanho e na orientação da seção do Word (A4 na maioria). Margem de página zero: as margens são as do próprio documento.
4. Logo, cabeçalho, rodapé e imagem de fundo do modelo saem como no **Ver contrato**. Cores de fundo e sombreado de tabela saem impressos (`print-color-adjust: exact`).
5. O título da janela é `Contrato - <nome da oportunidade>` (o mesmo nome do `.docx`, sem extensão). Sem nome: `Contrato - cliente`.
6. A impressão é chamada pelo código do app depois de as imagens carregarem. Não usar `<script>` dentro da janela (ver Riscos, CSP).
7. Se o navegador bloquear a janela, aparece um aviso: "O navegador bloqueou a janela. Libere pop-ups para este site e tente de novo."
8. Fechar o diálogo de impressão não muda nada no sistema. Não há registro de "baixado".

### 5.3. **Baixar Word**

Igual a hoje: baixa o `.docx` preenchido com o nome `Contrato - <oportunidade>.docx`.

### 5.4. Textos que mudam

- `ContratoFunilDialog` (mesmo arquivo): hoje diz "Depois de gerado, use "Ver" para baixar o .docx." Passa a citar o PDF. Texto final com o Design.
- Manual (`src/frontend/public/manual/index.html`): citar **Baixar PDF** no contrato Word.

### 5.5. Segurança

- O HTML desenhado vem de um `.docx` enviado pela conta. A janela de impressão não passa pelo sanitizador do Angular. Antes de escrever na janela, limpar: tirar `script`, `iframe`, `object`, `embed`, `form`, `link`, `meta`, atributos `on*` e `href`/`src` fora de `https:`, `http:`, `mailto:`, `#`, `blob:` e `data:image/` (só em `img`).
- Não reusar `limparHtml` como está: ele tira `style` e `<style>`, e o layout do Word depende deles. Criar uma variante que mantém os estilos.
- Nenhum dado do contrato vai para URL. A janela é `about:blank`. O `.docx` é baixado por `GET /api/v1/arquivos/{id}` (id opaco). O link de download do Word é `blob:`.
- Nenhum dado do contrato vai para log. Não há endpoint novo. Não logar o HTML nem o nome da oportunidade no console.
- O nome do PDF só existe no título da janela e no diálogo do navegador. Não aparece em URL.

## 6. Dados e migrations

- **Nenhuma migration.** Nenhuma tabela nova, nenhum campo novo.
- `deploy/schema.sql` não muda.
- O PDF não é guardado. Ele é feito no navegador, a cada clique, do `.docx` congelado (`ContratoFunil.DocumentoArquivoId`). O conteúdo é sempre o mesmo do Word.

## 7. Contrato de API

**Provisório até a seção Design.**

Nenhum endpoint novo. A tela usa os que já existem:

| Método e rota | Uso | Autorização (já existente) |
|---|---|---|
| `GET /api/v1/contratos-funil` | Lista com `documentoArquivoId` | Login, papel de equipe, módulo **Orçamentos e contratos** (ver). Isolado por conta. |
| `GET /api/v1/arquivos/{id}` | Baixa o `.docx` preenchido (blob) | Login. `IArmazenamentoArquivo.AbrirAsync(id, conta)` só abre arquivo da conta; fora dela, 404. `EscopoAssistente.PodeAbrirArquivoAsync` para Assistant. `X-Content-Type-Options: nosniff`. |

Se o Design pedir algo do servidor (por exemplo, um nome de arquivo pronto), abrir a mudança aqui com autorização por conta e por módulo.

## 8. Telas

- `src/frontend/src/app/pages/contratos-funil/contratos-funil.page.ts`: `ContratoFunilVerDialog` (botões e instrução) e `ContratoFunilDialog` (texto do §5.4).
- `src/frontend/src/app/pages/contratos/previa-word.ts`: expor quando o desenho terminou e dar acesso às folhas desenhadas para a impressão.
- `src/frontend/src/app/pages/contratos/paginacao-word.ts`: sem mudança prevista. A impressão usa as folhas já repartidas.
- `src/frontend/src/app/pages/contratos/folha-contrato.ts`: lugar do novo `imprimirContratoWord` (ou arquivo vizinho), ao lado de `imprimirContrato`, com a limpeza do §5.5.
- `src/frontend/public/manual/index.html`: texto do manual.

## Design (ui-ux-design)

28/11/2026. Fontes: `docs/design-system.md` (v5, §5.10 modal), `docs/marca/regras-de-design.md` (§7 voz) e o código de `contratos-funil.page.ts` (`ContratoFunilVerDialog`, `ContratoFunilDialog`). Nenhum token, componente ou padrão novo.

### D1. Nome do botão: **"Salvar em PDF"**

- O botão não baixa um arquivo: ele abre a impressão do navegador, e é lá que a pessoa escolhe o destino. "Baixar PDF" promete um download que não acontece, e quem não lê a instrução manda para a impressora achando que vai baixar (Riscos, "Nome do botão" e "Diálogo de impressão").
- "Salvar em PDF" diz a ação com verbo (regras-de-design §7, regra 3) e usa a mesma palavra da opção que a pessoa vai escolher no navegador ("Salvar como PDF"). A instrução fica curta porque o botão e a opção combinam.
- Ícone `picture_as_pdf`.
- Responde à pergunta 1 da §12.

### D2. Diálogo "Ver contrato" de contrato Word

Modal 5.10 com `DIALOG_PREVIA` (1200px), como hoje.

```
┌ Contrato de Casamento Ana e Bia ───────────────────────────── [X] ┐
│ Salvar em PDF abre a impressão do navegador. Em Destino, escolha   │
│ Salvar como PDF.                                                   │
├────────────────────────────────────────────────────────────────────┤
│                 folhas do contrato (app-previa-word)               │
├────────────────────────────────────────────────────────────────────┤
│                  [Fechar] [⤓ Baixar Word] [▣ Salvar em PDF]        │
└────────────────────────────────────────────────────────────────────┘
```

- **Instrução**: na descrição do modal (`p.text-muted.text-sm.px-6.-mt-2.mb-4`, design-system 5.10), logo abaixo do título: **"Salvar em PDF abre a impressão do navegador. Em Destino, escolha Salvar como PDF."** Fica antes das folhas, onde se lê antes de clicar. Não promete que o PDF vem marcado (§2.3).
- **Rodapé**, na ordem do design-system 5.10: **Fechar** (`mat-stroked-button`), **Baixar Word** (`mat-stroked-button`, ícone `download`, como hoje) e **Salvar em PDF** (`mat-flat-button`, ícone `picture_as_pdf`), o único principal.
- O contrato escrito no editor não muda: continua com **Imprimir** (critério 2; ver Proposta 1).

### D3. Estados

| Momento | O que aparece |
|---|---|
| Desenhando o documento | As folhas mostram o carregando do `PreviaWordComponent`. **Baixar Word** e **Salvar em PDF** desabilitados. |
| Desenho falhou | O erro atual do `PreviaWordComponent`. **Salvar em PDF** fica desabilitado e a descrição do modal troca para: "Não foi possível mostrar o contrato aqui. Baixe o Word para abrir no computador." **Baixar Word** continua. |
| Clique em Salvar em PDF | A janela de impressão abre no mesmo clique. Ao terminar (imprimir ou cancelar, evento `afterprint`), a janela se fecha sozinha e a pessoa volta ao diálogo, com o foco no botão **Salvar em PDF**. Sem isso, fica uma aba em branco aberta. |
| Pop-up bloqueado | Toast de erro: **"O navegador bloqueou a janela de impressão. Libere pop-ups para este site e tente de novo."** |
| Sucesso | Nada a mostrar: o PDF é salvo pelo navegador. Sem toast (o sistema não sabe se a pessoa salvou ou cancelou). |

### D4. A página impressa

- Só as folhas, uma por página, no tamanho da seção do Word; sem sombra, sem fundo cinza, sem botões (§5.2).
- Margem de página zero e `print-color-adjust: exact` (logo, fundo e sombreado de tabela saem).
- Título da janela `Contrato - <oportunidade>`, que vira o nome sugerido do PDF.
- **Validar no review com prints:** o modelo de teste com logo e fundo (critério 7) em Chrome, Edge e Firefox, e a última página sem folha em branco (critério 6). Não validei: não rodei o app.

### D5. Textos que mudam

| Onde | Texto final |
|---|---|
| `ContratoFunilDialog` | "Este modelo é um documento Word: o contrato sai do arquivo do modelo, com as tags trocadas pelos dados da oportunidade." / "Depois de gerado, use Ver para salvar em PDF ou baixar o Word." |
| Manual (`index.html`, contrato do funil) | "No contrato feito de modelo Word, abra **Ver** e use **Salvar em PDF**. A impressão do navegador abre: em **Destino**, escolha **Salvar como PDF**. **Baixar Word** continua, para quem precisa do arquivo editável." |

### D6. Celular (< 960px)

- O modal encosta embaixo abaixo de 640px. Os três botões quebram em 2 linhas; **Salvar em PDF** fica por último, embaixo e à direita.
- **Decisão (pergunta 3 da §12):** o botão aparece no celular também. O QA testa no Safari do iPhone e no Chrome do Android (§11). Se não funcionar em algum dos dois, o botão some só nesse caso, e a descrição do modal vira "Para salvar em PDF, abra este contrato no computador." **Baixar Word** continua. Não escondo de antemão, porque nos dois sistemas a impressão do navegador costuma oferecer salvar em PDF.

### D7. Acessibilidade

- Os botões têm ícone e texto; o ícone é decorativo.
- A instrução fica na descrição do modal, ligada ao diálogo pelo `aria-describedby` do Material: quem usa leitor de tela ouve a instrução ao abrir.
- Botões desabilitados enquanto carrega: o estado de carregando do `PreviaWordComponent` é anunciado como hoje.
- O foco volta para **Salvar em PDF** quando a janela de impressão fecha (D3).
- O toast de pop-up bloqueado usa o `role` do `aralu-toast`, como os outros avisos.

### D8. O que a tela precisa da API

Nada novo: `documentoArquivoId` (lista) e `GET /api/v1/arquivos/{id}` (o `.docx`), como hoje. O nome sugerido sai do `oportunidadeNome`, que a tela já tem.

### D9. Ajustes pedidos ao contrato

Nenhum.

### D10. Propostas (precisam de ok do humano; não entram neste card sem aprovação)

1. **Um botão só para os dois contratos.** Problema: o contrato do editor diz **Imprimir** e o do Word, **Salvar em PDF**, mas os dois fazem a mesma coisa (abrem a impressão). Proposta: o contrato do editor também passa a **Salvar em PDF**, com a mesma instrução na descrição do modal, e a impressão dele passa a chamar `print()` pelo código do app, como a nova (corrige o risco de CSP do `<script>` na janela). Impacto: médio (um nome só, e a CSP pode passar a valer). Esforço: P. É a pergunta 2 da §12 e está fora do escopo (§3): **precisa de ok do humano.**

## 9. Critérios de aceite

1. No **Ver contrato** de um contrato Word aparecem **Baixar PDF** (ação principal) e **Baixar Word** (secundária).
2. No contrato escrito no editor, nada muda: continua o **Imprimir**.
3. **Baixar PDF** e **Baixar Word** ficam desabilitados enquanto o documento carrega.
4. Clicar em **Baixar PDF** abre o diálogo de impressão do navegador, sem outro clique, no Chrome, no Edge e no Firefox de computador.
5. A janela de impressão tem só as folhas do contrato. Não aparecem botões, barra do app, sombras nem fundo cinza.
6. Salvando como PDF um contrato de 3 folhas no Word, o PDF tem 3 páginas, no tamanho da folha do modelo (A4 no teste padrão), sem página em branco no fim.
7. Com o modelo de teste que tem logo no cabeçalho e imagem de fundo (`docs/manual/fonte/anexos/logo-flordelis.png` e `fundo-contrato.png` num `.docx`), o PDF mostra a logo e o fundo em todas as páginas, como no **Ver contrato**.
8. O PDF não tem cabeçalho nem rodapé do navegador (título, `about:blank`, data, número de página do navegador).
9. No Chrome e no Edge, o nome sugerido do PDF é `Contrato - <nome da oportunidade>.pdf`.
10. O texto do PDF é selecionável (não é imagem).
11. Os dados no PDF são os mesmos do `.docx` baixado por **Baixar Word** (nome, CPF, valor e parcelas conferidos lado a lado).
12. **Baixar Word** baixa o `.docx` como hoje, com o mesmo nome.
13. Com pop-up bloqueado, aparece o aviso do §5.2 item 7 e nada quebra.
14. Se o documento não desenhar, aparece o erro atual do `PreviaWordComponent`, **Baixar PDF** fica desabilitado e **Baixar Word** funciona.
15. **Permissão:** um usuário logado em outra conta, com o `id` do contrato e o `documentoArquivoId` do contrato Word, recebe 404 em `GET /api/v1/contratos-funil/{id}` e em `GET /api/v1/arquivos/{documentoArquivoId}`, e não consegue baixar o Word nem gerar o PDF.
16. **Permissão:** um Assistant sem o módulo **Orçamentos e contratos** não vê a tela de contratos e recebe 403 em `GET /api/v1/contratos-funil`.
17. Um `.docx` de teste com hyperlink `javascript:` e atributo `onclick` gera a janela de impressão sem o link perigoso e sem o atributo.
18. Na URL da janela de impressão, no histórico e no log do servidor não aparecem nome, CPF ou outro dado do contrato.
19. Com a CSP do `Caddyfile` aplicada como `Content-Security-Policy` (não só Report-Only), **Baixar PDF** continua abrindo a impressão, sem violação no console.

## 10. Riscos

- **Fidelidade.** O PDF reproduz o **Ver contrato** (desenho do `docx-preview`), não o Word. Caixas de texto, objetos flutuantes, campos (número de página "X de Y", sumário) e WordArt podem sair diferentes. A paginação do `ajustarPaginasWord` é aproximada. Mitigação: o que a pessoa vê na tela é o que sai no PDF; testar com os contratos reais da cerimonialista.
- **Fontes.** Fonte do modelo que não existe no computador de quem baixa (ex.: Calibri num Mac) é trocada pelo navegador. Muda a quebra de linha e pode mudar o número de páginas. O `.docx` continua disponível.
- **CSP.** O `imprimirContrato` atual usa `<script>` dentro da janela. A janela `about:blank` herda a CSP do app (`script-src 'self'`, hoje em Report-Only no `src/frontend/Caddyfile`). Quando a CSP passar a valer, esse script é bloqueado. Por isso a nova impressão chama `print()` pelo código do app. O **Imprimir** do editor tem o mesmo risco (ver perguntas).
- **Fontes embutidas no `.docx`.** O `docx-preview` pode carregá-las como `data:` ou `blob:`. A CSP tem `font-src 'self' https://fonts.gstatic.com`: quando valer, a fonte embutida cai para a padrão. Já afeta o Live Preview hoje.
- **Celular.** `window.open` + `print()` variam no Safari do iPhone e no Chrome do Android. O QA testa. Se não funcionar, o celular fica com **Baixar Word** e o aviso de usar o computador (decisão do Design).
- **Diálogo de impressão.** O destino padrão costuma ser a impressora. Quem não ler a instrução pode imprimir em papel sem querer. Mitigação: a instrução curta do §2.3.
- **Nome do botão.** "Baixar PDF" abre a impressão, não baixa direto. Pode confundir. Ver perguntas.
- **Escopo do Assistant em arquivos.** `GET /api/v1/arquivos/{id}` não tem módulo (`PermissaoPorRota`) e o `EscopoAssistente` só filtra arquivos ligados a eventos. Um Assistant da mesma conta, sem o módulo, que tenha o id do `.docx`, consegue baixá-lo. É anterior a esta spec. Ver perguntas.
- **Assinatura (#77).** Se o fornecedor de assinatura exigir PDF enviado pelo servidor, esta solução não basta. O PDF do navegador não fica no sistema.

## 11. Tarefas

### ui-ux-design

1. Preencher a seção Design: ordem e estilo de **Baixar PDF** e **Baixar Word**, texto da instrução, texto do aviso de pop-up, texto do `ContratoFunilDialog`.
2. Decidir o nome do botão (ver perguntas) e o comportamento no celular.
3. Validar o visual da página impressa com o modelo de teste (logo, fundo, margens).

### dev-backend

Nenhuma tarefa obrigatória. Se o dono decidir fechar o escopo do Assistant em arquivos (perguntas, item 4): incluir o `DocumentoArquivoId`, a logo e o fundo dos contratos do funil no `EscopoAssistente` ou exigir o módulo **Orçamentos e contratos** para abri-los, com teste de integração.

### dev-frontend

1. `PreviaWordComponent`: avisar quando o desenho terminou (ou falhou) e dar acesso às folhas desenhadas.
2. Nova função de impressão do Word (ao lado de `imprimirContrato`): janela nova no mesmo clique, folhas copiadas com os `<style>` do `docx-preview`, `@page` com o tamanho da seção e margem 0, uma folha por página, `print-color-adjust: exact`, título = nome sugerido, `print()` chamado pelo app depois de carregar as imagens.
3. Limpeza do HTML do §5.5, mantendo estilos. Teste unitário com hyperlink `javascript:`, `onclick` e `<script>`.
4. `ContratoFunilVerDialog`: botões, estados (carregando, erro, pop-up bloqueado), instrução.
5. Textos do `ContratoFunilDialog` e do manual.
6. Testes unitários: título da janela, botões desabilitados até o desenho, aviso de pop-up.

### qa

1. Rodar os critérios 1 a 19 no Chrome, Edge e Firefox de computador; registrar o resultado no Safari (Mac e iPhone) e no Chrome do Android.
2. Comparar PDF e `.docx` com ao menos 3 contratos reais (com tabela, cabeçalho e rodapé, logo e fundo).
3. Isolamento: incluir o contrato Word em `tests/e2e/specs/06-isolamento/isolamento.spec.ts` ou em `tests/Project.IntegrationTests/Negocio/FunilFluxoTests.cs` (outra conta recebe 404 no contrato e no arquivo).
4. Testar com a CSP em modo valendo (critério 19).

## 12. Perguntas em aberto

1. **Nome do botão:** "Baixar PDF" (pedido do card) ou "Salvar em PDF", que descreve melhor o que acontece (abre a impressão)?
2. **Contrato do editor:** trocar o **Imprimir** por **Baixar PDF** também, para os dois contratos terem o mesmo botão? E corrigir o `<script>` dentro da janela (risco de CSP) já nesta entrega?
3. **Celular:** se a impressão não funcionar bem no iPhone, basta deixar só **Baixar Word** lá, com aviso de usar o computador?
4. **Assistant e arquivos:** fechar agora o acesso de Assistant sem módulo aos arquivos dos contratos do funil (tarefa opcional do dev-backend) ou abrir card próprio?
5. **Fidelidade:** se algum contrato real sair diferente do Word no PDF (fonte, paginação), o dono aceita orientar a usar fontes comuns no modelo, ou isso reabre o PDF no servidor (com custo de imagem e licença do §2.4)?
6. **#77:** a assinatura vai precisar de PDF gerado pelo servidor? Se sim, convém decidir antes, para não fazer o trabalho duas vezes.
