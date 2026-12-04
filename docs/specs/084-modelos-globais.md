# 084. Modelos globais: modelos da plataforma que a assinante vê e clona

**Status: implementada (04/12/2026)** na branch `feat/modelos-globais`; o que mudou em relação à proposta está em §13. Estende a [SPEC-012](012-modelos-de-evento.md) e as demais specs de modelo (013 a 017, 026 a 028, 039) e se apoia na conta e no Admin da SPEC-062.

> **Decisões**
>
> - O modelo global é um modelo comum de uma **conta vitrine**, reservada à plataforma. Nenhuma tabela de modelo muda.
> - O Admin cria e edita o modelo global **operando como a conta vitrine**, nas telas de modelo que já existem.
> - A assinante **vê** e **clona**. O clone é uma cópia completa na conta dela, sem ligação com o original.
> - O modelo global só aparece para as assinantes depois de **publicado** pelo Admin.
> - Entrega **única**: os 9 tipos de modelo saem juntos, num só PR para a `main` (§9). Decisão do dono em 04/12/2026.

## 1. Identificador e nome

SPEC-084. Modelos globais: modelos criados pelo Admin da plataforma, visíveis a todas as contas assinantes, que cada uma pode clonar para a própria conta.

## 2. Objetivo

Hoje a conta nova começa sem modelo nenhum e cada assessoria monta os seus do zero. Com os modelos globais, a plataforma oferece um acervo pronto (briefing, roteiro, modelo de evento etc.). A assinante consulta, clona o que quiser e ajusta a cópia. O original é da plataforma e a assinante nunca o edita.

## 3. Fora de escopo

- Atualizar os clones quando o global muda. O clone é independente desde a criação.
- Aplicar um modelo global direto num evento ou numa oportunidade, sem clonar antes.
- Clonar automaticamente os globais no cadastro da conta.
- Restringir modelos globais por plano.
- Assinante publicar modelo para outras contas.
- Categorias, busca por etiqueta, avaliação ou contagem de uso.

## 4. Regras

1. **Conta vitrine.** Existe uma única conta marcada como vitrine. Os modelos globais são os modelos dessa conta que estão publicados.
2. **Quem escreve.** Só o Admin, operando como a conta vitrine pelo cabeçalho `X-Aralu-Conta`, que já registra cada pedido no log de segurança (`AdminOperouConta`). Não há rota nova de escrita de modelo.
3. **A assinante nunca edita.** As rotas de escrita de modelo continuam filtradas pela conta de quem chama. O id de um modelo global nessas rotas devolve "Indisponível", como qualquer id de outra conta.
4. **Rascunho e publicado.** O modelo da conta vitrine nasce rascunho. O Admin publica e despublica. Só o publicado aparece e pode ser clonado; o rascunho devolve "Indisponível" para a assinante.
5. **Excluir modelo publicado.** Excluir o modelo na conta vitrine tira o item do catálogo na mesma transação. Os clones já feitos não mudam.
6. **Leitura.** A assinante lê o modelo global inteiro, em tela somente leitura. A leitura não devolve o serviço do cadastro da conta vitrine (`ServicoContaId`). Os ids de arquivo vêm, mas só servem na rota de arquivo dos modelos globais (§6.1); nas rotas de arquivo da conta eles devolvem "Indisponível".
7. **Clone.** Cópia completa na conta de quem clona, com ids novos em todos os registros. O nome é o do original, sem "(cópia)"; se a conta já tem um modelo com esse nome, ganha " (2)", " (3)".
8. **Referências no clone.** Nada no clone aponta para a conta vitrine:

   | Referência no original | No clone |
   |---|---|
   | Serviço do cadastro (`ServicoContaId`) | Casa pelo nome (`Texto.ChaveComparacao`) com o cadastro da conta; se não existir, cria o serviço no cadastro |
   | Modelos vinculados ao modelo de evento (briefing, roteiro, inspiração, mensagem) | Clona junto e aponta para as cópias. Vínculo com modelo não publicado é descartado |
   | Responsável da tarefa e do cronograma | Mantido: no modelo o responsável é sempre um papel ou um texto, nunca uma pessoa da equipe |
   | Arquivo (logo, fundo, mídia, foto de inspiração) | O arquivo é copiado para a conta da assinante. Se a cópia falhar, o clone inteiro falha |
   | Marca de "padrão" do modelo | Não vem: o clone nunca nasce como padrão da conta |

9. **Permissões.** Ver e clonar seguem o módulo do tipo, como hoje em `tipos-de-modelo.ts`: ver exige a permissão de ver do módulo; clonar exige a de editar. Tipos só do Dono (contrato) continuam só do Dono.
10. **Limites.** Hoje não há limite de modelos por plano; o clone não cria nenhum.
11. **Conta bloqueada.** As rotas de modelos globais não entram na lista de rotas liberadas no bloqueio.
12. **A conta vitrine não é assinante.** Não tem assinatura, não recebe e-mail, não aparece na lista de contas do Admin nem nos números de planos e convites. Ninguém entra nela por login.

## 5. Dados

- `Contas.Vitrine` (`boolean`, padrão `false`), com índice único parcial (`WHERE "Vitrine"`), para existir no máximo uma.
- `ModelosGlobais` (`Id`, `Tipo`, `ModeloId`, `Descricao`, `PublicadoEm`, `PublicadoPorUsuarioId`): o catálogo do que está publicado. Único por (`Tipo`, `ModeloId`). Não tem `ContaId` e não é `ITemConta`: é tabela da plataforma, como `Planos`. Sem FK para as tabelas de modelo, porque `ModeloId` aponta para uma de nove tabelas conforme o `Tipo`.
- `Tipo` é um enum novo, `TipoModeloGlobal`, com os 9 tipos da tela Modelos.
- As tabelas de modelo não mudam. O filtro global por conta não muda.
- Migration `ModelosGlobais`, com o `deploy/schema.sql` regerado no mesmo commit.
- A conta vitrine é criada por um passo de inicialização idempotente, ao lado do `BootstrapAdministrador`: um usuário de serviço com papel Organizer, sem senha e com bloqueio permanente de login; a linha em `Contas` com `Vitrine = true`; os grupos padrão e o membro Dono, como no cadastro. Sem `Assinatura`.

## 6. API

### 6.1. Assinante

Todas exigem papel da Equipe e a permissão do módulo do tipo (`ModelosGlobaisEndpoints.Pode`). Os valores de `tipo` na rota: `evento`, `contrato`, `briefing`, `roteiro`, `cronograma`, `inspiracao`, `mensagem`, `servico-funil`, `orcamento-funil`.

- `GET /api/v1/modelos-globais?tipo=`: lista dos publicados (`tipo`, `id`, `nome`, `descricao`, `publicadoEm`).
- `GET /api/v1/modelos-globais/{tipo}/{id}`: o modelo, no formato de leitura do tipo, sem os ids da regra 6.
- `GET /api/v1/modelos-globais/{tipo}/{id}/arquivos/{arquivoId}`: um arquivo do modelo (foto de inspiração, logo, fundo, Word, foto da página de aceite). Só abre arquivo que pertence àquele modelo publicado.
- `POST /api/v1/modelos-globais/{tipo}/{id}/clonar`: cria a cópia e devolve o modelo novo, já da conta (201). A lista sem `tipo` devolve só os tipos que quem chama pode ver.

Id que não existe, que é de outra conta ou que não está publicado devolve o mesmo "Indisponível".

### 6.2. Admin

Exigem papel Admin. Não dependem do cabeçalho de conta.

- `GET /api/v1/admin/modelos-globais`: os modelos da conta vitrine, com a situação (rascunho ou publicado), e o id da conta vitrine para o front montar o cabeçalho.
- `PUT /api/v1/admin/modelos-globais/{tipo}/{id}` (`descricao`): publica ou atualiza a descrição.
- `DELETE /api/v1/admin/modelos-globais/{tipo}/{id}`: despublica. Não exclui o modelo.

### 6.3. O que muda no que existe

- `GET /api/v1/admin/usuarios`: deixa de listar a conta vitrine.
- `AplicarContaDoAdmin`: nada muda; a conta vitrine tem dona com papel Organizer.

## 7. Telas

### 7.1. Assinante

- Em cada tela de modelo, uma seção **Modelos Aralu** acima da lista da conta. Cada item mostra nome e descrição, com **Ver** e **Usar este modelo**.
- **Ver** abre o modelo em somente leitura, sem botões de salvar, excluir ou importar. O contrato em Word mostra o texto do documento; o orçamento mostra o texto da proposta.
- **Usar este modelo** clona, avisa "Modelo copiado para a sua conta. Você pode editar à vontade." e recarrega a lista da conta, onde a cópia já aparece. Quem não tem a permissão de editar do módulo vê o acervo sem esse botão.
- Sem modelo publicado para o tipo, a seção não aparece.

### 7.2. Admin

- Item **Modelos globais** na área do Admin: a lista por tipo, com a situação, **Publicar**, **Despublicar** e o campo de descrição.
- **Criar ou editar**, em cada tipo, leva à tela de modelo do tipo, operando como a conta vitrine, com o aviso no topo da lista: "Você está editando os modelos globais da plataforma." **Sair da conta dos modelos** volta o Admin para a visão sem conta.

## 8. Segurança

- **Um único ponto de leitura entre contas.** `ModelosGlobaisServico` é o único lugar que usa `IgnoreQueryFilters` para ler modelo. Toda consulta dele parte do catálogo `ModelosGlobais` e exige `ContaId` igual ao da conta vitrine. O id da conta vitrine vem do banco, nunca do pedido.
- **Sem caminho de escrita novo.** O clone só insere, sempre com o `ContaId` de quem chama, vindo de `IContaAtual`.
- **Sem ids da vitrine no clone.** A regra 8 é conferida por teste: nenhum id do clone existe na conta vitrine.
- **Arquivos.** A assinante lê arquivo de modelo global só por rota do próprio serviço, que confere que o arquivo pertence a um modelo publicado. As rotas de arquivo da conta continuam filtradas por conta.
- **Conteúdo.** O HTML de contrato e de orçamento do modelo global passa pela mesma limpeza dos modelos da conta, na gravação e na cópia.
- **Abuso.** O clone tem limite próprio de pedidos por minuto, por IP (`RateLimit:ClonesDeModeloGlobalPorMinuto`, padrão 20). É por IP porque o limitador roda antes da autenticação.

## 9. Plano de execução (entrega única)

Um ramo (`feat/modelos-globais`), um PR para a `main`, os 9 tipos juntos. Os passos estão na ordem de dependência; cada um é um commit que compila e passa nos testes.

O que torna a entrega única segura: com o catálogo vazio, nada muda para a assinante (a seção não aparece, §7.1). O código pode ir para produção inteiro e o acervo só fica visível quando o Admin publicar o primeiro modelo.

### 9.1. Base

1. **Dados.** `Contas.Vitrine` com o índice único parcial, a tabela `ModelosGlobais`, o enum `TipoModeloGlobal`, o mapeamento em `Mapa.cs`. Migration `ModelosGlobais` e `deploy/schema.sql` regerado.
2. **Conta vitrine.** `BootstrapContaVitrine`, chamado na inicialização junto do `BootstrapAdministrador`: usuário de serviço bloqueado, conta, grupos padrão e membro Dono. Idempotente. Aqui se confirma o ponto em aberto do middleware de `EquipeEndpoints`: o Admin operando a vitrine recebe os papéis certos.
3. **Admin deixa de ver a vitrine como conta.** `AdminEndpoints.ListarUsuarios` e as rotas de `/admin/contas/{contaId}` (§6.3 e §10).
4. **Cópia de arquivo entre contas.** `IArmazenamentoArquivo` hoje só abre (`AbrirAsync(id, contaId)`) e guarda; ganha `CopiarParaContaAsync(id, contaOrigem, contaDestino)`, que lê o arquivo da origem e grava um registro novo no destino. É o único método que cruza contas no armazenamento e só é chamado pelo serviço de modelos globais, com a vitrine como origem.

### 9.2. Serviço de modelos globais

5. **`ModelosGlobaisServico`** (em `Project.Infrastructure/Persistencia`, porque usa o `AppDbContext` direto): resolve a conta vitrine, lista o catálogo, publica e despublica. É o único ponto com `IgnoreQueryFilters` sobre tabelas de modelo.
6. **Um copiador por tipo**, atrás de uma interface só (`ICopiadorDeModeloGlobal`: `Tipo`, `LerAsync`, `CopiarAsync(modeloId, contaDestino)`). O serviço escolhe pelo `Tipo`. Cada copiador carrega o original da vitrine e monta a cópia; a montagem reaproveita o que já existe:

   | Tipo | Hoje | Trabalho |
   |---|---|---|
   | Briefing, Roteiro, Cronograma, Mensagem | `ClonarAsync` no serviço do tipo | Extrair a montagem da cópia para um método que recebe o original e a conta de destino; o `ClonarAsync` atual passa a chamá-lo |
   | Inspiração | `ClonarAsync` | O mesmo, mais copiar `ArquivoId` |
   | Evento | `ModeloServico.ClonarAsync` | O mesmo, mais casar `ServicoContaId` pelo nome, copiar os modelos vinculados pelos outros copiadores e limpar responsável que é pessoa |
   | Serviço do funil | Sem clone | Cópia direta (nome, descrição, valor) |
   | Orçamento do funil | Sem clone | Cópia direta, mais copiar as mídias de `ExtrasAceite` e regravar os ids no JSON; `HtmlAceite` passa de novo por `HtmlSeguro` |
   | Contrato (`ContratoConta`) | Sem clone | Cópia direta, mais copiar `LogoArquivoId`, `FundoArquivoId` e `WordArquivoId` |

7. **Transação.** O clone inteiro (modelo, vinculados, serviços criados no cadastro, registros de arquivo) grava numa transação. Arquivo já copiado para o armazenamento é descartado (`DescartarAsync`) se a transação falhar.
8. **Leitura sem ids da vitrine** (regra 6): os registros de leitura do global são próprios do serviço, sem `ServicoContaId`, membro ou `ArquivoId`. Arquivo de modelo global é servido por `GET /api/v1/modelos-globais/{tipo}/{id}/arquivos/{arquivoId}`, que confere que o arquivo pertence àquele modelo publicado.

### 9.3. API

9. **`ModelosGlobaisEndpoints`**: as rotas de §6.1 e §6.2, o mapeamento de `tipo` para módulo em `PermissaoPorRota` (contrato só para o Dono) e o limite de pedidos no clone.
10. **Excluir modelo publicado** (regra 5): a exclusão de cada tipo, quando roda na conta vitrine, remove a linha do catálogo.

### 9.4. Telas

11. **Componente único de acervo** (`shared/modelos-globais`): a lista "Modelos Aralu" com Ver e Usar este modelo, recebendo o `tipo`. Entra nas 9 telas (`modelos-briefing`, `modelos-roteiro`, `modelos-cronograma`, `modelos-inspiracoes`, `modelos-mensagens`, `modelos-evento`, `modelos-funil` para serviços e orçamento, `contratos`).
12. **Ver em somente leitura**: um diálogo por tipo, reaproveitando a apresentação que já existe (por exemplo `inspiracao-visualizar.dialog.ts`, a prévia do contrato e a prévia da página de aceite). Onde só existe editor (briefing, roteiro, cronograma, evento), o diálogo mostra o conteúdo em lista, sem campos.
13. **Admin**: `pages/admin/modelos-globais-admin.page.ts`, o item no menu do Admin, a rota com `adminGuard` e a faixa "Você está editando os modelos globais da plataforma" quando o cabeçalho de conta aponta para a vitrine.

### 9.5. Fecho

14. **Testes** de §11, para os 9 tipos.
15. **Documentação**: requisitos em `docs/requirements.md`, o capítulo de modelos do manual e os prints em `docs/manual/pendencias.md`.
16. **Versão**: a mudança é `minor` pela classificação; o dono escolheu subir o major, e a entrega sai como `2.0.0`.

### 9.6. Riscos da entrega única

- **PR grande** (9 tipos, backend e frontend). A interface única de copiador e o componente único de acervo mantêm a revisão em um padrão repetido nove vezes, e os commits seguem os passos acima.
- **Os três tipos sem clone e os quatro com arquivo** são onde está o código novo de verdade. São os primeiros a receber teste.
- **Refatorar os `ClonarAsync` existentes** toca código em uso. Os testes de clone que já existem precisam continuar passando sem mudança.

## 10. Verificado no código (04/12/2026)

- **Controle diário** (`ControleDiarioAssinaturas.cs`): percorre `Assinaturas`, não `Contas`. Conta sem assinatura não entra na rodada: sem aviso, sem mudança de situação, sem chamada ao Asaas.
- **Bloqueio** (`AssinaturaServico.LiberadaAsync`): conta sem assinatura é liberada (`assinatura is null || ...`). O Admin opera a conta vitrine sem esbarrar no bloqueio.
- **Planos e convites do Admin** (`PlanosAdminServico`, `ConvitesPromocionaisServico`): contam a partir de `Assinaturas`. A conta vitrine não entra nos números.
- **Lista de contas do Admin** (`AdminEndpoints.ListarUsuarios`): lista toda linha de `Contas`. É o único ponto que precisa excluir a vitrine (§6.3).
- **Tela da conta no Admin** (`/admin/contas/:contaId`): como a vitrine sai da lista, não se chega a ela. Abrir a URL à mão cai numa conta sem assinatura, e a rota já devolve "Indisponível" nesse caso.

## 11. Testes

- `ModelosGlobaisTests` (integração), por tipo:
  - assinante lista e lê o publicado; rascunho e despublicado devolvem "Indisponível";
  - `PUT`, `DELETE` e `clonar` das rotas da conta com o id do global devolvem "Indisponível";
  - o clone pertence à conta de quem clonou e nenhum id dele existe na conta vitrine;
  - editar e excluir o clone não muda o global; editar o global não muda o clone;
  - duas contas clonam o mesmo global e uma não vê o clone da outra;
  - assistente sem permissão no módulo não vê nem clona;
  - só o Admin publica e despublica.
- Acréscimo em `IsolamentoContasTests`: a conta vitrine segue isolada nas rotas comuns.
- Acréscimo em `ControleDiarioTests`: a rodada com a conta vitrine no banco não gera aviso nem erro.
- E2E (`tests/e2e/specs/01-admin/modelos-globais.spec.ts`): o Admin cria na vitrine, publica e despublica pela tela e abre a tela do tipo operando a vitrine; a assinante vê o acervo, lê, copia e não alcança o original; outra conta e assistente sem permissão ficam de fora.
- Frontend (`modelos-globais.spec.ts`): a seção some sem publicados ou com a lista fora do ar; "Usar este modelo" copia, avisa e recarrega; sem permissão de editar não há botão de copiar; na conta vitrine entra o aviso no lugar do acervo.

## 12. Pendências

1. Nome da seção para a assinante: "Modelos Aralu" foi o adotado; trocar é uma linha em `modelos-globais.ts`.
2. Quem escreve o acervo inicial de modelos. Ele entra depois do deploy, pelo Admin, sem depender de código.
3. Manual: capítulo e prints do acervo (`docs/manual/pendencias.md`).
4. Conferir na tela a leitura dos outros 8 tipos: o E2E (`tests/e2e/specs/01-admin/modelos-globais.spec.ts`) percorre as telas com o modelo de briefing; os demais tipos estão cobertos por teste de integração e de componente.

## 13. O que mudou na implementação

- **Seção em vez de aba** (§7.1): as 9 telas de modelo não têm abas; o acervo entrou como seção acima da lista, pelo componente único `app-modelos-globais`.
- **Depois de copiar** a tela recarrega a lista em vez de abrir o editor: cada tipo abre o editor de um jeito (página, diálogo), e a cópia já aparece na lista.
- **Ids de arquivo na leitura** (regra 6): ficam, como chave da rota de arquivo dos modelos globais. Sem eles a tela de leitura não mostraria as fotos.
- **Limite de pedidos por IP**, não por conta (§8): não existia limite por conta nas rotas de escrita.
- **Responsáveis** (regra 8): nenhum tipo de modelo guarda pessoa da equipe; não havia o que limpar.
- **Clonar exige "editar"** do módulo (regra 9): os grupos de acesso têm Ver, Editar e Excluir, sem "criar".
- **Tipos sem clone antes** (contrato, serviço e orçamento do funil): ganharam `Copiar`, usado só pelos modelos globais. As telas deles continuam sem botão de clonar da própria conta.
- **Excluir modelo publicado** (regra 5): feito no `SaveChanges` do `AppDbContext`, para valer em qualquer rota de exclusão dos 9 tipos.
- **Correção encontrada no caminho**: `PUT` de modelo de briefing, roteiro e cronograma com perguntas ou itens devolvia erro 500 (`DbUpdateConcurrencyException`) antes desta branch. Corrigido nos três `AtualizarAsync`.
- **Copiadores** (§9.2, passos 6 a 8): sem a interface `ICopiadorDeModeloGlobal`. A cópia de cada tipo é um método estático `Copiar` no serviço do tipo, e uma classe interna de `ModelosGlobaisServico` cuida do que cruza contas (nome livre, arquivos, cadastro de serviços, vinculados). O clone grava num único `SaveChanges`; se falhar, os arquivos já copiados são descartados (`DesfazerCopia`). A leitura usa os registros de leitura de cada tipo, sem tipos próprios.
- **Tela de ajuda**: `admin/modelos-globais` entrou em `ROTAS_SEM_AJUDA`, como as outras telas do Admin.
