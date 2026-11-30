# 076. Força da senha: regras à vista enquanto a pessoa digita

**Status: aprovada para implementação (29/11/2026).** Fonte: card #92 do Trello. Decisão do dono (28/11/2026): indicador de senha fraca, média ou forte, conforme a regra que já existe, e uma legenda com a regra. A regra não pode ficar mais fraca.

> **Contrato fechado pelo staff em 29/11/2026**, depois da seção Design. Vale o contrato desta spec com os ajustes abaixo. Propostas da seção Design marcadas "precisa de ok do humano" não entram.
>
> - Textos do servidor (sem dica nem exemplo, decisão do dono de 30/11): R3a "Essa senha está entre as mais usadas.", R3d "Palavras comuns ou de casamento com números em volta são fáceis de adivinhar." e R3e "Sequência de números com poucas letras é fácil de adivinhar."
> - Legenda com 5 itens (seção Design); a regra do servidor não muda.
> - Decisão do dono (30/11/2026): **sem dica e sem exemplo de senha** (sai o "ceu-de-junho-42" e qualquer frase de sugestão). A tela mostra só:
>   - um medidor visual com 3 níveis: Fraca, Média e Forte;
>   - a lista "Regras da senha" com cada regra que o servidor aplica e um ✓ quando cumprida (ou marca de pendente quando não), por exemplo "Mínimo de 10 caracteres ✓", "Uma letra minúscula ✓".
> - A lista mostra só as regras reais (R1, R2 e R3 desta spec). Não inventar regra que o servidor não exige, como caractere especial obrigatório. A regra do servidor não muda.
> - Quando falha "não ser fácil de adivinhar", o item aparece sem ✓, com o nome curto da regra, sem frase de dica. A mensagem do servidor, quando ele recusa, continua igual (R3a, R3d).


## 1. Identificador e nome

SPEC-076. Força da senha: indicador fraca/média/forte, legenda com o que falta e mensagem do servidor com o motivo, em todo formulário que cria senha.

## 2. Objetivo

Hoje quem cria conta com "Aralu2026!" recebe só "Essa senha é muito comum." e não sabe o que mudar. A pessoa passa a ver, enquanto digita, cada regra cumprida ou não e o nível da senha. Se ainda assim o servidor recusar, a mensagem diz o motivo.

## 3. Fora do escopo

- Mudar a regra. Ela continua igual: nada que o servidor recusa hoje passa a ser aceito, e nada que ele aceita passa a ser recusado.
- Medir se a regra faz gente desistir do cadastro (pós-lançamento, card #92).
- Troca de senha do Dono: hoje só o Membro troca senha (`/api/v1/minha-conta/senha`). O Dono usa "Esqueci a senha".
- Endpoint que avalia a senha no servidor enquanto a pessoa digita (ver §5.4).

## 4. Atores e permissões

| Ator | Onde cria senha |
|---|---|
| Visitante | Cadastro (`/cadastro`). |
| Dono ou Membro sem sessão | Redefinir senha (`/redefinir-senha`, link do e-mail). |
| Assistente convidada | Aceite do convite (`/convite` e o antigo `/convite-assistente`, link do e-mail). |
| Membro (Assistant) | **Minha conta › Trocar senha** (`/conta`). |

Ninguém ganha permissão nova.

## 5. Comportamento

### 5.1. A regra de hoje (servidor)

O Identity recusa a senha em três lugares:

| # | Regra | Onde |
|---|---|---|
| R1 | Pelo menos 10 caracteres. | `OpcoesDeConta.Aplicar` (`RequiredLength = 10`) |
| R2 | Pelo menos uma letra minúscula. | `OpcoesDeConta.Aplicar` (`RequireLowercase = true`) |
| R3 | Não ser comum. | `SenhaComumValidador.EhComum`, registrado em `Dependencias.cs` |

R3 compara em minúsculas e sem acento e recusa quando a senha:

- R3a. Está na lista `Conta/senhas-comuns.txt`.
- R3b. É igual ao e-mail ou à parte antes do `@`.
- R3c. Não tem nenhuma letra (só números e símbolos).
- R3d. É uma palavra da lista ou um termo do domínio (`TermosDoDominio`: aralu, casamento, noiva, cerimonialista…) só com números e símbolos antes ou depois. Ex.: `aralu2026!`.
- R3e. Tem até 3 letras e os dígitos, juntos, formam sequência (`0123456789` ou o contrário) ou repetem um só dígito, com 4 dígitos ou mais. Ex.: `12345678ab`.

A regra vale nos quatro fluxos: `UserManager.CreateAsync` (cadastro, em `CadastroDeConta`), `ResetPasswordAsync` (`ContaEndpoints.RedefinirSenha`), `AddPasswordAsync` (`EquipeServico.AceitarConviteAsync`) e `ChangePasswordAsync` (`EquipeServico.TrocarSenhaAsync`). Os quatro formulários hoje só conferem 10 caracteres no navegador.

### 5.2. Níveis

| Nível | Quando | O que diz |
|---|---|---|
| (nada) | Campo vazio. | Só a legenda. |
| **Fraca** | Falha em qualquer regra de §5.1. É exatamente "o servidor recusaria". | "Fraca: ainda não pode ser usada." |
| **Média** | Passa em todas as regras e não é forte. | "Média: pode ser usada." |
| **Forte** | Passa em todas as regras e tem 16 caracteres ou mais, ou 12 ou mais com 3 destes 4 tipos: minúscula, maiúscula, número, símbolo (espaço conta como símbolo). | "Forte." |

- Média e forte são aceitas pelo servidor. O nível forte é só um incentivo: não bloqueia nada.
- O formulário não envia senha fraca. O erro aparece no campo, como os outros erros de validação.
- Exemplos: `aralu2026!` fraca (R3d); `12345678ab` fraca (R3e); `minhacasaazul` média; `ceu-de-junho-42` forte; `tucano azul na janela` forte.

### 5.3. Legenda

Fica embaixo do campo de senha nova, no lugar do `mat-hint` atual ("Pelo menos 10 caracteres. Evite senhas comuns."). Cada item mostra se foi cumprido (ícone + palavra, não só cor). Antes de digitar, os itens ficam neutros.

1. Pelo menos 10 caracteres (mostra quantos faltam).
2. Pelo menos uma letra minúscula.
3. Ter letras, não só números e símbolos (R3c).
4. Não ser uma das senhas mais usadas (R3a).
5. Não ser o nome da Aralu, uma palavra de casamento ou uma palavra comum só com números e símbolos em volta, como `aralu2026!` (R3d).
6. Não ser sequência de números com poucas letras, como `12345678ab` (R3e).
7. Ser diferente do seu e-mail (R3b).

~~Dica fixa: "Junte três ou mais palavras, como ceu-de-junho-42."~~ Removida por decisão do dono (30/11): sem dica e sem exemplo de senha.

### 5.4. Onde a regra roda no navegador

- **A avaliação é local.** Uma função pura repete §5.1 no frontend. A senha não sai do navegador antes do envio do formulário. Não há endpoint de checagem: ele receberia a senha a cada pausa na digitação, viraria oráculo público e pediria rate limit próprio.
- **A lista vai para o frontend.** `senhas-comuns.txt` tem 468 linhas, cerca de 4,6 KB (perto de 2 KB comprimido). Entra num módulo TypeScript carregado só com as quatro telas (todas já são rotas lazy). Não vai para a landing.
- **Expor a lista não é risco relevante.** Ela é feita de senhas de vazamentos públicos e de palavras óbvias do setor. A proteção da conta não depende de o atacante não conhecer a lista: o login tem bloqueio após 5 tentativas (`OpcoesDeConta`), limite por e-mail (`LimiteLoginPorEmail`) e a senha é guardada como hash.
- **Mesma lista nos dois lados.** O backend continua lendo o `.txt` embutido. A cópia do frontend é gerada a partir dele, e um teste do backend falha se as duas diferirem.
- **E-mail.** No cadastro, o e-mail vem do campo do formulário. Em **Minha conta**, de `minhaConta().email`. No redefinir e no convite a tela não conhece o e-mail. Para que R3b também apareça antes do envio, essas telas pedem o e-mail ao servidor ao abrir (§7). Se o link for inválido, a tela já mostra "O link é inválido ou expirou." antes da pessoa digitar.

### 5.5. Mensagem do servidor

O servidor continua sendo quem decide. Quando recusa, a mensagem diz o motivo, sem repetir a senha nem dizer qual palavra da lista bateu.

| Regra | Mensagem |
|---|---|
| R1 | "Use pelo menos 10 caracteres." (igual a hoje) |
| R2 | "Use pelo menos uma letra minúscula." (hoje: "A senha não atende às regras.") |
| R3a | "Essa senha está entre as mais usadas." |
| R3b | "A senha não pode ser igual ao seu e-mail." |
| R3c | "Use letras, não só números e símbolos." |
| R3d | "Palavras comuns ou de casamento com números em volta são fáceis de adivinhar." |
| R3e | "Sequência de números com poucas letras é fácil de adivinhar." |

- Com mais de um motivo, vale a ordem R1, R3, R2 (a mesma de `MotivoSenha.De` hoje).
- O mesmo texto sai nos quatro fluxos. Hoje convite e troca usam `MotivoSenha.Mensagem(MotivoSenha.De(...))` e cadastro passa por `ResultadoCadastro`, que perde o detalhe.
- Nada de senha em log, URL ou query. `LogSeguranca` não recebe a senha (já é assim).

## 6. Dados e migrations

Sem migration.

- `SenhaComumValidador`: `EhComum` passa a devolver o motivo (R3a a R3e) por um método novo, por exemplo `Avaliar(senha, email)`. `EhComum` continua existindo e com o mesmo resultado. O `IdentityError` mantém `Code = "SenhaComum"` e leva a mensagem do motivo em `Description`.
- `MotivoSenha`: a mensagem sai dos erros do Identity (motivo + detalhe), não de três textos fixos. `PasswordRequiresLower` ganha mensagem própria.
- `CadastroDeConta.CriarDonoAsync`: devolve também a mensagem da senha recusada.
- `senhas-comuns.txt`: as linhas 5 a 39 e várias outras (`print(len(saida),`, `saida.add(...)`, `range(1,`, `"aralu`…) são restos do script que montou a lista, não senhas. Limpar. Isso não enfraquece a regra: ninguém usa esses textos como senha, e as palavras de verdade ficam. Comentário do cabeçalho: dizer "antes ou depois" em vez de "sufixo".

## 7. Contrato de API

Provisório até a seção Design.

Mudam só as mensagens: corpo de erro igual ao de hoje (`ErroResposta`: `code`, `message`, `motivo`). `motivo` continua `curta`, `comum` ou `regras`; `message` passa a ter o texto de §5.5.

Novos, públicos, com rate limit `publico-ip`, sem a senha no corpo:

| Método e rota | Corpo | Resposta |
|---|---|---|
| `POST /api/v1/conta/redefinir-senha/verificar` | `{ usuarioId, token }` | 200 `{ email }`. Token inválido ou vencido: 400 `token`, "O link é inválido ou expirou." |
| `POST /api/v1/conta/aceitar-convite/verificar` | `{ usuarioId, token }` | 200 `{ email }`. Convite inválido, vencido ou já aceito: 400 `token`, "Este convite expirou. Peça um novo ao responsável pela conta." |

- POST para o token não ir para log de URL do servidor.
- Usuário inexistente e token errado dão a mesma resposta (sem enumeração).
- O token não é consumido. Só quem recebeu o link no e-mail fica sabendo o e-mail.

## 8. Telas

| Tela | Arquivo | Muda |
|---|---|---|
| Criar conta | `src/frontend/src/app/pages/cadastro/cadastro.page.ts` | Indicador e legenda no campo Senha; validador local no lugar de `Validators.minLength(10)`; erro do servidor com `motivo` aparece no campo. |
| Redefinir senha | `src/frontend/src/app/pages/redefinir-senha/redefinir-senha.page.ts` | Idem, no campo Nova senha. Chama `.../verificar` ao abrir. |
| Criar sua senha (convite) | `src/frontend/src/app/pages/assistentes/convite-assistente.page.ts` | Idem. Chama `.../verificar` ao abrir. |
| Minha conta › Trocar senha | `src/frontend/src/app/pages/conta/area-usuario.page.ts` | Idem, no campo Nova senha. |

Peças novas (nomes sugeridos):

- `src/frontend/src/app/core/senha/avaliar-senha.ts`: função pura `avaliarSenha(senha, email?)` que devolve o nível e cada item da legenda. Normaliza como o servidor: minúsculas, NFD, remove marcas, NFC; letra `\p{L}`, dígito `\p{Nd}`.
- `src/frontend/src/app/core/senha/senhas-comuns.ts`: a lista.
- `src/frontend/src/app/shared/forca-senha.ts`: componente com o indicador e a legenda, usado nas quatro telas.
- `ContaClient` e `AssistentesClient`: as duas chamadas de verificar.

## Design (ui-ux-design)

28/11/2026. Fontes: `docs/design-system.md` (v5, §6 telas de acesso), `docs/marca/regras-de-design.md` (§4.3 estado = cor + ícone + palavra; §7 voz) e o código de `cadastro.page.ts`, `redefinir-senha.page.ts`, `convite-assistente.page.ts` e `area-usuario.page.ts`. Decisão do dono: indicador fraca/média/forte e legenda com a regra; a regra não muda.

### D1. O bloco "força da senha"

Fica logo abaixo do campo de senha nova, **fora** do `mat-form-field` (o `mat-hint` só tem uma linha). O `mat-hint` atual "Pelo menos 10 caracteres. Evite senhas comuns." sai.

```
Senha
[••••••••••••••                                  ]
▰▰▱  Média: pode ser usada.             ← nível (só depois de digitar)
✓ Pelo menos 10 caracteres
✓ Pelo menos uma letra minúscula
✓ Letras, não só números e símbolos
✓ Diferente do seu e-mail
✗ Não ser fácil de adivinhar
    Palavra comum ou de casamento com números em volta.   ← motivo, só quando falha
Dica: junte três ou mais palavras, como ceu-de-junho-42.
```

**Nível:**

- Barra de 3 partes (`div.grid.grid-cols-3.gap-1`, cada parte `h-1 rounded`), com as classes de cor que já existem: vazia `bg-border`; Fraca 1 parte `bg-error`; Média 2 partes `bg-warning`; Forte 3 partes `bg-success`. A barra é `aria-hidden="true"`: ela repete o texto ao lado.
- Ao lado, ícone de 20px + texto em `text-sm` na cor do texto principal (o texto carrega o sentido; a cor só reforça, regras-de-design §4.3):

| Nível | Ícone | Texto |
|---|---|---|
| (vazio) | — | Nada; só a legenda |
| Fraca | `error` (`text-error`) | **Fraca: ainda não pode ser usada.** |
| Média | `check_circle` (`text-warning`) | **Média: pode ser usada.** |
| Forte | `verified` (`text-success`) | **Forte.** |

**Legenda: 5 itens, não 7.** A §5.3 lista 7. Junto os três tipos de senha "fácil de adivinhar" (R3a, R3d, R3e) num item só e mostro o motivo exato embaixo dele, só quando falha. A lista fica curta no celular e a pessoa lê só o que precisa corrigir (regras-de-design §1, "Simples antes de completo"). A regra continua a mesma, item por item.

| # | Item | Regra | Detalhe enquanto digita |
|---|---|---|---|
| 1 | Pelo menos 10 caracteres | R1 | "Pelo menos 10 caracteres (faltam 3)" enquanto não cumpre |
| 2 | Pelo menos uma letra minúscula | R2 | — |
| 3 | Letras, não só números e símbolos | R3c | — |
| 4 | Diferente do seu e-mail | R3b | Só aparece quando a tela conhece o e-mail (D4) |
| 5 | Não ser fácil de adivinhar | R3a, R3d, R3e | Motivo abaixo, recuado, `text-xs text-muted`: R3a "Está entre as senhas mais usadas."; R3d "Palavra comum ou de casamento com números em volta, como aralu2026!."; R3e "Sequência de números com poucas letras, como 12345678ab." |

- Cada item: `li.flex.items-center.gap-2.text-sm` com ícone de 16px e o texto.
  - Antes de digitar: `radio_button_unchecked`, texto `text-muted`.
  - Cumprido: `check_circle` (`text-success`), texto normal, e `span.sr-only` "Cumprido:" antes do texto.
  - Não cumprido: `cancel` (`text-error`), texto normal, e `span.sr-only` "Falta:" antes do texto.
- **Dica fixa**, depois da lista: `p.text-xs.text-muted` "Dica: junte três ou mais palavras, como ceu-de-junho-42."
- Os itens 2 e 3 só ficam "Falta" depois que a pessoa digitou algo; com o campo vazio, todos ficam neutros.

### D2. Erros

| Quando | Onde | Texto |
|---|---|---|
| Envio com senha fraca | `mat-error` do campo; o formulário não chama a API | "A senha ainda é fraca. Veja o que falta abaixo." |
| Campo vazio | `mat-error` | "Informe a senha." (como hoje) |
| Servidor recusa (diferença rara de Unicode) | `mat-error` do campo, com a mensagem da API (§5.5) | Texto do servidor |
| Confirmação diferente (cadastro) | Como hoje | "As senhas não conferem." |

O botão principal só desabilita enquanto envia (design-system §6), não quando a senha é fraca: a pessoa toca, vê o erro e a legenda diz o que falta.

### D3. As quatro telas

| Tela | Campo com o bloco | E-mail para o item 4 | Mudança extra |
|---|---|---|---|
| Criar conta (`/cadastro`) | Senha | Campo E-mail do formulário | — |
| Redefinir senha (`/redefinir-senha`) | Nova senha | `.../redefinir-senha/verificar` | Subtítulo vira "Crie a nova senha da conta {e-mail}." |
| Criar sua senha (convite) | Senha | `.../aceitar-convite/verificar` | Subtítulo vira "Crie sua senha para entrar com {e-mail}." |
| Minha conta › Trocar senha | Nova senha | `minhaConta().email` | O bloco fica abaixo de "Nova senha", na mesma coluna |

O campo de confirmação não leva o bloco. O e-mail no subtítulo confirma para quem abriu o link qual conta está sendo mexida; ele só aparece para quem tem o token válido (§7).

### D4. Estados de redefinir senha e convite

| Momento | O que aparece |
|---|---|
| Verificando o link | `app-estado titulo="Carregando…"` dentro da `app-casca-acesso`, no lugar do formulário. |
| Link válido | O formulário, com o e-mail no subtítulo e o item 4 na legenda. |
| Link inválido ou vencido (redefinir) | `app-estado` com ícone `link_off`, título "Este link não vale mais", texto "O link é inválido ou expirou." e o `mat-flat-button` "Pedir novo link" → `/esqueci-senha`. |
| Convite inválido, vencido ou já aceito | `app-estado` com ícone `link_off`, título "Este convite não vale mais" e o texto "Este convite expirou. Peça um novo ao responsável pela conta." Sem botão. |
| Falha de rede ao verificar | O formulário aparece sem o item 4 (a tela não sabe o e-mail); o servidor ainda confere tudo no envio. |
| 429 (muitas tentativas) | Toast de erro com a mensagem da API. |
| Sucesso | Como hoje em cada tela. |

### D5. Celular (< 960px)

- As telas de acesso já viram uma coluna abaixo de `lg`. O bloco ocupa a largura do campo.
- O bloco tem cerca de 7 linhas (nível, 5 itens e a dica). Com o teclado aberto, o nível e os primeiros itens ficam logo abaixo do campo, à vista enquanto a pessoa digita.
- Nenhum texto de item passa de uma linha a 360px; o motivo do item 5 pode quebrar em 2.

### D6. Acessibilidade

- O `input` da senha nova tem `aria-describedby` apontando para a legenda e para a dica: quem usa leitor de tela ouve as regras ao entrar no campo.
- O texto do nível fica num elemento com `aria-live="polite"` e **só muda quando o nível muda** (critério 13), não a cada tecla.
- Os itens da legenda não são `aria-live` (seriam lidos a cada tecla). O estado de cada item vem em palavra ("Cumprido:" / "Falta:", `sr-only`), não só pelo ícone.
- Ícones decorativos com `aria-hidden="true"`.
- Contraste: o texto do nível e dos itens fica na cor do texto principal (passa AA). Ícones e barra nas cores de estado do template ficam abaixo de 3:1 no claro (mapa de design, P2), mas repetem o que o texto já diz. Com a P2, passam a cumprir também.
### D7. O que a tela precisa da API

| Tela | Dado | Rota |
|---|---|---|
| Redefinir senha | `email` do link | `POST /api/v1/conta/redefinir-senha/verificar` (§7) |
| Convite | `email` do convite | `POST /api/v1/conta/aceitar-convite/verificar` (§7) |
| As quatro | Mensagem por motivo no erro | Rotas de hoje (§5.5) |

### D8. Ajustes pedidos ao contrato

- **A1. Mensagem do R3d mais curta.** A da §5.5 tem 25 palavras (a regra da interface é até 20). Texto final, sem a dica (decisão do dono de 30/11): **"Palavras comuns ou de casamento com números em volta são fáceis de adivinhar."**
- **A2. R3a** sem o "Escolha outra." repetido no fim, que não diz o que fazer. Texto final, sem a dica (decisão do dono de 30/11): **"Essa senha está entre as mais usadas."**
- Fora isso, o contrato atende as telas.

### D9. Propostas (precisam de ok do humano; não entram neste card sem aprovação)

1. **Componente compartilhado `app-forca-senha` no design system.** Problema: o bloco é usado em 4 telas e não existe hoje. Proposta: registrar o componente (barra de 3 partes, nível e legenda, D1) em `docs/design-system.md` (§2 e §6) depois de pronto. Impacto: médio (um desenho só nas 4 telas). Esforço: P (é o mesmo trabalho do card). **É componente novo: precisa de ok do humano.**
2. **Botão "Mostrar senha".** Problema: com senha longa ("ceu-de-junho-42") digitada no celular, errar uma letra é fácil e o campo esconde tudo. Proposta: `mat-icon-button` em `matIconSuffix` com `visibility` / `visibility_off`, `aria-label` e `matTooltip` "Mostrar senha" / "Esconder senha", nas telas de acesso e em Minha conta. Impacto: médio (menos erro, menos "Esqueci a senha"). Esforço: P. **Precisa de ok do humano.**

## 9. Critérios de aceite

1. Em `/cadastro`, digitar `Aralu2026!` mostra **Fraca** e marca como não cumprido o item 5 da legenda.
2. Digitar `minhacasaazul` mostra **Média**; `ceu-de-junho-42` mostra **Forte**.
3. Com o e-mail `maria.souza@exemplo.com` no cadastro, a senha `maria.souza` mostra **Fraca** e o item 7 não cumprido.
4. Com senha fraca, "Criar conta" não chama a API e o campo mostra o erro.
5. Para cada caso da tabela de testes do backend (`SenhaComumValidadorTests` e os novos), o frontend dá fraca exatamente quando o servidor recusa.
6. `POST /api/v1/conta/cadastro` com `aralu2026!` responde 400 com a mensagem de R3d; com `12345678ab`, a de R3e; com `ABCDEFGHIJK1`, a de R2.
7. Redefinir, aceitar convite e trocar senha devolvem as mesmas mensagens de §5.5 para as mesmas senhas.
8. Em `/redefinir-senha` com link válido, a tela recebe o e-mail e a senha igual à parte antes do `@` mostra **Fraca**. Com link inválido, a tela avisa antes de qualquer digitação.
9. `.../verificar` com token errado ou usuário inexistente dá a mesma resposta 400; passar do limite dá 429.
10. Nenhuma requisição leva a senha antes do envio do formulário (conferido na aba de rede).
11. O teste de paridade falha se uma linha mudar só em `senhas-comuns.txt` ou só na cópia do frontend.
12. As senhas aceitas hoje continuam aceitas e as recusadas continuam recusadas (testes atuais de `SenhaComumValidadorTests` e `ContaFluxoTests` sem mudança de resultado).
13. O nível é anunciado ao leitor de tela só quando muda (região `aria-live="polite"`), não a cada tecla.

## 10. Riscos

- **Divergência entre os dois lados.** A lógica fica duplicada em C# e TypeScript. Mitigação: mesma tabela de casos nos dois testes e teste de paridade da lista. Diferenças raras de Unicode (`ToLowerInvariant` e `toLowerCase`, letras fora do BMP) podem existir; nesses casos vale o servidor e a mensagem explica.
- **Lista exposta no bundle.** Aceito (§5.4). A limpeza evita publicar restos de script.
- **Verificar devolve o e-mail.** Só para quem tem token válido, que já recebeu o e-mail. Com rate limit.
- **Mensagem por motivo** revela qual regra falhou. As regras já são públicas na legenda; não há dado de outra pessoa.

## 11. Tarefas

- **ui-ux-design:** indicador (barra ou etiqueta) e legenda nas quatro telas, celular primeiro; estado com cor + ícone + palavra (regras-de-design, seção de estados); texto final dos itens.
- **dev-backend:** `SenhaComumValidador.Avaliar` e mensagens por motivo; `MotivoSenha` e `CadastroDeConta` sem perder o detalhe; limpeza de `senhas-comuns.txt`; os dois endpoints de verificar com `publico-ip`; teste de paridade da lista; casos novos em `SenhaComumValidadorTests` e `ContaFluxoTests`.
- **dev-frontend:** `avaliar-senha.ts`, cópia da lista, componente `forca-senha`, validador nas quatro telas, chamadas de verificar, erro do servidor no campo; testes (vitest) com a mesma tabela de casos do backend.
- **qa:** critérios 1 a 13 nos quatro fluxos, em celular e computador; leitor de tela no indicador.

## 12. Perguntas em aberto

Nenhuma indispensável. Os limiares de **Forte** (16, ou 12 com 3 tipos) são proposta e podem mudar sem afetar o que o servidor aceita.
