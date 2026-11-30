import { test, expect, type Page } from '@playwright/test';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Api, SENHA_PADRAO } from '../../support/api';
import { email } from '../../support/dados';
import { FUNDO_BEGE, docxComFundoEPaginas } from '../../support/docx';
import { contratante, criarOportunidade } from '../../support/cenario';
import { entrarPelaTela } from '../../support/tela';

// Card #124: no "Salvar em PDF" do contrato de modelo Word, o fundo de página (imagem atrás do texto, no cabeçalho) cobre a
// folha inteira, qualquer que seja o papel da caixa de impressão, e o rodapé mostra "Página {PAGE} de {NUMPAGES}".
const daqui = (dias: number) => new Date(Date.now() + dias * 86_400_000).toISOString().slice(0, 10);
const A4 = { nome: 'A4', formato: 'A4', largura: 794, altura: 1123, pontos: 595 } as const;
const CARTA = { nome: 'Carta', formato: 'Letter', largura: 816, altura: 1056, pontos: 612 } as const;
// Ofício (216 x 330 mm): a folha A4 do Word cabe com folga, então a escala é 1 (sem ampliar) e a folha fica no centro.
const OFICIO = { nome: 'Ofício', formato: 'Legal', largura: 816, altura: 1344, pontos: 612 } as const;
/** A folha do modelo de teste: A4, 595,3 x 841,9 pt, em px. */
const FOLHA_A4 = { largura: 793.73, altura: 1122.53 } as const;

async function contratoComModeloWord(dono: Api, docx: Buffer) {
  const dados = new FormData();
  dados.append('arquivo', new Blob([new Uint8Array(docx)], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }), 'modelo.docx');
  const base = process.env.E2E_API_URL ?? 'http://localhost:18081';
  const r = await fetch(`${base}/api/v1/contratos/word`, { method: 'POST', headers: { authorization: `Bearer ${dono.token}` }, body: dados });
  expect(r.status, 'upload do Word').toBe(200);
  const { arquivoId } = (await r.json()) as { arquivoId: string };
  const modelo = await dono.ok<{ id: string }>('POST', '/api/v1/contratos', { nome: `Modelo fundo ${Date.now()}`, texto: '', formato: 'Word', wordArquivoId: arquivoId });

  const lead = await criarOportunidade(dono, 'Casamento');
  const orcamento = await dono.ok<{ id: string }>('POST', '/api/v1/orcamentos-funil', { oportunidadeId: lead.id, conteudo: '<p>Proposta</p>', valor: 8000 });
  await dono.ok('PUT', `/api/v1/orcamentos-funil/${orcamento.id}/parcelas`, { quantidadeParcelas: 5, primeiraParcela: daqui(30), comEntrada: false });
  const enviado = await dono.ok<{ tokenLink: string }>('POST', `/api/v1/orcamentos-funil/${orcamento.id}/enviar`, {});
  const visitante = new Api();
  await visitante.ok('GET', `/api/v1/publico/propostas/${enviado.tokenLink}`);
  await visitante.ok('POST', `/api/v1/publico/propostas/${enviado.tokenLink}/resposta`, { tipo: 'Aceitar', mensagem: 'Fechado!', contratante: contratante(`Contratante ${lead.nome}`, lead.email) });
  await dono.ok('POST', '/api/v1/contratos-funil', { oportunidadeId: lead.id, modeloId: modelo.id });
  return lead;
}

function temFerramenta(nome: string): boolean {
  return spawnSync(nome, ['-v'], { stdio: 'ignore' }).error === undefined;
}

/** Lê a cor (R,G,B) de pixels de um PNG, decodificando no próprio navegador. */
async function coresDoPng(page: Page, png: Buffer, pontos: Array<[number, number]>): Promise<number[][]> {
  return page.evaluate(
    async ([base64, lista]) => {
      const imagem = new Image();
      imagem.src = `data:image/png;base64,${base64}`;
      await imagem.decode();
      const tela = document.createElement('canvas');
      tela.width = imagem.width;
      tela.height = imagem.height;
      const contexto = tela.getContext('2d')!;
      contexto.drawImage(imagem, 0, 0);
      return (lista as Array<[number, number]>).map(([x, y]) => Array.from(contexto.getImageData(x, y, 1, 1).data.slice(0, 3)));
    },
    [png.toString('base64'), pontos] as const,
  );
}

/** Quatro cantos e quatro meios de borda: onde as faixas brancas apareciam. */
const bordas = (largura: number, altura: number): Array<[number, number]> => [
  [0, 0], [largura - 1, 0], [0, altura - 1], [largura - 1, altura - 1],
  [Math.floor(largura / 2), 0], [Math.floor(largura / 2), altura - 1], [0, Math.floor(altura / 2)], [largura - 1, Math.floor(altura / 2)],
];

const pertoDoBege = (cor: number[]) => FUNDO_BEGE.every((canal, i) => Math.abs(canal - cor[i]) <= 6);

test.describe.serial('contrato Word: fundo de página e número de página no PDF (card #124)', () => {
  let donoEmail: string;
  let lead: { nome: string };

  test.beforeAll(async () => {
    donoEmail = email('dono-fundo');
    const dono = await Api.novoDono(donoEmail);
    lead = await contratoComModeloWord(dono, docxComFundoEPaginas('complexos'));
  });

  async function abrirVer(page: Page) {
    await entrarPelaTela(page, donoEmail, SENHA_PADRAO);
    await page.goto('/contratos-funil');
    await page.getByLabel('Buscar').fill(lead.nome);
    await page.getByRole('button', { name: 'Ver contrato' }).first().click();
    const dialogo = page.locator('mat-dialog-container');
    await expect(dialogo.locator('section.docx')).toHaveCount(2);
    return dialogo;
  }

  /** Abre "Ver contrato" e "Salvar em PDF"; devolve a janela de impressão, com o print() e o close() desligados. */
  async function abrirImpressao(page: Page): Promise<Page> {
    const dialogo = await abrirVer(page);
    await page.evaluate(() => {
      const abrir = window.open.bind(window);
      window.open = (...args: Parameters<typeof window.open>) => {
        const janela = abrir(...args);
        if (janela) janela.print = () => undefined;
        return janela;
      };
    });
    const [popup] = await Promise.all([page.waitForEvent('popup'), dialogo.getByRole('button', { name: 'Salvar em PDF' }).click()]);
    // Gerar o PDF dispara afterprint, e o app fecha a janela nesse evento: o teste desliga o close() até terminar.
    await popup.evaluate(() => { window.close = () => undefined; });
    await expect(popup.locator('.folha-impressao')).toHaveCount(2);
    return popup;
  }

  test('a prévia e a impressão mostram "Página 1 de 2" e "Página 2 de 2" no rodapé', async ({ page }) => {
    const dialogo = await abrirVer(page);
    await expect(dialogo.locator('section.docx footer')).toHaveText([/^\s*Página 1 de 2\s*$/, /^\s*Página 2 de 2\s*$/]);

    const popup = await abrirImpressao(page);
    await expect(popup.locator('.folha-impressao footer')).toHaveText([/^\s*Página 1 de 2\s*$/, /^\s*Página 2 de 2\s*$/]);
  });

  for (const papel of [A4, CARTA, OFICIO]) {
    test(`papel ${papel.nome}: a moldura é a página, o fundo cobre a página inteira e a folha cabe, centralizada`, async ({ page }) => {
      const popup = await abrirImpressao(page);
      const regra = await popup.evaluate(() => Array.from(document.querySelectorAll('style')).map((s) => s.textContent).join('\n').match(/@page\s*\{[^}]*\}/)?.[0] ?? '');
      expect(regra, 'o papel é o da caixa de impressão, não um tamanho fixo').toMatch(/size:\s*auto/);

      // A caixa de impressão do navegador monta a página no tamanho do papel: aqui o viewport e a mídia de impressão fazem o mesmo.
      await popup.setViewportSize({ width: papel.largura, height: papel.altura });
      await popup.emulateMedia({ media: 'print' });
      for (const indice of [0, 1]) {
        await popup.evaluate((i) => window.scrollTo(0, document.querySelectorAll<HTMLElement>('.folha-impressao')[i].offsetTop), indice);
        const medidas = await popup.evaluate((i) => {
          const moldura = document.querySelectorAll<HTMLElement>('.folha-impressao')[i];
          const topo = moldura.getBoundingClientRect().top;
          const retangulo = (el: Element) => {
            const r = el.getBoundingClientRect();
            return { x: r.left, y: r.top - topo, w: r.width, h: r.height };
          };
          return { moldura: retangulo(moldura), fundo: retangulo(moldura.querySelector(':scope > div img')!), folha: retangulo(moldura.querySelector(':scope > section')!) };
        }, indice);
        expect(medidas.moldura.w).toBeCloseTo(papel.largura, 0);
        expect(medidas.moldura.h).toBeCloseTo(papel.altura, 0);
        // o fundo ocupa a moldura inteira, nos quatro lados
        expect(medidas.fundo.x).toBeCloseTo(0, 0);
        expect(medidas.fundo.y).toBeCloseTo(0, 0);
        expect(medidas.fundo.w).toBeCloseTo(papel.largura, 0);
        expect(medidas.fundo.h).toBeCloseTo(papel.altura, 0);
        // a folha do Word (A4) não passa da página e fica centralizada
        expect(medidas.folha.w).toBeLessThanOrEqual(papel.largura + 1);
        expect(medidas.folha.h).toBeLessThanOrEqual(papel.altura + 1);
        expect(medidas.folha.x).toBeCloseTo(papel.largura - (medidas.folha.x + medidas.folha.w), 0);
        // (a folha ganha 1 px a menos de altura para não gerar página em branco, por isso a folga de cima e a de baixo diferem até 1,5 px)
        expect(Math.abs(medidas.folha.y - (papel.altura - (medidas.folha.y + medidas.folha.h)))).toBeLessThanOrEqual(1.5);
        // a escala é min(1, largura / folha, altura / folha): só reduz, nunca amplia (Ofício e A4 ficam em 1)
        expect(medidas.folha.w / FOLHA_A4.largura, `escala da folha ${indice + 1}`).toBeCloseTo(Math.min(1, papel.largura / FOLHA_A4.largura, papel.altura / FOLHA_A4.altura), 2);

        const cores = await coresDoPng(popup, await popup.screenshot(), bordas(papel.largura, papel.altura));
        cores.forEach((cor, n) => expect(pertoDoBege(cor), `folha ${indice + 1}, ponto ${n} da borda: ${cor.join(',')}`).toBe(true));
      }
    });

    test(`papel ${papel.nome}: o PDF tem 2 páginas do papel, o fundo vai até as bordas e o rodapé tem o número`, async ({ page }, testInfo) => {
      const popup = await abrirImpressao(page);
      const pdf = await popup.pdf({ format: papel.formato, preferCSSPageSize: true, printBackground: true });
      const texto = pdf.toString('latin1');
      expect(texto.match(/\/Type\s*\/Page[^s]/g)?.length, 'páginas do PDF (uma por folha, sem página em branco)').toBe(2);
      const medida = texto.match(/\/MediaBox\s*\[\s*0\s+0\s+([\d.]+)\s+([\d.]+)\s*\]/);
      expect(Number(medida?.[1])).toBeCloseTo(papel.pontos, -1);

      // Conferência do PDF de verdade, quando a máquina tem as ferramentas do poppler (o CI pode não ter).
      const pasta = mkdtempSync(join(tmpdir(), 'pdf-fundo-'));
      const arquivo = join(pasta, 'contrato.pdf');
      writeFileSync(arquivo, pdf);
      if (temFerramenta('pdftotext')) {
        for (const [n, esperado] of [[1, 'Página 1 de 2'], [2, 'Página 2 de 2']] as const) {
          const saida = spawnSync('pdftotext', ['-enc', 'UTF-8', '-f', String(n), '-l', String(n), arquivo, '-'], { encoding: 'utf8' }).stdout;
          expect(saida.replace(/\s+/g, ' '), `texto da página ${n} do PDF`).toContain(esperado);
        }
      } else {
        testInfo.annotations.push({ type: 'aviso', description: 'pdftotext não encontrado: número de página do PDF não conferido (só o do HTML)' });
      }
      if (temFerramenta('pdftoppm')) {
        spawnSync('pdftoppm', ['-r', '40', '-f', '1', '-l', '2', arquivo, join(pasta, 'p')]);
        for (const n of [1, 2]) {
          const ppm = readFileSync(join(pasta, `p-${n}.ppm`));
          const [cabecalho, largura, altura] = ppm.toString('latin1', 0, 24).match(/^P6\s+(\d+)\s+(\d+)\s+255\s/) ?? [];
          const w = Number(largura);
          const h = Number(altura);
          const inicio = cabecalho.length;
          const cor = (x: number, y: number) => Array.from(ppm.subarray(inicio + (y * w + x) * 3, inicio + (y * w + x) * 3 + 3));
          // O pdftoppm arredonda a página para cima: a última coluna e a última linha podem ser meio pixel de fora do papel.
          bordas(w - 1, h - 1).forEach(([x, y], i) => {
            expect(pertoDoBege(cor(x, y)), `PDF, página ${n}, ponto ${i} da borda: ${cor(x, y).join(',')}`).toBe(true);
          });
        }
      } else {
        testInfo.annotations.push({ type: 'aviso', description: 'pdftoppm não encontrado: bordas do PDF não conferidas em pixel (só as do HTML)' });
      }
    });
  }
});
