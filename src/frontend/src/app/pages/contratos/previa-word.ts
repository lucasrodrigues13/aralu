import { Component, ElementRef, effect, input, output, signal, viewChild } from '@angular/core';
import { FolhasParaImpressao, limparHtml } from './folha-contrato';
import { ajustarPaginasWord, emPx } from './paginacao-word';

/** Mede só depois que as imagens carregarem, para a altura de cada bloco estar certa. */
function esperarImagens(el: HTMLElement): Promise<unknown> {
  const pendentes = Array.from(el.querySelectorAll('img')).filter((img) => !img.complete);
  return Promise.all(pendentes.map((img) => new Promise((ok) => { img.onload = img.onerror = ok; })));
}

const PAGINA_A4 = '595.3pt 841.9pt';
const MEDIDA_CSS = /^\d+(\.\d+)?(pt|px|cm|mm|in)$/;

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
    if (minimo && origem[i].getBoundingClientRect().height <= minimo + 1) {
      folha.style.height = `${minimo - 1}px`;
      folha.style.minHeight = '0';
    }
  });
  const { width, minHeight } = origem[0].style;
  const pagina = MEDIDA_CSS.test(width) && MEDIDA_CSS.test(minHeight) ? `${width} ${minHeight}` : PAGINA_A4;
  return { html: limparHtml(copia.innerHTML, true), pagina };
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
    .erro { margin: 0 0 8px; font-size: 12px; color: #92400e; }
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
      await renderAsync(bytes, el, undefined, {
        inWrapper: true,
        breakPages: true,
        renderHeaders: true,
        renderFooters: true,
        renderFootnotes: true,
        renderEndnotes: true,
        ignoreLastRenderedPageBreak: true,
        useBase64URL: true,
      });
      await esperarImagens(el);
      ajustarPaginasWord(el);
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
