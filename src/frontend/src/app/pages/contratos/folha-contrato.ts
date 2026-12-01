import { Component, ElementRef, afterRenderEffect, input, signal, untracked, viewChild } from '@angular/core';

/**
 * Folha do contrato (SPEC-056): apresentada como um PDF, em folhas A4 empilhadas. A logo e o título ficam no topo
 * da primeira folha e a imagem de fundo se repete, com transparência, atrás de cada folha. Serve ao Live Preview do
 * modelo (SPEC-055) e ao contrato já gerado. O HTML recebido deve vir escapado (previaDestacada ou textoEmHtml).
 * A paginação mede cada linha (separada por <br>) num medidor invisível com a largura útil da folha.
 */
@Component({
  selector: 'app-folha-contrato',
  template: `
    <div class="area">
      <div class="medidor conteudo" #medidor aria-hidden="true"></div>
      @for (pagina of paginas(); track $index; let primeira = $first, n = $index) {
        <div class="folha">
          @if (fundoUrl()) {
            <img class="fundo" [src]="fundoUrl()" alt="" aria-hidden="true" />
          }
          <div class="conteudo">
            @if (primeira) {
              @if (logoUrl()) {
                <img class="logo" [src]="logoUrl()" alt="Logo" />
              }
              <h3 class="titulo">{{ titulo() }}</h3>
            }
            @for (linha of pagina; track $index) {
              <div class="linha" [innerHTML]="linha"></div>
            }
          </div>
          <span class="numero">{{ n + 1 }} / {{ paginas().length }}</span>
        </div>
      }
    </div>
  `,
  styles: `
    .area { position: relative; overflow: auto; max-height: 70vh; padding: 16px; background: var(--mat-sys-surface-container-high, #e5e5e5); border-radius: var(--mat-sys-corner-small); display: flex; flex-direction: column; align-items: center; gap: 16px; }
    .folha { position: relative; flex: none; width: 595px; height: 842px; overflow: hidden; background: #fff; color: #1a1a1a; box-shadow: 0 2px 8px rgb(0 0 0 / 20%); }
    .conteudo { position: relative; box-sizing: border-box; width: 595px; padding: 51px; font-family: Georgia, 'Times New Roman', serif; font-size: 12px; line-height: 1.6; white-space: normal; overflow-wrap: anywhere; }
    .medidor { position: absolute; left: 0; top: 0; visibility: hidden; pointer-events: none; }
    .linha, .medidor ::ng-deep .linha { min-height: 1.6em; }
    .medidor ::ng-deep .logo { display: block; margin: 0 auto 12px; height: 80px; }
    .medidor ::ng-deep .titulo { font-size: 14px; font-weight: 700; margin: 0 0 16px; }
    .fundo { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; opacity: 0.18; pointer-events: none; }
    .logo { display: block; margin: 0 auto 12px; max-width: 200px; height: 80px; object-fit: contain; }
    .titulo { text-align: center; font-size: 14px; font-weight: 700; margin: 0 0 16px; }
    .numero { position: absolute; bottom: 20px; right: 51px; font: 10px Georgia, serif; color: #777; }
    .conteudo ::ng-deep mark { background: color-mix(in oklab, var(--mat-sys-primary) 18%, transparent); color: inherit; border-radius: 4px; padding: 0 2px; }
    .conteudo ::ng-deep mark.desconhecida { background: #fde68a; }
    .conteudo ::ng-deep :is(p, h2, h3, ol, ul) { margin: 0; }
    .conteudo ::ng-deep h2 { font-size: 14px; }
    .conteudo ::ng-deep h3 { font-size: 13px; }
    .conteudo ::ng-deep :is(ol, ul) { padding-left: 24px; }
    .conteudo ::ng-deep .ql-align-center { text-align: center; }
    .conteudo ::ng-deep .ql-align-right { text-align: right; }
    .conteudo ::ng-deep .ql-align-justify { text-align: justify; }
    .conteudo ::ng-deep a { color: inherit; text-decoration: underline; }
  `,
})
export class FolhaContrato {
  readonly titulo = input('Contrato');
  readonly html = input('');
  readonly logoUrl = input<string | null>(null);
  readonly fundoUrl = input<string | null>(null);

  /** Linhas de HTML de cada folha. */
  protected readonly paginas = signal<string[][]>([[]]);
  private readonly medidor = viewChild.required<ElementRef<HTMLDivElement>>('medidor');

  /** Altura útil da folha A4 (842px) menos as margens (51px em cima e embaixo). */
  private static readonly ALTURA_UTIL = 842 - 2 * 51;

  constructor() {
    afterRenderEffect({
      read: () => {
        const linhas = blocosDoContrato(limparHtml(this.html()));
        const el = this.medidor().nativeElement;
        const cabecalho = (this.logoUrl() ? '<img class="logo" alt="">' : '') + `<h3 class="titulo">x</h3>`;
        el.innerHTML = cabecalho + linhas.map((linha) => `<div class="linha">${linha}</div>`).join('');
        const filhos = Array.from(el.children) as HTMLElement[];
        const topoLinhas = filhos.length > linhas.length ? filhos[filhos.length - linhas.length].offsetTop : 0;
        const inicio = el.firstElementChild ? (el.firstElementChild as HTMLElement).offsetTop : 0;
        const divs = filhos.slice(filhos.length - linhas.length);
        const paginas: string[][] = [[]];
        let usado = topoLinhas - inicio;
        divs.forEach((div, i) => {
          const altura = div.offsetHeight;
          if (usado + altura > FolhaContrato.ALTURA_UTIL && paginas[paginas.length - 1].length > 0) {
            paginas.push([]);
            usado = 0;
          }
          paginas[paginas.length - 1].push(linhas[i]);
          usado += altura;
        });
        el.innerHTML = '';
        if (JSON.stringify(paginas) !== JSON.stringify(untracked(this.paginas))) {
          this.paginas.set(paginas);
        }
      },
    });
  }
}

/**
 * A janela de impressão não passa pelo sanitizador do Angular: tira scripts, eventos e URLs perigosas antes.
 * `manterEstilos` é da impressão do contrato Word (SPEC-079 §5.5): o layout do .docx vive em <style> e no atributo
 * style, então eles ficam, mas sem @import e sem url() que não seja data:, blob: ou âncora.
 */
export function limparHtml(html: string, manterEstilos = false): string {
  const doc = new DOMParser().parseFromString(`<body>${html}</body>`, 'text/html');
  const removidos = 'script, iframe, object, embed, link, meta, form, base, foreignObject' + (manterEstilos ? '' : ', style');
  doc.querySelectorAll(removidos).forEach((el) => el.remove());
  if (manterEstilos) {
    doc.querySelectorAll('style').forEach((el) => {
      el.textContent = limparCss(el.textContent ?? '');
    });
  }
  doc.querySelectorAll('*').forEach((el) => {
    const etiqueta = el.tagName.toLowerCase();
    const ehImagem = etiqueta === 'img' || etiqueta === 'image';
    for (const atributo of Array.from(el.attributes)) {
      const nome = atributo.name.toLowerCase();
      const valor = atributo.value.trim().toLowerCase();
      const urlPermitida = /^(https?:|mailto:|blob:|#)/.test(valor) || (ehImagem && /^data:image\//.test(valor));
      if (nome === 'style' && manterEstilos) {
        el.setAttribute(atributo.name, limparCss(atributo.value));
      } else if (
        nome.startsWith('on') ||
        nome === 'style' ||
        nome === 'srcdoc' ||
        nome === 'formaction' ||
        nome === 'xlink:href' ||
        ((nome === 'href' || nome === 'src') && !urlPermitida)
      ) {
        el.removeAttribute(atributo.name);
      }
    }
  });
  return doc.body.innerHTML;
}

/** CSS do .docx: sem @import, sem url() de fora (só data:, blob: e âncora) e sem construções antigas de script em CSS. */
export function limparCss(css: string): string {
  return css
    .replace(/@import[^;]*;?/gi, '')
    .replace(/url\(\s*(?!['"]?\s*(?:data:|blob:|#))[^)]*\)/gi, 'none')
    .replace(/expression\s*\(|behavior\s*:|-moz-binding\s*:/gi, '');
}

export function escaparAtributo(valor: string): string {
  return valor.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/** O que a impressão do contrato Word recebe: as folhas já limpas e o tamanho da página (valor da regra `@page size`). */
export interface FolhasParaImpressao {
  html: string;
  pagina: string;
  /** Cor média do fundo de página (`rgb(r, g, b)`), para a fresta de menos de 1 px na borda do papel. */
  corDoFundo?: string | null;
}

/** Espera as imagens da janela de impressão (no máximo 5 s), para o contrato não sair sem logo ou fundo. */
function imagensCarregadas(doc: Document): Promise<void> {
  const pendentes = Array.from(doc.images).filter((img) => !img.complete);
  const todas = Promise.all(
    pendentes.map(
      (img) =>
        new Promise<void>((ok) => {
          img.onload = img.onerror = () => ok();
        }),
    ),
  ).then(() => undefined);
  return Promise.race([todas, new Promise<void>((ok) => setTimeout(ok, 5000))]);
}

/**
 * Abre a janela de impressão (SPEC-079 §5.2). Tem de ser chamada direto do clique, sem rede antes, para o bloqueador
 * de pop-up não barrar. Não há `<script>` na janela: o código do app chama `print()` depois que as imagens carregam,
 * e fecha a janela quando a impressão termina ou é cancelada. Devolve `false` se o navegador bloqueou a janela.
 */
export function abrirJanelaDeImpressao(titulo: string, estilos: string, corpo: string, aoFechar?: () => void): boolean {
  const janela = window.open('', '_blank');
  if (!janela) {
    return false;
  }
  janela.document.open();
  janela.document.write(`<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>${escaparAtributo(titulo)}</title>
${estilos}</head><body>
${corpo}
</body></html>`);
  janela.document.close();
  janela.addEventListener('afterprint', () => {
    janela.close();
    window.focus();
    aoFechar?.();
  });
  void imagensCarregadas(janela.document).then(() => {
    if (janela.closed) return;
    janela.focus();
    janela.print();
  });
  return true;
}

/**
 * Impressão do contrato escrito no editor (SPEC-056 §17 e SPEC-079): abre uma janela só com a folha (logo, texto e
 * fundo) e abre a impressão do navegador, onde a pessoa escolhe "Salvar como PDF". O fundo sai impresso
 * (print-color-adjust). As URLs são blob: do próprio app; `html` já vem escapado. `nomeArquivo` vira o título da
 * janela, que o navegador usa como nome sugerido do PDF.
 */
export function imprimirContrato(
  titulo: string,
  html: string,
  logoUrl: string | null,
  fundoUrl: string | null,
  opcoes: { nomeArquivo?: string; aoFechar?: () => void } = {},
): boolean {
  const estilos = `<style>
  @page { margin: 18mm; }
  html { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  body { margin: 0; font-family: Georgia, 'Times New Roman', serif; font-size: 12pt; line-height: 1.6; color: #1a1a1a; }
  .fundo { position: fixed; inset: 0; width: 100%; height: 100%; object-fit: cover; opacity: 0.18; z-index: -1; }
  .logo { display: block; margin: 0 auto 12px; max-width: 200px; max-height: 80px; object-fit: contain; }
  h1 { text-align: center; font-size: 14pt; margin: 0 0 16px; }
  p, h2, h3, ol, ul { margin: 0; }
  .ql-align-center { text-align: center; } .ql-align-right { text-align: right; } .ql-align-justify { text-align: justify; }
</style>`;
  const corpo = `${fundoUrl ? `<img class="fundo" src="${escaparAtributo(fundoUrl)}" alt="">` : ''}
${logoUrl ? `<img class="logo" src="${escaparAtributo(logoUrl)}" alt="Logo">` : ''}
<h1>${escaparAtributo(titulo)}</h1>
<div>${limparHtml(html)}</div>`;
  return abrirJanelaDeImpressao(opcoes.nomeArquivo ?? titulo, estilos, corpo, opcoes.aoFechar);
}

/** Só números: a cor que vai para o CSS da janela de impressão nunca é texto livre. */
const COR_RGB = /^rgb\(\d{1,3}, \d{1,3}, \d{1,3}\)$/;

/**
 * Impressão do contrato de modelo Word (SPEC-079 §5.2): uma folha por página, com margem de página zero (as margens são
 * as do próprio documento) e cores impressas. Os estilos do .docx vêm no HTML das folhas (já limpo por
 * `limparHtml(..., true)`); as regras abaixo vencem as da tela com !important.
 *
 * O papel é o que a pessoa escolhe na caixa de impressão (`@page size: auto`), não o da seção do Word. Com `size` fixo
 * em A4 e papel Carta na caixa, o Chrome encolhe a folha A4 para caber e sobram faixas brancas ao lado do fundo
 * (card #124). Cada folha vem dentro de uma moldura `.folha-impressao` do tamanho da página (`100vw` x `100vh`): o fundo
 * do cabeçalho se estica até a borda da moldura, e a folha (com o texto no tamanho do Word) é reduzida na mesma
 * proporção nos dois eixos, só se não couber (nunca é ampliada), e centralizada. Em A4 a escala é 1 e nada muda. O fator é
 * `min(1, largura da página / largura da folha, altura da página / altura da folha)`; `tan(atan2(a, b))` é a divisão de
 * dois comprimentos (Chrome 111 ou mais novo). A redução é `zoom`, não `transform`: o `transform` não muda o tamanho de
 * layout da folha, e uma folha A4 (1122 px) num papel Carta (1056 px) teria o rodapé empurrado para a página seguinte.
 */
export function imprimirContratoWord(nomeArquivo: string, folhas: FolhasParaImpressao, aoFechar?: () => void): boolean {
  const estilos = `<style>
  @page { size: auto; margin: 0; }
  html { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  html, body { margin: 0 !important; padding: 0 !important; background: ${COR_RGB.test(folhas.corDoFundo ?? '') ? folhas.corDoFundo : '#fff'} !important; }
  body .docx-wrapper { display: block !important; margin: 0 !important; padding: 0 !important; background: transparent !important; }
  body .docx-wrapper > section.docx { margin: 0 !important; box-shadow: none !important; break-after: page; page-break-after: always; }
  body .docx-wrapper > section.docx:last-child { break-after: auto; page-break-after: auto; }
  body .docx-wrapper > .folha-impressao { position: relative; z-index: 0; overflow: hidden; box-sizing: border-box; width: 100vw; height: 100vh; margin: 0; padding: 0;
    --k: min(1, tan(atan2(100vw, var(--w))), tan(atan2(100vh, var(--h)))); break-after: page; page-break-after: always; }
  body .docx-wrapper > .folha-impressao:last-child { break-after: auto; page-break-after: auto; }
  body .folha-impressao > section.docx { position: absolute !important; margin: 0 !important; box-shadow: none !important; background: transparent !important;
    zoom: var(--k); left: calc((100vw - var(--k) * var(--w)) / 2 / var(--k)); top: calc((100vh - var(--k) * var(--h)) / 2 / var(--k)); }
</style>`;
  return abrirJanelaDeImpressao(nomeArquivo, estilos, folhas.html, aoFechar);
}

/**
 * Divide o conteúdo em blocos para paginar. Texto antigo: uma linha por <br>. HTML do editor: cada parágrafo ou
 * título é um bloco, e cada item de lista vira um bloco próprio (na mesma lista, com a numeração mantida).
 */
export function blocosDoContrato(html: string): string[] {
  if (!/^\s*<[a-z]/i.test(html)) {
    return html.split(/<br\s*\/?>/i);
  }
  const corpo = new DOMParser().parseFromString(`<body>${html}</body>`, 'text/html').body;
  const blocos: string[] = [];
  for (const no of Array.from(corpo.childNodes)) {
    if (no instanceof HTMLOListElement || no instanceof HTMLUListElement) {
      const tag = no.tagName.toLowerCase();
      let numero = no instanceof HTMLOListElement ? no.start || 1 : 1;
      for (const item of Array.from(no.children)) {
        const inicio = tag === 'ol' ? ` start="${numero}"` : '';
        blocos.push(`<${tag}${inicio}>${item.outerHTML}</${tag}>`);
        numero++;
      }
    } else if (no instanceof HTMLElement) {
      blocos.push(no.outerHTML);
    } else if (no.textContent?.trim()) {
      // textContent devolve o texto já decodificado ("&lt;img&gt;" vira "<img>"): escapa de novo antes de virar HTML.
      blocos.push(escaparAtributo(no.textContent));
    }
  }
  return blocos;
}
