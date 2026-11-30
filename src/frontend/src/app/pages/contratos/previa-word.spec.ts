import { TestBed } from '@angular/core/testing';
import JSZip from 'jszip';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PreviaWordComponent, sanearPrevia } from './previa-word';

/** Desenha o HTML na raiz como a prévia faz (o parser decodifica entidades), sanea e devolve a raiz. */
function sanear(html: string): HTMLElement {
  const raiz = document.createElement('div');
  raiz.innerHTML = html;
  sanearPrevia(raiz);
  return raiz;
}

const hrefs = (raiz: HTMLElement) => Array.from(raiz.querySelectorAll('a')).map((a) => a.getAttribute('href'));

describe('prévia do Word: links e imagens do .docx não executam código (SPEC-079)', () => {
  it.each([
    ['javascript:', '<a href="javascript:alert(1)">x</a>'],
    ['JaVaScRiPt:', '<a href="JaVaScRiPt:alert(1)">x</a>'],
    ['espaços antes do esquema', '<a href="   javascript:alert(1)">x</a>'],
    ['tab e quebra de linha antes do esquema', '<a href="&#9;&#10;javascript:alert(1)">x</a>'],
    ['tab dentro do esquema', '<a href="java&#9;script:alert(1)">x</a>'],
    ['entidade numérica no esquema', '<a href="&#106;avascript:alert(1)">x</a>'],
    ['entidade hexadecimal no esquema', '<a href="&#x6A;avascript:alert(1)">x</a>'],
    ['entidade nomeada de dois-pontos', '<a href="javascript&colon;alert(1)">x</a>'],
    ['caractere de controle antes do esquema', '<a href="&#1;javascript:alert(1)">x</a>'],
    ['data:', '<a href="data:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg==">x</a>'],
    ['DaTa: com espaço antes', '<a href="  DaTa:text/html,<script>alert(1)</script>">x</a>'],
    ['vbscript:', '<a href="vbscript:msgbox(1)">x</a>'],
    ['blob:', '<a href="blob:https://app/abc">x</a>'],
    ['âncora', '<a href="#clausula-1">x</a>'],
    ['caminho relativo', '<a href="/hoje">x</a>'],
    ['href vazio', '<a href="">x</a>'],
  ])('link com %s perde o href e o texto fica', (_nome, html) => {
    const raiz = sanear(html);
    const a = raiz.querySelector('a')!;
    expect(a.hasAttribute('href')).toBe(false);
    expect(a.textContent).toBe('x');
    expect(raiz.innerHTML).not.toMatch(/javascript|script:|data:text/i);
  });

  it('http:, https: e mailto: ficam, em qualquer caixa, e abrem em outra aba sem acesso à janela do app', () => {
    const raiz = sanear(
      '<a href="https://aralu.com.br/x?a=1&amp;b=2">a</a><a href="HTTP://exemplo.com">b</a><a href="  mailto:oi@exemplo.com ">c</a>',
    );
    expect(hrefs(raiz)).toEqual(['https://aralu.com.br/x?a=1&b=2', 'HTTP://exemplo.com', 'mailto:oi@exemplo.com']);
    raiz.querySelectorAll('a').forEach((a) => {
      expect(a.getAttribute('target')).toBe('_blank');
      expect(a.getAttribute('rel')).toBe('noopener noreferrer');
    });
  });

  it('href fora de <a> (área, SVG, xlink) não sobra com esquema perigoso', () => {
    const raiz = sanear(
      '<map><area href="javascript:alert(1)"></map><svg><a href="javascript:alert(2)"><text>x</text></a><a xlink:href="javascript:alert(3)"><text>y</text></a></svg>',
    );
    expect(raiz.querySelector('[href]')).toBeNull();
    expect(raiz.innerHTML).not.toMatch(/javascript/i);
  });

  it('imagem: só data:image/ e blob: ficam; javascript:, data:text/html e http(s) perdem o src', () => {
    const raiz = sanear(
      '<img id="a" src="data:image/png;base64,AAAA">' +
        '<img id="b" src="blob:https://app/xyz">' +
        '<img id="c" src="javascript:alert(1)">' +
        '<img id="d" src="  JaVaScRiPt:alert(1)">' +
        '<img id="e" src="data:text/html;base64,PHNjcmlwdD4=">' +
        '<img id="f" src="https://externo.exemplo/rastro.png">' +
        '<img id="g" src="&#106;avascript:alert(1)">',
    );
    const src = (id: string) => raiz.querySelector(`#${id}`)!.getAttribute('src');
    expect(src('a')).toBe('data:image/png;base64,AAAA');
    expect(src('b')).toBe('blob:https://app/xyz');
    for (const id of ['c', 'd', 'e', 'f', 'g']) expect(src(id), id).toBeNull();
  });

  it('atributos on*, <script>, <iframe> e <style> com @import ou url() externo não passam', () => {
    const raiz = sanear(
      '<p onclick="alert(1)" onmouseover="alert(2)" style="color:red">oi</p><img src="data:image/png;base64,AAAA" onerror="alert(3)">' +
        '<script>alert(4)</script><iframe src="https://externo.exemplo"></iframe>' +
        '<style>@import "https://externo.exemplo/a.css"; p { background: url(https://externo.exemplo/b.png) }</style>',
    );
    expect(raiz.querySelector('script, iframe')).toBeNull();
    raiz.querySelectorAll('*').forEach((el) => {
      expect(Array.from(el.attributes).filter((a) => a.name.startsWith('on'))).toEqual([]);
    });
    expect(raiz.querySelector('p')!.getAttribute('style')).toBe('color:red');
    expect(raiz.querySelector('style')!.textContent).not.toMatch(/externo\.exemplo|@import/);
  });

  it('o layout do Word continua: estilo, folha e texto', () => {
    const raiz = sanear('<div class="docx-wrapper"><section class="docx" style="width: 595.3pt"><p>Cláusula <b>1</b></p></section></div>');
    const folha = raiz.querySelector('.docx-wrapper > section.docx') as HTMLElement;
    expect(folha.style.width).toBe('595.3pt');
    expect(folha.textContent).toBe('Cláusula 1');
  });
});

/** Monta um .docx mínimo, com hyperlinks externos hostis e um parágrafo com HTML digitado como texto. */
async function docxHostil(): Promise<ArrayBuffer> {
  const zip = new JSZip();
  zip.file(
    '[Content_Types].xml',
    '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
      '<Default Extension="xml" ContentType="application/xml"/>' +
      '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>',
  );
  zip.file(
    '_rels/.rels',
    '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>',
  );
  const tipo = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink';
  const alvos = ['javascript:alert(1)', 'JaVaScRiPt:alert(2)', '  javascript:alert(3)', 'data:text/html;base64,PHNjcmlwdD5hbGVydCg0KTwvc2NyaXB0Pg==', 'https://aralu.com.br/ok'];
  zip.file(
    'word/_rels/document.xml.rels',
    '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      alvos.map((alvo, i) => `<Relationship Id="rIdL${i}" Type="${tipo}" Target="${alvo.replace(/&/g, '&amp;')}" TargetMode="External"/>`).join('') +
      '</Relationships>',
  );
  const link = (i: number) => `<w:hyperlink r:id="rIdL${i}"><w:r><w:t>link${i}</w:t></w:r></w:hyperlink>`;
  zip.file(
    'word/document.xml',
    '<?xml version="1.0" encoding="UTF-8"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" ' +
      'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><w:body>' +
      `<w:p>${alvos.map((_, i) => link(i)).join('')}</w:p>` +
      '<w:p><w:r><w:t>&lt;img src=x onerror=alert(5)&gt;&lt;script&gt;alert(6)&lt;/script&gt;</w:t></w:r></w:p>' +
      '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="720" w:footer="720" w:gutter="0"/></w:sectPr>' +
      '</w:body></w:document>',
  );
  return zip.generateAsync({ type: 'arraybuffer' });
}

describe('PreviaWordComponent com um .docx hostil', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('desenha os links, mas só o de https: mantém o href; nada executável sobra na área', async () => {
    const f = TestBed.createComponent(PreviaWordComponent);
    f.componentRef.setInput('documento', await docxHostil());
    const pronto = new Promise<void>((ok, falha) => {
      f.componentInstance.pronto.subscribe(() => ok());
      f.componentInstance.falhou.subscribe(() => falha(new Error('a prévia falhou ao desenhar')));
    });
    f.detectChanges();
    await pronto;

    const raiz = f.nativeElement as HTMLElement;
    const textos = Array.from(raiz.querySelectorAll('a')).map((a) => a.textContent);
    expect(textos).toEqual(['link0', 'link1', 'link2', 'link3', 'link4']);
    expect(hrefs(raiz)).toEqual([null, null, null, null, 'https://aralu.com.br/ok']);
    expect(raiz.querySelector('script, iframe, img[src="x"]')).toBeNull();
    expect(raiz.innerHTML).not.toMatch(/javascript:|data:text\/html/i);
    raiz.querySelectorAll('*').forEach((el) => {
      expect(Array.from(el.attributes).filter((a) => a.name.startsWith('on'))).toEqual([]);
    });
    // O HTML digitado como texto continua sendo só texto.
    expect(raiz.textContent).toContain('<img src=x onerror=alert(5)><script>alert(6)</script>');
  });
});

const PNG_1X1 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

/** .docx mínimo com uma imagem legítima (word/media/p.png, relação rIdImg), como o logo de um contrato. */
async function docxComLogo(midia: Uint8Array = Uint8Array.from(atob(PNG_1X1), (c) => c.charCodeAt(0)), nome = 'p.png'): Promise<ArrayBuffer> {
  const zip = new JSZip();
  const rel = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  zip.file(
    '[Content_Types].xml',
    '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
      '<Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/>' +
      '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>',
  );
  zip.file(
    '_rels/.rels',
    `<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${rel}/officeDocument" Target="word/document.xml"/></Relationships>`,
  );
  zip.file(
    'word/_rels/document.xml.rels',
    `<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rIdImg" Type="${rel}/image" Target="media/${nome}"/></Relationships>`,
  );
  zip.file(`word/media/${nome}`, midia);
  const imagem =
    '<w:p><w:r><w:drawing><wp:inline xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"><wp:extent cx="914400" cy="914400"/><wp:docPr id="1" name="Logo"/>' +
    '<a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture">' +
    `<pic:nvPicPr><pic:cNvPr id="0" name="${nome}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="rIdImg"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>` +
    '<pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="914400" cy="914400"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>';
  zip.file(
    'word/document.xml',
    `<?xml version="1.0" encoding="UTF-8"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="${rel}"><w:body>` +
      `<w:p><w:r><w:t>Contrato com logo</w:t></w:r></w:p>${imagem}` +
      '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="709" w:footer="709" w:gutter="0"/></w:sectPr></w:body></w:document>',
  );
  return zip.generateAsync({ type: 'arraybuffer' });
}

describe('PreviaWordComponent com imagem legítima no .docx', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    TestBed.resetTestingModule();
  });

  async function desenhar(documento: ArrayBuffer) {
    const f = TestBed.createComponent(PreviaWordComponent);
    f.componentRef.setInput('documento', documento);
    const pronto = new Promise<void>((ok, falha) => {
      f.componentInstance.pronto.subscribe(() => ok());
      f.componentInstance.falhou.subscribe(() => falha(new Error('a prévia falhou ao desenhar')));
    });
    f.detectChanges();
    await pronto;
    return f;
  }

  it('a imagem do Word continua com src data:image/png depois da limpeza', async () => {
    // O ambiente de teste não carrega imagem (complete fica falso e a prévia esperaria o onload); no navegador carrega.
    vi.spyOn(HTMLImageElement.prototype, 'complete', 'get').mockReturnValue(true);
    const f = await desenhar(await docxComLogo());
    const imgs = Array.from((f.nativeElement as HTMLElement).querySelectorAll('img'));
    expect(imgs.length).toBe(1);
    expect(imgs[0].getAttribute('src')).toBe(`data:image/png;base64,${PNG_1X1}`);
    // A janela de impressão e o PDF recebem a mesma imagem.
    expect(f.componentInstance.folhasParaImpressao()!.html).toMatch(new RegExp(`<img[^>]*src="data:image/png;base64,${PNG_1X1}"`));
  });
});

describe('prévia do Word: imagem do docx-preview chega como application/octet-stream', () => {
  const base64 = (bytes: number[]) => btoa(String.fromCharCode(...bytes));
  const src = (html: string) => sanear(html).querySelector('img')!.getAttribute('src');

  it.each([
    ['image/png', [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]],
    ['image/jpeg', [0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46, 0, 1]],
    ['image/gif', [0x47, 0x49, 0x46, 0x38, 0x39, 0x61, 1, 0, 1, 0, 0, 0]],
    ['image/bmp', [0x42, 0x4d, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]],
    ['image/webp', [0x52, 0x49, 0x46, 0x46, 1, 2, 3, 4, 0x57, 0x45, 0x42, 0x50]],
  ])('reconhece %s pelos bytes e mantém o src', (tipo, bytes) => {
    const dados = base64(bytes);
    expect(src(`<img src="data:application/octet-stream;base64,${dados}">`)).toBe(`data:${tipo};base64,${dados}`);
    expect(src(`<img src="data:;base64,${dados}">`)).toBe(`data:${tipo};base64,${dados}`);
  });

  it.each([
    ['HTML', btoa('<html><script>alert(1)</script></html>')],
    ['SVG', btoa('<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"></svg>')],
    ['texto', btoa('qualquer coisa')],
    ['vazio', ''],
    ['base64 inválido', '!!!'],
  ])('octet-stream com %s não é imagem: perde o src', (_nome, dados) => {
    expect(src(`<img src="data:application/octet-stream;base64,${dados}">`)).toBeNull();
  });

  it('não reidentifica outros tipos: data:text/html com bytes de PNG continua sem src', () => {
    const png = base64([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
    expect(src(`<img src="data:text/html;base64,${png}">`)).toBeNull();
    expect(src(`<img src="javascript:alert(1)">`)).toBeNull();
  });
});

/** .docx de duas páginas (quebra explícita) com "Página {PAGE} de {NUMPAGES}" no rodapé, o campo no mesmo run, sem valor gravado. */
async function docxComNumeroDePagina(): Promise<ArrayBuffer> {
  const zip = new JSZip();
  const ns = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';
  const rel = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  zip.file(
    '[Content_Types].xml',
    '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>' +
      '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>' +
      '<Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/></Types>',
  );
  zip.file('_rels/.rels', `<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${rel}/officeDocument" Target="word/document.xml"/></Relationships>`);
  zip.file('word/_rels/document.xml.rels', `<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rIdF" Type="${rel}/footer" Target="footer1.xml"/></Relationships>`);
  const campo = (instr: string) =>
    `<w:r><w:fldChar w:fldCharType="begin"/><w:instrText xml:space="preserve">${instr}</w:instrText><w:fldChar w:fldCharType="separate"/><w:fldChar w:fldCharType="end"/></w:r>`;
  zip.file(
    'word/footer1.xml',
    `<?xml version="1.0" encoding="UTF-8"?><w:ftr ${ns}><w:p><w:r><w:t xml:space="preserve">Página </w:t></w:r>${campo('PAGE')}<w:r><w:t xml:space="preserve"> de </w:t></w:r>${campo('NUMPAGES')}</w:p></w:ftr>`,
  );
  zip.file(
    'word/document.xml',
    `<?xml version="1.0" encoding="UTF-8"?><w:document ${ns}><w:body>` +
      '<w:p><w:r><w:t>Primeira página.</w:t></w:r></w:p><w:p><w:r><w:br w:type="page"/></w:r></w:p><w:p><w:r><w:t>Segunda página.</w:t></w:r></w:p>' +
      '<w:sectPr><w:footerReference w:type="default" r:id="rIdF"/><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="709" w:footer="709" w:gutter="0"/></w:sectPr></w:body></w:document>',
  );
  return zip.generateAsync({ type: 'arraybuffer' });
}

describe('PreviaWordComponent: número de página no rodapé (card #124)', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('"Página {PAGE} de {NUMPAGES}" mostra o número de cada folha e o total, na prévia e na cópia da impressão', async () => {
    const f = TestBed.createComponent(PreviaWordComponent);
    f.componentRef.setInput('documento', await docxComNumeroDePagina());
    const pronto = new Promise<void>((ok, falha) => {
      f.componentInstance.pronto.subscribe(() => ok());
      f.componentInstance.falhou.subscribe(() => falha(new Error('a prévia falhou ao desenhar')));
    });
    f.detectChanges();
    await pronto;

    const rodapes = Array.from((f.nativeElement as HTMLElement).querySelectorAll('footer')).map((r) => r.textContent?.trim());
    expect(rodapes).toEqual(['Página 1 de 2', 'Página 2 de 2']);

    const impressao = f.componentInstance.folhasParaImpressao()!;
    const copia = document.createElement('div');
    copia.innerHTML = impressao.html;
    expect(Array.from(copia.querySelectorAll('footer')).map((r) => r.textContent?.trim())).toEqual(['Página 1 de 2', 'Página 2 de 2']);
    expect(impressao.html).not.toMatch(/\uE000/);
  });
});
