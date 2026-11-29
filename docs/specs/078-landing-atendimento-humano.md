# 078. Landing: atendimento humano como diferencial

**Status: aprovada para implementação (29/11/2026).** Fonte: card #98 do Trello. Decisão do dono (28/11/2026): por enquanto o suporte é só por e-mail, em `suporte@aralu.com.br`. Não há WhatsApp nem horário definido. Complementa a [SPEC-068](068-landing-page.md). A revisão jurídica dos termos é o card #100.

> **Contrato fechado pelo staff em 29/11/2026**, depois da seção Design. Vale o contrato desta spec com os ajustes abaixo. Propostas da seção Design marcadas "precisa de ok do humano" não entram.
>
> - Sem mudança de API. Suporte só por e-mail, `suporte@aralu.com.br`, sem horário e sem prazo de resposta (decisão do dono).
> - Textos finais da seção Design para `TrocaDePlano` e para o rodapé dos e-mails da Aralu ("Dúvidas? Responda a este e-mail ou escreva para suporte@aralu.com.br.").
> - `contato@aralu.com.br` fica nos termos (§14) e na política até o dono responder se a caixa existe.
> - Decisão do dono (29/11/2026): `contato@aralu.com.br` não existe. Todo contato passa a `suporte@aralu.com.br`, inclusive termos (§9 e §14) e política (direitos do titular e encarregado), trocando só o endereço, sem mudar cláusula. `contato@` some do código.
> - Aprovado também (proposta 7 da seção Design): item "Falar com o suporte" no menu da conta e uma linha com o e-mail de suporte na tela Assinatura e na conta bloqueada.


## 1. Identificador e nome

SPEC-078. Seção de atendimento na landing e um só e-mail de suporte (`suporte@aralu.com.br`) na landing, nos textos legais, no app e nos e-mails da Aralu.

## 2. Objetivo

O diferencial da Aralu é atendimento de gente, próximo. A landing passa a dizer isso numa seção própria, com o canal real: e-mail, respondido por uma pessoa. Todo lugar que cita suporte mostra o mesmo endereço.

## 3. Fora do escopo

- WhatsApp, chat, telefone e formulário de contato (a SPEC-068 §3 já deixa só o cadastro como caminho).
- Dia e horário de atendimento: não existem. Nenhum texto promete horário.
- Prazo de resposta: só entra se o dono decidir (§12).
- Cláusulas dos termos de uso e da política de privacidade. Só muda o endereço de e-mail. `CadastroDeConta.VersaoTermos` e a vigência não mudam.
- Manual de uso em PDF/HTML (`docs/manual`, `src/frontend/public/manual`): hoje não cita suporte; fica como está.

## 4. Atores e permissões

| Ator | Vê |
|---|---|
| Visitante | Seção de atendimento, pergunta frequente e rodapé da landing; termos e política. |
| Organizer, Assistant | Linha de suporte na tela **Manual de uso** e nos e-mails da Aralu. |
| Cliente, fornecedor e equipe de apoio | Nada novo. Os e-mails que recebem são em nome da assessoria e não levam o suporte da Aralu. |

## 5. Comportamento

### 5.1. Onde o e-mail aparece hoje

| Lugar | Arquivo | Hoje | Passa a |
|---|---|---|---|
| Dados da landing | `src/landing/src/config.ts` (`empresa.contato`) | `contato@aralu.com.br` | Ganha `empresa.suporte = 'suporte@aralu.com.br'`. |
| Cópia no app | `src/frontend/src/app/pages/legal/legal.dados.ts` (`empresa.contato`) | `contato@aralu.com.br` | Idem. |
| Rodapé da landing | `src/landing/src/components/Rodape.astro` | `empresa.contato` | `empresa.suporte`. |
| Termos, §9 "Disponibilidade e suporte" | `src/landing/src/pages/termos-de-uso.astro` e `src/frontend/src/app/pages/legal/termos-de-uso.page.ts` | "O suporte é feito por e-mail, em contato@…" | Mesma frase, com `empresa.suporte`. |
| Termos, §14 "Contato" | os mesmos dois arquivos | `empresa.contato` | Depende de §12, pergunta 2. |
| Política: direitos do titular e encarregado | `src/landing/src/pages/politica-de-privacidade.astro` e `src/frontend/src/app/pages/legal/politica-de-privacidade.page.ts` | `empresa.contato` | Depende de §12, pergunta 2. |
| App: tela de upgrade | `src/backend/Project.Infrastructure/Assinaturas/TrocaDePlano.cs` (linhas 270 e 297) | "Fale com o suporte…", "Fale com a gente…", sem canal | Incluir "Escreva para suporte@aralu.com.br." |
| App: página de aceite | `src/frontend/src/app/pages/modelos-funil/pagina-aceite.ts` (linha 261) | "Fale com o nosso suporte.", sem canal | "Escreva para suporte@aralu.com.br." com `mailto`. |
| App: Manual de uso | `src/frontend/src/app/pages/ajuda/manual.page.ts` | Nada | Linha "Dúvidas? Escreva para suporte@aralu.com.br." no cabeçalho. |
| App: rodapé | `src/frontend/src/app/layout/casca.component.ts` | O app não tem rodapé de página | Sem mudança. |
| E-mails da Aralu | `src/backend/Project.Infrastructure/Conta/EmailModelo.cs` | Rodapé "Aralu · Tudo em dia" e o motivo; nenhum contato | Linha de suporte no rodapé (§5.3). |

Fora isso, nenhum outro endereço `@aralu.com.br` aparece para o usuário. `Email__From` (remetente) vem do `.env` e não muda nesta spec.

### 5.2. Seção na landing (`src/landing/src/pages/index.astro`)

- Nova seção logo depois de "Por que a Aralu" (`#diferenciais`) e antes dos depoimentos. Âncora `#atendimento`.
- Conteúdo, texto provisório até o Design:
  - Título: "Quem responde é uma pessoa".
  - Texto: "Mandou uma dúvida para o suporte? Quem lê e responde é alguém da equipe da Aralu, que conhece o trabalho de cerimonial."
  - Link `mailto:suporte@aralu.com.br`, com o endereço visível.
- O e-mail é link, não botão: a regra da SPEC-068 §5.4 é um botão principal por dobra, **Experimentar por 14 dias**.
- Sem horário e sem prazo enquanto §12, pergunta 1, não for decidida.
- Texto segue a voz da SPEC-068 §5.4: sem emoji, sem "completo", "inovador", "inteligente".
- Ícone Phosphor por `Icone.astro`, como nos diferenciais (ex.: `envelope-simple`, peso `light`).

Também na landing:

- **Pergunta frequente** nova em `src/landing/src/conteudo.ts` (`perguntas`), que aparece em `/` e `/planos` e entra no `FAQPage`: "Como falo com a Aralu?" → "Por e-mail, em suporte@aralu.com.br. Quem responde é uma pessoa da equipe."
- **Dados estruturados** (`Organization` em `index.astro`): `contactPoint` com `contactType: "customer support"`, o e-mail e `availableLanguage: "Portuguese"`. Sem horário.

### 5.3. E-mails da Aralu

- Só nos e-mails da própria Aralu para quem usa o sistema:
  - `EmailMensagens`: confirmação de e-mail, redefinição de senha, código de redefinição, convite para a equipe.
  - `EmailsAssinatura`: trial acabando, pagamento confirmado, pagamento em atraso, desconto acabando, upgrade, downgrade agendado e aplicado.
- Rodapé, abaixo de "Aralu · Tudo em dia": "Dúvidas? Escreva para suporte@aralu.com.br." No HTML e no texto puro.
- Esses e-mails levam `Reply-To: suporte@aralu.com.br`. Quem responde ao e-mail chega no suporte.
- Os e-mails enviados em nome da assessoria (`AvisoMudancaEvento`, `AcessoLinkClienteServico`, `BriefingAcessoServico`, `EquipeAcessoServico`) não mudam: a Aralu aparece no máximo no rodapé (regras-de-design, e-mail em nome da cerimonialista).
- Proposta de código: campo opcional novo em `EmailConteudo` (por exemplo `bool DaAralu`), usado por `EmailModelo` e `MailKitEmailSender`. O endereço fica numa constante só no backend.

## 6. Dados e migrations

Sem migration.

## 7. Contrato de API

Sem mudança de API. Muda só o texto das mensagens de `TrocaDePlano`.

## 8. Telas

- Landing: `src/landing/src/pages/index.astro` (seção nova e `contactPoint`), `src/landing/src/conteudo.ts` (pergunta), `src/landing/src/config.ts`, `src/landing/src/components/Rodape.astro`, `src/landing/src/pages/termos-de-uso.astro`, `src/landing/src/pages/politica-de-privacidade.astro`.
- App: `src/frontend/src/app/pages/legal/legal.dados.ts`, `termos-de-uso.page.ts`, `politica-de-privacidade.page.ts`, `src/frontend/src/app/pages/ajuda/manual.page.ts`, `src/frontend/src/app/pages/modelos-funil/pagina-aceite.ts`.
- E-mail: `EmailModelo.cs`, `MailKitEmailSender.cs`, `EnvioEmail.cs` (`EmailConteudo`), `EmailMensagens.cs`, `EmailsAssinatura.cs`.

## Design (ui-ux-design)

28/11/2026. Fontes: `src/landing/src/pages/index.astro`, `conteudo.ts`, `components/Rodape.astro` (tokens `--cor-*` da landing, já com os nomes do manual), `docs/marca/regras-de-design.md` (§7 voz, §9 e-mails) e a SPEC-068. Decisão do dono: suporte só por e-mail, `suporte@aralu.com.br`; sem WhatsApp, sem telefone, sem horário. Nenhum texto abaixo promete horário ou prazo.

### D1. Seção `#atendimento` na landing

Entre "Por que a Aralu" (`#diferenciais`) e `<Depoimentos />`, como a §5.2. É uma seção própria, não um 4º cartão em "Por que a Aralu": o dono quer o atendimento como diferencial, e um cartão a mais na grade de 3 some entre os outros.

```
┌ section.secao#atendimento ────────────────────────────────────────────┐
│ .pagina .atendimento (2 colunas a partir de 900px)                    │
│                                                                       │
│  Quem responde é uma pessoa            ┌ .cartao ────────────────────┐ │
│  (h2.titulo-secao)                     │ [envelope-simple, light]    │ │
│                                        │ Escreva para                │ │
│  Mandou uma dúvida para o suporte?     │ suporte@aralu.com.br  ← link│ │
│  Quem lê e responde é uma pessoa da    │ Conte o que aconteceu e em  │ │
│  equipe da Aralu.                      │ qual tela você estava.      │ │
│  (p.texto-grande)                      └─────────────────────────────┘ │
└───────────────────────────────────────────────────────────────────────┘
```

- **Componentes e classes que já existem:** `section.secao`, `div.pagina`, `h2.titulo-secao`, `p.texto-grande`, `li/div.cartao` (o mesmo cartão dos diferenciais, com `padding: 24px`, `32px` a partir de 1024px), `Icone.astro` com `envelope-simple` e `peso="light"` na cor `--cor-icone-apoio`, e a classe `entra` para a entrada, como as outras seções. Nada de estilo novo além da grade de 2 colunas da seção (`.atendimento`, no mesmo formato de `.dia-grade`: 1 coluna; `grid-template-columns: 1fr 1fr; gap: 80px` a partir de 900px).
- **Textos finais:**

| Elemento | Texto |
|---|---|
| Título (`h2`) | **Quem responde é uma pessoa** |
| Texto | **Mandou uma dúvida para o suporte? Quem lê e responde é uma pessoa da equipe da Aralu.** |
| Rótulo no cartão (`p.texto-apoio`) | **Escreva para** |
| Link | **suporte@aralu.com.br** (`a[href="mailto:suporte@aralu.com.br"]`) |
| Dica (`p.texto-apoio`) | **Conte o que aconteceu e em qual tela você estava.** |

- Tirei do texto provisório "que conhece o trabalho de cerimonial": não tenho como confirmar e a marca pede frase com dado concreto, sem promessa (regras-de-design §7). A dica do cartão ajuda quem escreve e encurta a troca de e-mails.
- **O e-mail é link, não botão** (SPEC-068 §5.4: um botão principal por dobra, "Experimentar por 14 dias"). Estilo: `font-weight: 600`, `font-size: 20px`, `color: var(--cor-texto-link)`, sublinhado, `display: inline-flex; min-height: 44px; align-items: center` (alvo de toque do manual).
- **Prazo de resposta (§12, pergunta 1):** se o dono decidir um prazo, ele entra como última linha do cartão, no mesmo `p.texto-apoio` ("Respondemos em até X dias úteis."). Sem decisão, a linha não existe.

### D2. Pergunta frequente, rodapé e dados estruturados

- **Pergunta** (`conteudo.ts`, `perguntas`): "Como falo com a Aralu?" → **"Por e-mail, em suporte@aralu.com.br. Quem responde é uma pessoa da equipe da Aralu."** Entra depois da última pergunta sobre preço e teste, para não empurrar as dúvidas de quem ainda decide.
- **Rodapé** (`Rodape.astro`): o link de e-mail passa a `empresa.suporte`, com o endereço como texto do link, no mesmo lugar e estilo de hoje (`min-height: 44px`).
- **`contactPoint`** do JSON-LD: como a §5.2, sem `hoursAvailable`.

### D3. Linha de suporte no app

| Lugar | Texto final | Forma |
|---|---|---|
| Manual de uso (`manual.page.ts`), cabeçalho | **"Dúvidas? Escreva para suporte@aralu.com.br."** | `p.text-muted.text-sm`, logo abaixo da frase "Um passo a passo da Aralu…", com o endereço em `a[href="mailto:…"]` |
| Tela de aceite (`pagina-aceite.ts`, modal de ajuda) | **"Prefere não montar? A Aralu monta a sua página a partir da sua apresentação. Escreva para suporte@aralu.com.br e mande o arquivo."** | No mesmo `p.destaque`, com o endereço em `mailto` |
| Troca de plano (`TrocaDePlano.cs`), upgrade abaixo do mínimo | **"O valor do upgrade fica abaixo do mínimo de cobrança (R$ 5,00). Para trocar de plano, escreva para suporte@aralu.com.br."** | Texto que a tela Assinatura já mostra no cartão do plano |
| Troca de plano, valor combinado | **"Sua conta tem um valor combinado com a Aralu. Para trocar de plano, escreva para suporte@aralu.com.br."** | Idem |

Nas mensagens de `TrocaDePlano` o endereço fica como texto (a tela mostra a mensagem da API como texto puro); dá para selecionar e copiar.

### D4. Rodapé dos e-mails da Aralu

Segue a regras-de-design §9.1 item 9 (rodapé em 12px, Neutro 600), abaixo da linha "Aralu · Tudo em dia" e do motivo do e-mail:

- HTML: **"Dúvidas? Responda a este e-mail ou escreva para suporte@aralu.com.br."**, com o endereço em `<a href="mailto:suporte@aralu.com.br">` na cor `#0F4D5C` (Petróleo), sublinhado.
- Texto puro: a mesma frase, com o endereço por extenso.
- "Responda a este e-mail" é o caminho mais curto, e o `Reply-To: suporte@aralu.com.br` da §5.3 faz ele funcionar.
- Só nos e-mails da própria Aralu (§5.3). Os enviados em nome da assessoria não mudam.

### D5. Estados

A landing é estática e o link é `mailto`: não há carregando, vazio nem erro. Sem programa de e-mail configurado, o navegador decide o que fazer com o `mailto`; o endereço continua visível para copiar, e por isso ele é o próprio texto do link (nunca "Fale conosco" escondendo o endereço).

### D6. Celular

- A seção vira 1 coluna: título e texto em cima, o cartão do e-mail embaixo, na largura toda.
- "suporte@aralu.com.br" a 20px cabe numa linha a 360px; o alvo do link tem 44px.
- O cartão fica no fluxo normal da página, sem nada preso na tela.

### D7. Acessibilidade

- O `h2` segue a ordem dos títulos da página (as outras seções também usam `h2`).
- O texto do link é o endereço: diz o destino e o canal, sem "clique aqui".
- O ícone é decorativo (`aria-hidden`, como os dos diferenciais).
- Contraste: `--cor-texto-link` (Petróleo `#0F4D5C` no claro) sobre o fundo da página passa AA; os textos usam os tokens de texto da landing, já medidos na SPEC-068.
- A entrada `entra` respeita "reduzir movimento", como as outras seções.

### D8. O que a tela precisa da API

Nada. Sem mudança de API.

### D9. Ajustes pedidos ao contrato

Nenhum na API. Para o dev-backend, só os textos finais do D3 (`TrocaDePlano`) e do D4 (rodapé dos e-mails), no lugar dos provisórios da §5.1 e da §5.3.

### D10. Propostas (precisam de ok do humano; não entram neste card sem aprovação)

1. **Suporte à mão dentro do app.** Problema: no app, o e-mail de suporte só aparece no Manual de uso; quem tem um problema na Assinatura ou com a conta bloqueada não o vê. Proposta: o item "Falar com o suporte" (ícone `mail`, `mailto:suporte@aralu.com.br`) no menu da conta da topbar, depois de "Minha conta", e a linha "Dúvidas sobre a cobrança? Escreva para suporte@aralu.com.br." na tela Assinatura e na tela de conta bloqueada do Dono. Impacto: médio (o suporte aparece onde a dúvida nasce). Esforço: P. É item novo no menu e texto novo em telas fora da §5.1: **precisa de ok do humano.**

## 9. Critérios de aceite

1. A página inicial da landing tem a seção `#atendimento` entre "Por que a Aralu" e os depoimentos, com link `mailto:suporte@aralu.com.br`.
2. Nenhum texto da landing ou do app cita horário, dia da semana, WhatsApp ou telefone de suporte.
3. O rodapé da landing mostra `suporte@aralu.com.br`.
4. Termos §9, na landing e no app, dizem "O suporte é feito por e-mail, em suporte@aralu.com.br." Fora os endereços, o texto dos termos e da política fica idêntico ao de antes (diff só nos e-mails).
5. A pergunta "Como falo com a Aralu?" aparece em `/` e `/planos` e no JSON-LD `FAQPage`.
6. O JSON-LD `Organization` tem `contactPoint` com o e-mail de suporte.
7. A tela **Manual de uso** do app mostra a linha de suporte com `mailto`.
8. As mensagens de `TrocaDePlano` e a página de aceite trazem o endereço.
9. Confirmação de e-mail e pagamento em atraso (exemplos) têm a linha de suporte no rodapé, em HTML e texto, e `Reply-To: suporte@aralu.com.br`.
10. O código de acesso do cliente e o aviso de mudança do evento não têm linha de suporte nem `Reply-To` da Aralu.
11. A verificação de links da landing passa.

## 10. Riscos

- **Caixa sem dono.** O endereço precisa existir e ser lido antes de publicar. Com `Reply-To`, respostas de e-mails automáticos também chegam lá.
- **Promessa sem prazo.** "Quem responde é uma pessoa" sem prazo pode gerar espera longa. Por isso o prazo é decisão do dono (§12).
- **Texto jurídico.** Trocar só o endereço não muda cláusula, mas a revisão do card #100 pode mudar a redação depois. A spec não antecipa essa revisão.
- **Duas cópias dos dados legais** (`config.ts` e `legal.dados.ts`). Já é assim; as duas mudam no mesmo PR.

## 11. Tarefas

- **ui-ux-design:** desenho e texto final da seção e da linha no Manual de uso; texto da linha do e-mail.
- **dev-backend:** campo em `EmailConteudo`, linha no rodapé de `EmailModelo` (HTML e texto), `Reply-To` em `MailKitEmailSender`, marcação nos e-mails de `EmailMensagens` e `EmailsAssinatura`, mensagens de `TrocaDePlano`; testes do modelo de e-mail.
- **dev-frontend:** landing (seção, pergunta, `contactPoint`, rodapé, config, termos e política) e app (`legal.dados.ts`, termos, política, Manual de uso, página de aceite). Atualizar a SPEC-068 (rodapé e P2) com o e-mail novo.
- **qa:** critérios 1 a 11; e-mails no Mailpit (`compose.e2e.yaml`).

## 12. Perguntas em aberto

1. **Prazo de resposta.** A seção mostra um prazo ("respondemos em até X dias úteis")? Sem decisão, fica sem prazo.
2. **`contato@aralu.com.br` continua?** A SPEC-068 (P2) ainda pede para confirmar que a caixa existe. Proposta: se não existir ou não for lida, termos §14 e a política (direitos do titular e encarregado) também passam a `suporte@aralu.com.br`, e `contato@` some do código. Se existir, ficam com `contato@` até o card #100.
