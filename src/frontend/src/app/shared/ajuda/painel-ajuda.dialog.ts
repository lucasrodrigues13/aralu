import { Component, computed, DestroyRef, ElementRef, inject, Injectable, signal, viewChild } from '@angular/core';
import { Router } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialog, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { DIALOG_PREVIA } from '../dialog';
import { Estado } from '../estado';
import { FecharModal } from '../fechar-modal';
import { rotaDaSecao } from './manual-conteudo';
import { aplicarSecao, urlManual } from './manual-iframe';
import { SECOES_MANUAL, type SecaoManual } from './secoes-manual';

export type OrigemAjuda = 'tela' | 'modal';

interface DadosPainelAjuda {
  secao: SecaoManual;
  origem: OrigemAjuda;
}

/** Tempo para o manual carregar antes de oferecer "Abrir em nova aba" (SPEC-081 Design D5). */
const LIMITE_CARREGAR_MS = 10_000;

/**
 * Ajuda contextual (SPEC-081): modal com o manual já na seção da tela. Reaproveita o modal de prévia (`DIALOG_PREVIA`).
 * Um só aberto por vez: clicar no (?) de novo leva o modal aberto para a seção nova.
 */
@Injectable({ providedIn: 'root' })
export class AjudaService {
  private readonly dialog = inject(MatDialog);
  private ref: MatDialogRef<PainelAjudaDialog> | null = null;

  abrir(secao: SecaoManual, origem: OrigemAjuda = 'tela'): void {
    if (this.ref?.componentInstance) {
      this.ref.componentInstance.irPara(secao, origem);
      return;
    }
    const ref = this.dialog.open<PainelAjudaDialog, DadosPainelAjuda>(PainelAjudaDialog, {
      ...DIALOG_PREVIA,
      panelClass: ['aralu-dialog', 'painel-ajuda'],
      data: { secao, origem },
      restoreFocus: true,
    });
    this.ref = ref;
    ref.afterClosed().subscribe(() => {
      if (this.ref === ref) {
        this.ref = null;
      }
    });
  }
}

/** Conteúdo do modal de ajuda: título da seção, manual num iframe e rodapé de leitura. */
@Component({
  selector: 'app-painel-ajuda',
  imports: [MatDialogModule, MatButtonModule, MatIconModule, FecharModal, Estado],
  template: `
    <h2 mat-dialog-title>{{ titulo() }} <app-fechar-modal /></h2>
    <p class="text-muted text-sm px-6 -mt-2 mb-4">Manual de uso · Guia das telas</p>
    <mat-dialog-content class="corpo">
      @if (!carregado()) {
        <div class="sobre">
          @if (falhou()) {
            <app-estado icone="menu_book" titulo="Não foi possível abrir o manual aqui" texto="Abra em uma nova aba para ler.">
              <a mat-stroked-button [href]="link()" target="_blank" rel="noopener noreferrer"><mat-icon>open_in_new</mat-icon> Abrir em nova aba</a>
            </app-estado>
          } @else {
            <app-estado titulo="Carregando" />
          }
        </div>
      }
      <iframe #quadro class="quadro" src="/manual/index.html" title="Manual de uso da Aralu" sandbox="allow-same-origin" (load)="aoCarregar()"></iframe>
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <a mat-button class="mr-auto" [class]="falhou() ? '' : 'max-sm:hidden!'" [href]="link()" target="_blank" rel="noopener noreferrer">
        <mat-icon>open_in_new</mat-icon> Abrir em nova aba
      </a>
      @if (origem() === 'tela') {
        <button mat-stroked-button type="button" (click)="verNoManual()">Ver no Manual de uso</button>
      }
      <button mat-flat-button type="button" mat-dialog-close>Fechar</button>
    </mat-dialog-actions>
  `,
  styles: `
    .corpo { flex: none !important; position: relative; padding: 0 !important; overflow: hidden !important; height: max(320px, calc(90dvh - 220px)); }
    .quadro { display: block; width: 100%; height: 100%; border: 0; background: #fff; }
    .sobre { position: absolute; inset: 0; z-index: 1; display: flex; align-items: center; justify-content: center; background: var(--mat-sys-surface); }
  `,
})
export class PainelAjudaDialog {
  private readonly dados = inject<DadosPainelAjuda>(MAT_DIALOG_DATA);
  private readonly ref = inject(MatDialogRef<PainelAjudaDialog>);
  private readonly router = inject(Router);
  private readonly quadro = viewChild.required<ElementRef<HTMLIFrameElement>>('quadro');

  protected readonly secao = signal<SecaoManual>(this.dados.secao);
  protected readonly origem = signal<OrigemAjuda>(this.dados.origem);
  protected readonly carregado = signal(false);
  protected readonly falhou = signal(false);
  protected readonly titulo = computed(() => SECOES_MANUAL[this.secao()]);
  protected readonly link = computed(() => urlManual(this.secao()));

  constructor() {
    const limite = setTimeout(() => {
      if (!this.carregado()) {
        this.falhou.set(true);
      }
    }, LIMITE_CARREGAR_MS);
    inject(DestroyRef).onDestroy(() => clearTimeout(limite));

  }

  irPara(secao: SecaoManual, origem: OrigemAjuda): void {
    this.origem.set(origem);
    this.secao.set(secao);
    // Seção nova com o modal aberto: rola o mesmo manual, sem abrir outro modal.
    if (this.carregado()) {
      aplicarSecao(this.quadro().nativeElement, secao);
    }
  }

  protected aoCarregar(): void {
    this.carregado.set(true);
    this.falhou.set(false);
    aplicarSecao(this.quadro().nativeElement, this.secao());
    // Depois de clicar no texto o foco fica no iframe e o Esc não chega ao modal (card #118). O manual é da mesma origem,
    // então o Esc é ouvido no documento dele. Cada carregamento traz um documento novo, por isso o ouvinte é posto aqui.
    this.quadro().nativeElement.contentDocument?.addEventListener('keydown', (evento) => {
      if (evento.key === 'Escape' && !this.ref.disableClose) {
        this.ref.close();
      }
    });
  }

  protected verNoManual(): void {
    const secao = this.secao();
    this.ref.close();
    void this.router.navigate(rotaDaSecao(secao));
  }
}
