// Gera src/styles/phosphor-usados.css: a folha do Phosphor só com os ícones do mapa de src/app/shared/icones.ts.
// A folha completa tem 1.530 ícones e estoura o limite do bundle inicial; esta fica com cerca de 150.
// Rode depois de incluir um ícone no mapa:  node tools/gerar-icones.cjs   (dentro de src/frontend)
const fs = require('fs');
const path = require('path');

const raiz = path.resolve(__dirname, '..');
const origem = fs.readFileSync(path.join(raiz, 'node_modules/@phosphor-icons/web/src/regular/style.css'), 'utf8');
const mapa = fs.readFileSync(path.join(raiz, 'src/app/shared/icones.ts'), 'utf8');

const usados = new Set([...mapa.matchAll(/^  [a-z_0-9]+: '([a-z0-9-]+)',$/gm)].map((m) => m[1]));
const padrao = mapa.match(/ICONE_PADRAO = '([a-z0-9-]+)'/);
if (padrao) usados.add(padrao[1]);

const regras = [];
const faltando = [];
for (const nome of [...usados].sort()) {
  const achado = origem.match(new RegExp(`\\.ph\\.ph-${nome}:before \\{\\s*content: "(\\\\[0-9a-f]+)";\\s*\\}`));
  if (!achado) {
    faltando.push(nome);
    continue;
  }
  regras.push(`.ph.ph-${nome}:before { content: "${achado[1]}"; }`);
}
if (faltando.length) {
  console.error('Ícones que não existem no Phosphor:', faltando.join(', '));
  process.exit(1);
}

const css = `/* Gerado por tools/gerar-icones.cjs a partir de src/app/shared/icones.ts. Não edite à mão. */
/* Phosphor Icons 2.1 (MIT), só os ícones usados no app. A fonte vem do pacote @phosphor-icons/web. */
@font-face {
  font-family: "Phosphor";
  src: url("../../node_modules/@phosphor-icons/web/src/regular/Phosphor.woff2") format("woff2");
  font-weight: normal;
  font-style: normal;
  font-display: block;
}

.ph {
  font-family: "Phosphor" !important;
  speak: never;
  font-style: normal;
  font-weight: normal;
  font-variant: normal;
  text-transform: none;
  line-height: 1;
  letter-spacing: 0;
  -webkit-font-feature-settings: "liga";
  font-feature-settings: "liga";
  -webkit-font-variant-ligatures: discretionary-ligatures;
  font-variant-ligatures: discretionary-ligatures;
  -webkit-font-smoothing: antialiased;
  -moz-osx-font-smoothing: grayscale;
}

${regras.join('\n')}
`;
fs.writeFileSync(path.join(raiz, 'src/styles/phosphor-usados.css'), css);
console.log(`phosphor-usados.css: ${regras.length} ícones`);
