import { describe, expect, it } from 'vitest';
import JSZip from 'jszip';
import { MARCA_PAGINA, MARCA_TOTAL, numerarCamposDoDocx, numerarPaginas, trocarCamposDePagina } from './campos-pagina-word';

const NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';
const rodape = (paragrafo: string) => `<?xml version="1.0" encoding="UTF-8"?><w:ftr ${NS}><w:p>${paragrafo}</w:p></w:ftr>`;
const texto = (t: string) => `<w:r><w:rPr><w:color w:val="A8948E"/></w:rPr><w:t xml:space="preserve">${t}</w:t></w:r>`;
const textosDoXml = (xml: string) =>
  Array.from(new DOMParser().parseFromString(xml, 'application/xml').getElementsByTagName('w:t')).map((t) => t.textContent);

describe('campos de página do Word (card #124)', () => {
  it('campo no mesmo run, como o modelo do dono grava: vira a marca, com o estilo do run', () => {
    const xml = rodape(
      `${texto('Página ')}<w:r><w:rPr><w:color w:val="A8948E"/></w:rPr><w:fldChar w:fldCharType="begin"/><w:instrText xml:space="preserve">PAGE</w:instrText><w:fldChar w:fldCharType="separate"/><w:fldChar w:fldCharType="end"/></w:r>` +
        `${texto(' de ')}<w:r><w:fldChar w:fldCharType="begin"/><w:instrText xml:space="preserve">NUMPAGES</w:instrText><w:fldChar w:fldCharType="separate"/><w:fldChar w:fldCharType="end"/></w:r>`,
    );

    const novo = trocarCamposDePagina(xml)!;

    expect(textosDoXml(novo)).toEqual(['Página ', MARCA_PAGINA, ' de ', MARCA_TOTAL]);
    expect(novo).not.toContain('fldChar');
    expect(novo).not.toContain('instrText');
    expect(novo).toContain('<w:rPr><w:color w:val="A8948E"/></w:rPr><w:t xml:space="preserve">' + MARCA_PAGINA);
  });

  it('campo em vários runs, com o valor gravado em cache: o valor velho sai', () => {
    const campo = (instr: string, cache: string) =>
      '<w:r><w:fldChar w:fldCharType="begin"/></w:r>' +
      `<w:r><w:instrText xml:space="preserve"> ${instr} \* MERGEFORMAT </w:instrText></w:r>` +
      '<w:r><w:fldChar w:fldCharType="separate"/></w:r>' +
      `<w:r><w:t>${cache}</w:t></w:r>` +
      '<w:r><w:fldChar w:fldCharType="end"/></w:r>';
    const xml = rodape(`${texto('Página ')}${campo('PAGE', '1')}${texto(' de ')}${campo('NUMPAGES', '9')}`);

    const novo = trocarCamposDePagina(xml)!;

    expect(textosDoXml(novo)).toEqual(['Página ', MARCA_PAGINA, ' de ', MARCA_TOTAL]);
  });

  it('fldSimple também vira marca', () => {
    const xml = rodape(`${texto('Página ')}<w:fldSimple w:instr=" PAGE "><w:r><w:t>1</w:t></w:r></w:fldSimple>${texto(' de ')}<w:fldSimple w:instr="NUMPAGES"><w:r><w:t>1</w:t></w:r></w:fldSimple>`);

    expect(textosDoXml(trocarCamposDePagina(xml)!)).toEqual(['Página ', MARCA_PAGINA, ' de ', MARCA_TOTAL]);
  });

  it('outro campo (DATE) e rodapé sem campo ficam como estão; XML quebrado não derruba', () => {
    const data = rodape('<w:r><w:fldChar w:fldCharType="begin"/><w:instrText>DATE</w:instrText><w:fldChar w:fldCharType="separate"/><w:t>29/11</w:t><w:fldChar w:fldCharType="end"/></w:r>');
    expect(trocarCamposDePagina(data)).toBeNull();
    expect(trocarCamposDePagina(rodape(texto('só texto')))).toBeNull();
    expect(trocarCamposDePagina('<w:ftr><w:p>')).toBeNull();
  });

  it('numerarPaginas: cada folha recebe o próprio número e o total', () => {
    const raiz = document.createElement('div');
    raiz.innerHTML = `<div class="docx-wrapper">${[1, 2, 3]
      .map(() => `<section class="docx"><article><p>texto</p></article><footer><p>Página ${MARCA_PAGINA} de ${MARCA_TOTAL}</p></footer></section>`)
      .join('')}</div>`;

    numerarPaginas(raiz);

    expect(Array.from(raiz.querySelectorAll('footer')).map((f) => f.textContent)).toEqual(['Página 1 de 3', 'Página 2 de 3', 'Página 3 de 3']);
    expect(raiz.textContent).not.toContain('\uE000');
  });

  it('numerarCamposDoDocx: reescreve só o rodapé do .docx, e sem campo devolve os mesmos bytes', async () => {
    const montar = async (rod: string) => {
      const zip = new JSZip();
      zip.file('word/document.xml', `<w:document ${NS}><w:body><w:p><w:r><w:t>PAGE no corpo fica</w:t></w:r></w:p></w:body></w:document>`);
      zip.file('word/footer1.xml', rod);
      return zip.generateAsync({ type: 'arraybuffer' });
    };
    const comCampo = await montar(rodape(`${texto('Página ')}<w:fldSimple w:instr="PAGE"><w:r><w:t>1</w:t></w:r></w:fldSimple>`));
    const semCampo = await montar(rodape(texto('Página 1')));

    const novo = await JSZip.loadAsync(await numerarCamposDoDocx(comCampo));
    expect(await novo.file('word/footer1.xml')!.async('string')).toContain(MARCA_PAGINA);
    expect(await novo.file('word/document.xml')!.async('string')).toContain('PAGE no corpo fica');
    expect(await numerarCamposDoDocx(semCampo)).toBe(semCampo);
    const lixo = new Uint8Array([1, 2, 3]).buffer;
    expect(await numerarCamposDoDocx(lixo)).toBe(lixo);
  });
});
