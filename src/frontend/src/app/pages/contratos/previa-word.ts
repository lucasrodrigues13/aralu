import { Component, ElementRef, effect, input, output, signal, viewChild } from '@angular/core';
import { FolhasParaImpressao, limparHtml } from './folha-contrato';
import { numerarCamposDoDocx, numerarPaginas } from './campos-pagina-word';
import { ajustarPaginasWord, emPx } from './paginacao-word';

/** Mede só depois que as imagens carregarem, para a altura de cada bloco estar certa. */
function esperarImagens(el: HTMLElement): Promise<unknown> {
  const pendentes = Array.from(el.querySelectorAll('img')).filter((img) => !img.complete);
  return Promise.all(pendentes.map((img) => new Promise((ok) => { img.onload = img.onerror = ok; })));
}

/** Só estes esquemas ficam num link da prévia; qualquer outro (javascript:, data:, vbscript:, relativo, âncora) perde o href. */
const LINK_PERMITIDO = /^(https?:|mailto:)/i;
/** Imagem da prévia: só data:image/ (o docx-preview usa base64) e blob:. */
const IMAGEM_PERMITIDA = /^(data:image\/|blob:)/i;

/**
 * O docx-preview monta a imagem a partir de um Blob sem tipo, então o data: sai como `data:application/octet-stream`
 * (ou `data:;base64`), que a limpeza abaixo derrubaria. Aqui o tipo vem dos primeiros bytes, só para os formatos de
 * imagem que o navegador desenha e que não carregam script (PNG, JPEG, GIF, BMP, WEBP); SVG e o resto não entram.
 */
const DATA_SEM_TIPO = /^data:(?:application\/octet-stream)?;base64,/i;
const ASSINATURAS_IMAGEM: ReadonlyArray<[string, readonly (number | null)[]]> = [
  ['image/png', [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]],
  ['image/jpeg', [0xff, 0xd8, 0xff]],
  ['image/gif', [0x47, 0x49, 0x46, 0x38]],
  ['image/bmp', [0x42, 0x4d]],
  ['image/webp', [0x52, 0x49, 0x46, 0x46, null, null, null, null, 0x57, 0x45, 0x42, 0x50]],
];

function tipoDaImagem(base64: string): string | null {
  let bytes: string;
  try {
    bytes = atob(base64.slice(0, 16)); // 16 caracteres em base64 = 12 bytes
  } catch {
    return null;
  }
  const achou = ASSINATURAS_IMAGEM.find(([, assinatura]) =>
    assinatura.every((b, i) => b === null || bytes.charCodeAt(i) === b),
  );
  return achou ? achou[0] : null;
}

function corrigirTipoDasImagens(raiz: HTMLElement): void {
  raiz.querySelectorAll('img[src]').forEach((img) => {
    const src = (img.getAttribute('src') ?? '').trim();
    const sem = DATA_SEM_TIPO.exec(src);
    if (!sem) return;
    const dados = src.slice(sem[0].length);
    const tipo = tipoDaImagem(dados);
    if (tipo) img.setAttribute('src', `data:${tipo};base64,${dados}`);
  });
}

/**
 * Sanea as folhas já desenhadas na prévia (a do .docx é conteúdo de terceiros): passa pelo mesmo `limparHtml` da
 * janela de impressão (sem script, sem on*, sem iframe, só estilos seguros) e fecha o que a impressão não precisa
 * fechar: no link só http:, https: e mailto:, e imagem só data:image/ ou blob:. O valor do atributo já vem decodificado
 * pelo parser (entidades, espaços e quebras antes do esquema), e a conferência é por lista permitida: o que não casa sai.
 * A janela de impressão não usa esta função.
 */
export function sanearPrevia(raiz: HTMLElement): void {
  corrigirTipoDasImagens(raiz);
  raiz.innerHTML = limparHtml(raiz.innerHTML, true);
  raiz.querySelectorAll('[href]').forEach((el) => {
    const valor = (el.getAttribute('href') ?? '').trim();
    if (el.tagName.toLowerCase() === 'a' && LINK_PERMITIDO.test(valor)) {
      el.setAttribute('href', valor);
      el.setAttribute('target', '_blank');
      el.setAttribute('rel', 'noopener noreferrer');
    } else {
      el.removeAttribute('href');
      el.removeAttribute('target');
    }
  });
  raiz.querySelectorAll('[src]').forEach((el) => {
    if (!IMAGEM_PERMITIDA.test((el.getAttribute('src') ?? '').trim())) el.removeAttribute('src');
  });
}

const PAGINA_A4 = '595.3pt 841.9pt';
const MEDIDA_CSS = /^\d+(\.\d+)?(pt|px|cm|mm|in)$/;

/**
 * Põe a folha numa moldura do tamanho da página impressa (`.folha-impressao`, ver `imprimirContratoWord`): a moldura
 * guarda a largura e a altura da folha do Word (`--w`, `--h`) para a escala, e leva o fundo de página (a imagem do
 * cabeçalho que o `fixarFundo` deixa como primeiro filho da folha), que assim cobre a página inteira, qualquer que seja
 * o papel escolhido na impressão. Só mexe na cópia da impressão; a prévia da tela fica como está.
 */
function emMoldura(folha: HTMLElement, largura: number, altura: number): void {
  const moldura = document.createElement('div');
  moldura.className = 'folha-impressao';
  moldura.style.setProperty('--w', `${largura}px`);
  moldura.style.setProperty('--h', `${altura}px`);
  folha.before(moldura);
  const fundo = folha.firstElementChild as HTMLElement | null;
  if (fundo && fundo.style.position === 'absolute' && fundo.style.zIndex === '-1' && fundo.querySelector('img, svg')) {
    moldura.appendChild(fundo);
  }
  moldura.appendChild(folha);
}

/**
 * Cor média da imagem de fundo da folha (o primeiro filho que o `fixarFundo` deixa nela), como `rgb(r, g, b)`. A
 * impressão pinta a página com ela por baixo da moldura: o papel quase nunca tem o tamanho exato da folha em pixels, e
 * a fresta de menos de 1 px na borda direita e embaixo sai da cor do fundo, não branca. `null` se não há fundo ou a
 * imagem não pode ser lida.
 */
function corMediaDoFundo(folha: HTMLElement): string | null {
  const imagem = (folha.firstElementChild as HTMLElement | null)?.querySelector('img');
  if (!imagem || !imagem.complete || !imagem.naturalWidth) return null;
  try {
    const lado = 8;
    const tela = document.createElement('canvas');
    tela.width = tela.height = lado;
    const contexto = tela.getContext('2d');
    if (!contexto) return null;
    contexto.drawImage(imagem, 0, 0, lado, lado);
    const { data } = contexto.getImageData(0, 0, lado, lado);
    const soma = [0, 0, 0];
    for (let i = 0; i < data.length; i += 4) {
      for (let c = 0; c < 3; c++) soma[c] += data[i + c];
    }
    const [r, g, b] = soma.map((total) => Math.round(total / (lado * lado)));
    return `rgb(${r}, ${g}, ${b})`;
  } catch {
    return null;
  }
}

/**
 * Folhas já desenhadas, prontas para a janela de impressão (SPEC-079 §5.2 e §5.5): copia os estilos do docx-preview e
 * as folhas, limpa o HTML mantendo os estilos e devolve o tamanho da página (o da primeira folha do Word).
 * Folha que cabe na página ganha altura fixa 1 px menor, para a quebra de página não gerar folha em branco.
 * Devolve `null` se não houver folha desenhada.
 */
export function folhasWordParaImpressao(raiz: HTMLElement): FolhasParaImpressao | null {
  const origem = Array.from(raiz.querySelectorAll<HTMLElement>('.docx-wrapper > section'));
  if (!origem.length) return null;
  const copia = raiz.cloneNode(true) as HTMLElement;
  const folhas = Array.from(copia.querySelectorAll<HTMLElement>('.docx-wrapper > section'));
  folhas.forEach((folha, i) => {
    const minimo = emPx(origem[i].style.minHeight);
    const medida = origem[i].getBoundingClientRect();
    const cabe = !!minimo && medida.height <= minimo + 1;
    if (cabe) {
      folha.style.height = `${minimo - 1}px`;
      folha.style.minHeight = '0';
    }
    emMoldura(folha, emPx(origem[i].style.width) || medida.width, cabe ? minimo : Math.max(medida.height, minimo));
  });
  const { width, minHeight } = origem[0].style;
  const pagina = MEDIDA_CSS.test(width) && MEDIDA_CSS.test(minHeight) ? `${width} ${minHeight}` : PAGINA_A4;
  return { html: limparHtml(copia.innerHTML, true), pagina, corDoFundo: corMediaDoFundo(origem[0]) };
}

/**
 * Live Preview do modelo Word: desenha o .docx (já com os exemplos no lugar das tags, destacados em amarelo)
 * em folhas, com cabeçalho e rodapé, como o Word mostraria. Recebe o documento em base64.
 */
@Component({
  selector: 'app-previa-word',
  template: `
    <div class="area" [class.ampliada]="ampliada()">
      @if (erro()) {
        <p class="erro" role="alert">{{ erro() }}</p>
      }
      <div #destino class="destino"></div>
    </div>
  `,
  styles: `
    .area { overflow: auto; max-height: 70vh; padding: 16px; background: var(--mat-sys-surface-container-high, #e5e5e5); border-radius: var(--mat-sys-corner-small); }
    .area.ampliada { max-height: none; height: 100%; box-sizing: border-box; }
    .destino ::ng-deep .docx-wrapper { background: transparent; padding: 0; display: flex; flex-direction: column; align-items: safe center; gap: 16px; }
    .destino ::ng-deep .docx-wrapper > section.docx { box-shadow: 0 2px 8px rgb(0 0 0 / 20%); margin: 0; flex: none; }
    .erro { margin: 0 0 8px; font-size: 12px; color: var(--warning-color); }
  `,
})
export class PreviaWordComponent {
  /** Documento .docx em base64 ou em bytes. */
  readonly documento = input<string | ArrayBuffer | null>(null);
  /** No modal grande a área ocupa toda a altura disponível. */
  readonly ampliada = input(false);
  /** O documento terminou de ser desenhado. */
  readonly pronto = output<void>();
  /** O documento não pôde ser desenhado (a mensagem de erro já aparece na área). */
  readonly falhou = output<void>();
  protected readonly erro = signal('');
  private readonly destino = viewChild.required<ElementRef<HTMLDivElement>>('destino');

  constructor() {
    effect(() => {
      const base64 = this.documento();
      const el = this.destino().nativeElement;
      void this.desenhar(base64, el);
    });
  }

  private async desenhar(documento: string | ArrayBuffer | null, el: HTMLElement): Promise<void> {
    el.innerHTML = '';
    this.erro.set('');
    if (!documento) return;
    try {
      const bytes = typeof documento === 'string' ? Uint8Array.from(atob(documento), (c) => c.charCodeAt(0)).buffer : documento;
      const { renderAsync } = await import('docx-preview');
      await renderAsync(await numerarCamposDoDocx(bytes), el, undefined, {
        inWrapper: true,
        breakPages: true,
        renderHeaders: true,
        renderFooters: true,
        renderFootnotes: true,
        renderEndnotes: true,
        ignoreLastRenderedPageBreak: true,
        useBase64URL: true,
      });
      sanearPrevia(el);
      await esperarImagens(el);
      ajustarPaginasWord(el);
      numerarPaginas(el);
      this.pronto.emit();
    } catch {
      this.erro.set('Não foi possível mostrar este documento. Confira se ele abre normalmente no Word.');
      this.falhou.emit();
    }
  }

  /** As folhas desenhadas, para a impressão (SPEC-079). `null` se nada foi desenhado. */
  folhasParaImpressao(): FolhasParaImpressao | null {
    return folhasWordParaImpressao(this.destino().nativeElement);
  }
}
