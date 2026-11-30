/**
 * Número de página no cabeçalho e no rodapé do contrato Word (card #124).
 *
 * O docx-preview não calcula campos do Word: o run com `PAGE` ou `NUMPAGES` some, e o que sobra no rodapé é "Página  de ".
 * Aqui o .docx é reescrito antes de desenhar: cada campo `PAGE` e `NUMPAGES` de cabeçalho e rodapé vira um texto com
 * uma marca, e depois que as folhas estão repartidas a marca é trocada pelo número da folha e pelo total. A prévia e a
 * impressão (que copia a prévia) mostram o mesmo número. O arquivo que a pessoa baixa não é tocado.
 */
const NS_W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';

/** Caracteres de uso privado: nunca aparecem num contrato de verdade, e o texto da marca não é lido por ninguém. */
export const MARCA_PAGINA = 'PAGINA';
export const MARCA_TOTAL = 'TOTAL';

function marcaDoCampo(instrucao: string | null | undefined): string | null {
  const achou = /^\s*(PAGE|NUMPAGES)\b/i.exec(instrucao ?? '');
  if (!achou) return null;
  return achou[1].toUpperCase() === 'PAGE' ? MARCA_PAGINA : MARCA_TOTAL;
}

const ehW = (el: Element, nome: string) => el.namespaceURI === NS_W && el.localName === nome;

/** Run novo só com a marca, com o mesmo estilo (`w:rPr`) do run do campo. */
function runDaMarca(doc: Document, marca: string, modelo: Element | null | undefined): Element {
  const run = doc.createElementNS(NS_W, 'w:r');
  const estilo = modelo ? Array.from(modelo.children).find((filho) => ehW(filho, 'rPr')) : undefined;
  if (estilo) run.appendChild(estilo.cloneNode(true));
  const texto = doc.createElementNS(NS_W, 'w:t');
  texto.setAttributeNS('http://www.w3.org/XML/1998/namespace', 'xml:space', 'preserve');
  texto.textContent = marca;
  run.appendChild(texto);
  return run;
}

interface CampoComplexo {
  instrucao: string;
  runs: Element[];
  resultado: boolean;
}

/** Troca os campos PAGE e NUMPAGES de um parágrafo; devolve se mexeu. */
function trocarNoParagrafo(doc: Document, paragrafo: Element): boolean {
  let mudou = false;

  // <w:fldSimple w:instr="PAGE">…</w:fldSimple>
  for (const filho of Array.from(paragrafo.children)) {
    if (!ehW(filho, 'fldSimple')) continue;
    const marca = marcaDoCampo(filho.getAttributeNS(NS_W, 'instr'));
    if (!marca) continue;
    const modelo = Array.from(filho.children).find((run) => ehW(run, 'r'));
    paragrafo.replaceChild(runDaMarca(doc, marca, modelo), filho);
    mudou = true;
  }

  // begin / instrText / separate / resultado / end, num run só (como o Word e as bibliotecas gravam) ou em vários.
  const pilha: CampoComplexo[] = [];
  const prontos: CampoComplexo[] = [];
  for (const run of Array.from(paragrafo.children)) {
    if (!ehW(run, 'r')) continue;
    for (const aberto of pilha) {
      if (!aberto.runs.includes(run)) aberto.runs.push(run);
    }
    for (const parte of Array.from(run.children)) {
      if (ehW(parte, 'fldChar')) {
        const tipo = parte.getAttributeNS(NS_W, 'fldCharType');
        if (tipo === 'begin') {
          pilha.push({ instrucao: '', runs: [run], resultado: false });
        } else if (tipo === 'separate' && pilha.length) {
          pilha[pilha.length - 1].resultado = true;
        } else if (tipo === 'end') {
          const fechado = pilha.pop();
          if (fechado && !pilha.length) prontos.push(fechado);
        }
      } else if (ehW(parte, 'instrText') && pilha.length === 1 && !pilha[0].resultado) {
        pilha[0].instrucao += parte.textContent ?? '';
      }
    }
  }
  for (const campo of prontos) {
    const marca = marcaDoCampo(campo.instrucao);
    if (!marca) continue;
    const [primeiro] = campo.runs;
    if (primeiro.parentNode !== paragrafo) continue; // run compartilhado com outro campo, já trocado
    paragrafo.insertBefore(runDaMarca(doc, marca, primeiro), primeiro);
    campo.runs.forEach((run) => run.remove());
    mudou = true;
  }
  return mudou;
}

/** XML de um cabeçalho ou rodapé com os campos de página trocados pela marca; `null` se não havia campo ou não deu para ler. */
export function trocarCamposDePagina(xml: string): string | null {
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  if (doc.getElementsByTagName('parsererror').length) return null;
  let mudou = false;
  for (const paragrafo of Array.from(doc.getElementsByTagNameNS(NS_W, 'p'))) {
    mudou = trocarNoParagrafo(doc, paragrafo) || mudou;
  }
  if (!mudou) return null;
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>${new XMLSerializer().serializeToString(doc.documentElement)}`;
}

/**
 * Reescreve os cabeçalhos e rodapés do .docx para os campos de página aparecerem. Se não há campo, ou se algo falhar,
 * devolve os bytes originais: a prévia nunca deixa de abrir por causa disto.
 */
export async function numerarCamposDoDocx(bytes: ArrayBuffer): Promise<ArrayBuffer> {
  try {
    const { default: JSZip } = await import('jszip');
    const zip = await JSZip.loadAsync(bytes);
    let mudou = false;
    for (const nome of Object.keys(zip.files)) {
      if (!/^word\/(header|footer)\d*\.xml$/i.test(nome)) continue;
      const xml = await zip.file(nome)!.async('string');
      if (!/PAGE/i.test(xml)) continue;
      const novo = trocarCamposDePagina(xml);
      if (novo) {
        zip.file(nome, novo);
        mudou = true;
      }
    }
    return mudou ? await zip.generateAsync({ type: 'arraybuffer' }) : bytes;
  } catch {
    return bytes;
  }
}

/** Troca as marcas pelo número da folha e pelo total de folhas (depois da paginação, antes da cópia da impressão). */
export function numerarPaginas(raiz: HTMLElement): void {
  const folhas = Array.from(raiz.querySelectorAll<HTMLElement>('.docx-wrapper > section'));
  folhas.forEach((folha, i) => {
    const percorre = document.createTreeWalker(folha, NodeFilter.SHOW_TEXT);
    const nos: Text[] = [];
    for (let no = percorre.nextNode(); no; no = percorre.nextNode()) {
      if (no.nodeValue?.includes('')) nos.push(no as Text);
    }
    for (const no of nos) {
      no.nodeValue = (no.nodeValue ?? '').split(MARCA_PAGINA).join(String(i + 1)).split(MARCA_TOTAL).join(String(folhas.length));
    }
  });
}
