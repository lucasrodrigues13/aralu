# Fonte do manual

O manual tem uma fonte só, que serve à tela **Manual de uso** do sistema (menu Principal, rota `/ajuda`) e ao PDF `../manual-de-utilizacao-aralu.pdf`.

- `src/frontend/public/manual/index.html`: o texto do manual inteiro. É servido em `/manual/index.html`.
- `src/frontend/public/manual/shots/`: os prints que o manual usa.
- `docs/manual/fonte/roteiros/`: os scripts puppeteer que capturam os prints (`s01.js` … `s60.js`), os helpers (`h.js`, `h2.js`), o executor `s.js` e o gerador `pdf.js`.
- `docs/manual/fonte/anexos/`: arquivos usados na história (PDFs de contrato, comprovante, logo da assessoria).
- `docs/manual/pendencias.md`: o que mudou no sistema e ainda falta no manual.

Para mudar o texto, edite o `index.html`; a tela do sistema mostra a alteração no próximo deploy. O PDF só precisa ser gerado quando alguém pedir.

## Como refazer prints e PDF

1. Suba o sistema (`just up`, em http://localhost:8080) com a conta da história, `helena@atelieflordelis.test` (os roteiros usam a senha `Manual@2026`).
2. `npm install` em `docs/manual/fonte` (instala o puppeteer-core).
3. Abra o Edge com depuração remota:
   `msedge --headless=new --remote-debugging-port=9333 --user-data-dir=prof --disable-extensions --window-size=1366,850 --lang=pt-BR`
4. A partir de `src/frontend/public/manual` (os prints vão para `shots/`): `node ../../../../docs/manual/fonte/roteiros/s.js ./s13.js`.
5. PDF: `node ../../../../docs/manual/fonte/roteiros/s.js ./pdf.js`.

Os roteiros dependem dos dados criados pelos anteriores. Em base nova, rode em ordem.

Dados dos prints: só os da história (e-mails `.test`, telefones e documentos inventados). O CPF da Beatriz no capítulo 10 é o fictício `123.456.789-09` (`s21.js`, `s22.js`), e o CNPJ da assessoria (`11.222.333/0001-81`) é marcado como fictício no capítulo 2. O único contato da Aralu no manual é `suporte@aralu.com.br`. Nunca capture em staging nem em produção.

## Seções e âncoras

O manual tem um **Guia das telas** (SPEC-080): uma seção por tela ou função, com endereço próprio (`/manual/index.html#tela-eventos`). O texto do Guia está em `guia-das-telas.md` (conteúdo) e no `index.html` (publicado).

1. O id é escrito à mão no HTML. Nunca é gerado do título.
2. Formato: minúsculas, sem acento, palavras separadas por hífen, com prefixo `guia-` (grupo do menu), `tela-` (tela ou função), `cap-` (capítulo e subcapítulo, com dois dígitos: `cap-04-1`), `comp-` (complementares: `comp-a`, `comp-a-1`) ou `antes-`.
3. Trocar o título de uma tela **não** troca o id. Exemplo: se "Serviços e Fornecedores" mudar de nome, o id continua `tela-fornecedores`.
4. Id publicado não é apagado nem renomeado. Se uma tela sair do app, a seção fica com uma frase curta apontando para onde a função foi. Se duas seções se juntarem, a que some vira um `<span id="id-antigo"></span>` no início da que fica. Os capítulos complementares B e C viraram uma linha, mas continuam com o título e o id (`comp-b`, `comp-c`); por isso não há `<span id="comp-b">` na seção `tela-minha-conta` (o id não pode se repetir).
5. A lista oficial dos ids `guia-*` e `tela-*` está em `src/frontend/src/app/shared/ajuda/secoes-manual.ts` (`SECOES_MANUAL` e o tipo `SecaoManual`). A ajuda contextual (SPEC-081) só aceita ids desse tipo. Seção nova: acrescente o id lá e no HTML.
6. O teste `secoes-manual.spec.ts` lê o `index.html` e confere: todo id da lista existe; todo `id="tela-..."` e `id="guia-..."` do HTML está na lista; nenhum id se repete; todo `href="#..."` aponta para um id que existe; todo print de capítulo tem `loading="lazy"`, texto alternativo (`alt`, igual à legenda) e o arquivo existe; não há `<script>`, `on*=` nem nenhum recurso externo. As fontes ficam em `public/manual/fontes/` (licença OFL), sem Google Fonts.
7. O manual continua **sem JavaScript**: âncora, destaque (`:target`) e leitura no celular são só HTML e CSS.
8. Imagens dos capítulos usam `loading="lazy"`. Ao gerar o PDF, confira que ele ainda traz todos os prints (o `pdf.js` espera as imagens; na última geração entraram 46 de 46).

## "O que é" e "Como não usar"

Cada seção `tela-*` do Guia tem, além de "Para que serve", "O que dá para fazer" e o exemplo prático, os blocos **O que é** e **Como não usar**. O texto dos dois fica em `o-que-e-e-como-nao-usar.json` (um item por id de tela; nome de botão entre aspas simples vira `span.ui`). Depois de editar o JSON, rode:

```
node docs/manual/fonte/aplicar-blocos.js
```

O roteiro troca os blocos no `src/frontend/public/manual/index.html` (pode rodar quantas vezes precisar) e avisa se algum id do JSON não tiver seção. As páginas do grupo **Manual de Uso** do app (`/ajuda/<área>/<tela>`) leem esse mesmo `index.html`.
