// Aplica no manual (src/frontend/public/manual/index.html) os blocos "O que é" e "Como não usar" de cada tela,
// a partir de o-que-e-e-como-nao-usar.json. Pode rodar de novo: troca o bloco que já existe em vez de duplicar.
// Uso: node docs/manual/fonte/aplicar-blocos.js
const fs = require('fs');
const path = require('path');

const raiz = path.resolve(__dirname, '..', '..', '..');
const arquivo = path.join(raiz, 'src', 'frontend', 'public', 'manual', 'index.html');
const blocos = JSON.parse(fs.readFileSync(path.join(__dirname, 'o-que-e-e-como-nao-usar.json'), 'utf8'));

const escapar = (texto) => texto.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
// Nome de botão entre aspas simples vira span.ui, como no resto do manual.
const comBotoes = (texto) => escapar(texto).replace(/'([^']+)'/g, '<span class="ui">$1</span>');

let html = fs.readFileSync(arquivo, 'utf8');
let feitas = 0;
const faltando = [];

for (const [id, bloco] of Object.entries(blocos)) {
  const re = new RegExp(`(<section class="tela" id="${id}">)([\\s\\S]*?)(</section>)`);
  const achado = html.match(re);
  if (!achado) {
    faltando.push(id);
    continue;
  }
  let corpo = achado[2]
    .replace(/\n<div class="bloco oquee">[\s\S]*?<\/div>/g, '')
    .replace(/\n<div class="bloco evitar">[\s\S]*?<\/div>/g, '');

  const oQueE = `\n<div class="bloco oquee"><b class="rot">O que é</b>${comBotoes(bloco.oQueE)}</div>`;
  const evitar = `\n<div class="bloco evitar"><b class="rot">Como não usar</b>${comBotoes(bloco.naoUsar)}</div>`;

  // "O que é" entra antes de "Para que serve"; "Como não usar", logo depois do exemplo prático.
  corpo = corpo.replace(/\n<div class="bloco objetivo">/, `${oQueE}\n<div class="bloco objetivo">`);
  corpo = corpo.replace(/(\n<div class="bloco contexto">[\s\S]*?<\/div>)/, `$1${evitar}`);
  corpo = corpo.replace('<b class="rot">Exemplo prático</b>', '<b class="rot">Como usar · Exemplo prático</b>');

  html = html.replace(re, () => achado[1] + corpo + achado[3]);
  feitas++;
}

const css = `.oquee { background: #FBFAF6; border: 1px solid #DDD8D0; }
.oquee b.rot { display:block; font-size: 8.5pt; letter-spacing: 1.5px; text-transform: uppercase; color: var(--petroleo); margin-bottom: 1mm; }
.evitar { background: #FFF2E9; border: 1px solid #EFAD80; }
.evitar b.rot { display:block; font-size: 8.5pt; letter-spacing: 1.5px; text-transform: uppercase; color: #823D00; margin-bottom: 1mm; }
.evitar b.rot::before { content: "\\2715\\00a0"; }
`;
if (!html.includes('.oquee {')) {
  html = html.replace('section.tela { margin-top: 6mm;', `${css}section.tela { margin-top: 6mm;`);
}

fs.writeFileSync(arquivo, html);
console.log(`telas com os blocos: ${feitas}`);
if (faltando.length) {
  console.log('sem seção no manual:', faltando.join(', '));
  process.exitCode = 1;
}
