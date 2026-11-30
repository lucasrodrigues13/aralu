import { Component, computed, ElementRef, inject, viewChild } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { map } from 'rxjs';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { aplicarSecao, urlManual } from '../../shared/ajuda/manual-iframe';
import { ehSecaoManual } from '../../shared/ajuda/secoes-manual';
import { EMAIL_SUPORTE, MAILTO_SUPORTE } from '../../core/suporte';

/**
 * Manual de uso: mostra o HTML de public/manual (mesma fonte do PDF em docs/manual).
 * `?secao=<id>` abre já na seção (SPEC-081 §5.7); valor fora da lista fechada é ignorado, sem mensagem e sem eco na página.
 */
@Component({
  selector: 'app-manual',
  imports: [MatButtonModule, MatIconModule],
  template: `
    <div class="flex items-center justify-between gap-4 mb-4 flex-wrap">
      <div>
        <h1 class="text-2xl font-semibold">Manual de uso</h1>
        <p class="text-muted text-sm">Um passo a passo da Aralu, do primeiro acesso ao pós-evento.</p>
        <p class="text-muted text-sm">Dúvidas? Escreva para <a class="text-primary underline" [href]="mailto">{{ email }}</a>.</p>
      </div>
      <a mat-stroked-button [href]="link()" target="_blank" rel="noopener noreferrer">
        <mat-icon>open_in_new</mat-icon> Abrir em nova aba
      </a>
    </div>
    <iframe #quadro class="manual" src="/manual/index.html" title="Manual de uso da Aralu" sandbox="allow-same-origin" (load)="aoCarregar()"></iframe>
  `,
  styles: `
    .manual { display: block; width: 100%; height: calc(100dvh - 200px); min-height: 480px; border: 1px solid var(--mat-sys-outline-variant, #ddd); border-radius: 12px; background: #fff; }
  `,
})
export class ManualPage {
  private readonly quadro = viewChild.required<ElementRef<HTMLIFrameElement>>('quadro');
  private readonly pedida = toSignal(inject(ActivatedRoute).queryParamMap.pipe(map((p) => p.get('secao'))), { initialValue: null });

  /** Só id da lista fechada; qualquer outro valor vira `null` e o manual abre do início. */
  protected readonly secao = computed(() => {
    const pedida = this.pedida();
    return ehSecaoManual(pedida) ? pedida : null;
  });
  protected readonly link = computed(() => urlManual(this.secao()));

  protected aoCarregar(): void {
    aplicarSecao(this.quadro().nativeElement, this.secao());
  }

  protected readonly email = EMAIL_SUPORTE;
  protected readonly mailto = MAILTO_SUPORTE;
}
