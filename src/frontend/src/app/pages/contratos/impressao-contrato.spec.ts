import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { imprimirContrato, imprimirContratoWord, limparCss, limparHtml } from './folha-contrato';
import { folhasWordParaImpressao } from './previa-word';

/** Janela de impressão de mentira: guarda o HTML escrito e os ouvintes, sem abrir nada. */
function janelaFalsa(imagensPendentes: HTMLImageElement[] = []) {
  const ouvintes: Record<string, () => void> = {};
  const escritos: string[] = [];
  const janela = {
    closed: false,
    document: {
      open: vi.fn(),
      write: (html: string) => escritos.push(html),
      close: vi.fn(),
      images: imagensPendentes,
    },
    addEventListener: (nome: string, funcao: () => void) => {
      ouvintes[nome] = funcao;
    },
    close: vi.fn(() => {
      janela.closed = true;
    }),
    focus: vi.fn(),
    print: vi.fn(),
  };
  return { janela, ouvintes, html: () => escritos.join('') };
}

const esperar = () => new Promise<void>((ok) => setTimeout(ok));

describe('limparHtml para a impressão do Word (SPEC-079 §5.5, critério 17)', () => {
  it('mantém <style> e o atributo style, que são o layout do .docx', () => {
    const r = limparHtml('<style>.docx { color: red; }</style><p style="margin: 0">oi</p>', true);
    expect(r).toContain('<style>.docx { color: red; }</style>');
    expect(r).toContain('style="margin: 0"');
  });

  it('sem a opção, o comportamento de antes não muda: style sai', () => {
    const r = limparHtml('<style>.a{}</style><p style="margin: 0">oi</p>');
    expect(r).not.toContain('style');
    expect(r).toContain('oi');
  });

  it('hyperlink javascript:, onclick e <script> não passam, mas o texto e o estilo ficam', () => {
    const r = limparHtml(
      '<p style="margin:0"><a href="javascript:alert(1)" onclick="alert(2)">clique</a></p><script>alert(3)</script><iframe src="https://x"></iframe>',
      true,
    );
    expect(r).not.toMatch(/javascript|onclick|<script|<iframe/i);
    expect(r).toContain('clique');
    expect(r).toContain('style="margin:0"');
  });

  it('tira foreignObject e base, e mantém imagem data:image', () => {
    const r = limparHtml('<base href="https://x"><svg><foreignObject><p>x</p></foreignObject></svg><img src="data:image/png;base64,AAAA">', true);
    expect(r).not.toMatch(/foreignObject|<base/i);
    expect(r).toContain('data:image/png');
  });

  it('CSS: tira @import e url() de fora, mantém data:, blob: e âncora', () => {
    const css = '@import url(https://x/a.css); .a { background: url(https://x/b.png); } .b { background: url("data:image/png;base64,AA"); } .c { fill: url(#g); } .d { src: url(blob:http://l/1); }';
    const r = limparCss(css);
    expect(r).not.toContain('@import');
    expect(r).not.toContain('https://x');
    expect(r).toContain('url("data:image/png;base64,AA")');
    expect(r).toContain('url(#g)');
    expect(r).toContain('url(blob:http://l/1)');
  });

  it('CSS no atributo style também é limpo', () => {
    const r = limparHtml('<div style="background:url(https://x/b.png); color: red">t</div>', true);
    expect(r).not.toContain('https://x');
    expect(r).toContain('color: red');
  });
});

describe('janela de impressão (SPEC-079 §5.2, critérios 4, 13 e 19)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('contrato do editor: sem <script>, com o título do nome do PDF e o texto limpo', async () => {
    const { janela, html } = janelaFalsa();
    vi.spyOn(window, 'open').mockReturnValue(janela as unknown as Window);

    const aberta = imprimirContrato('Contrato', '<p>Cláusula <img src=x onerror=alert(1)></p>', null, null, { nomeArquivo: 'Contrato - Ana & Bia' });

    expect(aberta).toBe(true);
    expect(html()).not.toMatch(/<script/i);
    expect(html()).toContain('<title>Contrato - Ana &amp; Bia</title>');
    expect(html()).toContain('<h1>Contrato</h1>');
    expect(html()).not.toContain('onerror');
    await esperar();
    expect(janela.print).toHaveBeenCalledTimes(1);
  });

  it('a impressão é chamada pelo app só depois das imagens carregarem', async () => {
    const imagem = document.createElement('img');
    Object.defineProperty(imagem, 'complete', { value: false });
    const { janela } = janelaFalsa([imagem]);
    vi.spyOn(window, 'open').mockReturnValue(janela as unknown as Window);

    imprimirContrato('Contrato', '<p>x</p>', null, null);
    await esperar();
    expect(janela.print).not.toHaveBeenCalled();

    imagem.onload?.(new Event('load'));
    await esperar();
    expect(janela.print).toHaveBeenCalledTimes(1);
  });

  it('ao terminar a impressão (ou cancelar), a janela fecha e o chamador é avisado', async () => {
    const { janela, ouvintes } = janelaFalsa();
    vi.spyOn(window, 'open').mockReturnValue(janela as unknown as Window);
    const aoFechar = vi.fn();

    imprimirContrato('Contrato', '<p>x</p>', null, null, { aoFechar });
    await esperar();
    ouvintes['afterprint']();

    expect(janela.close).toHaveBeenCalledTimes(1);
    expect(aoFechar).toHaveBeenCalledTimes(1);
  });

  it('janela fechada antes das imagens não chama print()', async () => {
    const imagem = document.createElement('img');
    Object.defineProperty(imagem, 'complete', { value: false });
    const { janela } = janelaFalsa([imagem]);
    vi.spyOn(window, 'open').mockReturnValue(janela as unknown as Window);

    imprimirContrato('Contrato', '<p>x</p>', null, null);
    janela.closed = true;
    imagem.onload?.(new Event('load'));
    await esperar();

    expect(janela.print).not.toHaveBeenCalled();
  });

  it('pop-up bloqueado: devolve false e não quebra', () => {
    vi.spyOn(window, 'open').mockReturnValue(null);

    expect(imprimirContrato('Contrato', '<p>x</p>', null, null)).toBe(false);
    expect(imprimirContratoWord('Contrato - Ana', { html: '<section class="docx"></section>', pagina: '595.3pt 841.9pt' })).toBe(false);
  });

  it('contrato Word: margem zero, papel da caixa de impressão, uma folha por página e sem <script>', async () => {
    const { janela, html } = janelaFalsa();
    vi.spyOn(window, 'open').mockReturnValue(janela as unknown as Window);

    const aberta = imprimirContratoWord('Contrato - Ana', { html: '<div class="docx-wrapper"><section class="docx">a</section></div>', pagina: '595.3pt 841.9pt' });

    expect(aberta).toBe(true);
    // O papel é o da caixa de impressão (card #124): size fixo em A4 encolhia a folha no papel Carta e deixava faixas brancas.
    expect(html()).toContain('@page { size: auto; margin: 0; }');
    expect(html()).not.toMatch(/@page\s*\{[^}]*\d+pt/);
    expect(html()).toContain('.folha-impressao');
    expect(html()).toContain('width: 100vw; height: 100vh');
    // a folha só é reduzida: o fator nunca passa de 1 (papel maior que a folha, como o Ofício, não a amplia)
    expect(html()).toContain('--k: min(1, tan(atan2(100vw, var(--w))), tan(atan2(100vh, var(--h))));');
    expect(html()).toContain('break-after: page');
    expect(html()).toContain('print-color-adjust: exact');
    expect(html()).toContain('<title>Contrato - Ana</title>');
    expect(html()).not.toMatch(/<script/i);
    await esperar();
    expect(janela.print).toHaveBeenCalledTimes(1);
  });
});

describe('folhasWordParaImpressao (SPEC-079 §5.2)', () => {
  function raizComFolhas(): HTMLElement {
    const raiz = document.createElement('div');
    raiz.innerHTML = `<style>.docx-wrapper { background: gray; } .x { background: url(https://x/y.png); }</style>
      <div class="docx-wrapper">
        <section class="docx" style="width: 595.3pt; min-height: 841.9pt"><article><p onclick="alert(1)">Primeira <a href="javascript:alert(2)">folha</a></p></article></section>
        <section class="docx" style="width: 595.3pt; min-height: 841.9pt"><article><p>Segunda folha</p></article></section>
      </div>`;
    document.body.appendChild(raiz);
    return raiz;
  }

  afterEach(() => {
    document.body.querySelectorAll('div').forEach((el) => el.parentElement === document.body && el.remove());
  });

  it('sem folha desenhada, devolve null', () => {
    expect(folhasWordParaImpressao(document.createElement('div'))).toBeNull();
  });

  it('copia estilos e folhas, limpa o HTML e devolve o tamanho da página da primeira folha', () => {
    const raiz = raizComFolhas();

    const r = folhasWordParaImpressao(raiz)!;

    expect(r.pagina).toBe('595.3pt 841.9pt');
    expect(r.html).toContain('<style>');
    expect(r.html).toContain('Primeira');
    expect(r.html).toContain('Segunda folha');
    expect(r.html.match(/<section/g)).toHaveLength(2);
    expect(r.html).not.toMatch(/onclick|javascript:|https:\/\/x/);
    // a tela continua intacta: a cópia é que foi limpa
    expect(raiz.innerHTML).toContain('onclick');
  });

  it('folha que cabe na página ganha altura 1 px menor, para não gerar página em branco', () => {
    const raiz = raizComFolhas();
    const [primeira] = Array.from(raiz.querySelectorAll<HTMLElement>('section'));
    vi.spyOn(primeira, 'getBoundingClientRect').mockReturnValue({ height: 1122 } as DOMRect);

    const { html } = folhasWordParaImpressao(raiz)!;

    // 841.9pt = 1122.5px: a altura fixa é 1121.5px e o min-height sai
    expect(html).toMatch(/height:\s*1121\.\d+px/);
  });

  it('cada folha vai numa moldura do tamanho da página, com o fundo do cabeçalho dentro dela (card #124)', () => {
    const raiz = document.createElement('div');
    raiz.innerHTML = `<div class="docx-wrapper"><section class="docx" style="width: 595.3pt; min-height: 841.9pt">` +
      `<div style="position: absolute; z-index: -1; width: 100%; height: 100%"><img src="data:image/png;base64,AAAA"></div><article><p>Primeira</p></article></section>` +
      `<section class="docx" style="width: 595.3pt; min-height: 841.9pt"><article><p>Segunda</p></article></section></div>`;

    const { html } = folhasWordParaImpressao(raiz)!;
    const copia = document.createElement('div');
    copia.innerHTML = html;

    const molduras = Array.from(copia.querySelectorAll<HTMLElement>('.docx-wrapper > .folha-impressao'));
    expect(molduras).toHaveLength(2);
    // 595.3pt = 793.7px; a altura é a da página (841.9pt = 1122.5px), não a de 1 px a menos da folha
    expect(molduras[0].style.getPropertyValue('--w')).toMatch(/^793\.7\d*px$/);
    expect(molduras[0].style.getPropertyValue('--h')).toMatch(/^1122\.5\d*px$/);
    // o fundo sai da folha e fica na moldura, antes da folha
    expect(Array.from(molduras[0].children).map((c) => c.tagName)).toEqual(['DIV', 'SECTION']);
    expect(molduras[0].querySelector(':scope > div img')).not.toBeNull();
    expect(molduras[0].querySelector('section img')).toBeNull();
    expect(molduras[1].children).toHaveLength(1);
  });

  it('tamanho de página estranho cai para A4 (nada de texto livre na regra @page)', () => {
    const raiz = document.createElement('div');
    raiz.innerHTML = '<div class="docx-wrapper"><section class="docx" style="width: 1px; min-height: 2px"><article>x</article></section></div>';
    const folha = raiz.querySelector<HTMLElement>('section')!;
    folha.style.width = 'calc(1px + 2px)';

    expect(folhasWordParaImpressao(raiz)!.pagina).toBe('595.3pt 841.9pt');
  });
});
