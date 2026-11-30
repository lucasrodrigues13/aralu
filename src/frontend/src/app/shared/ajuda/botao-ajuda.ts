import { Component, computed, inject, input } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { AjudaService, type OrigemAjuda } from './painel-ajuda.dialog';
import type { SecaoManual } from './secoes-manual';

/**
 * Botão (?) da ajuda contextual (SPEC-081). `secao` é obrigatória e do tipo `SecaoManual`: id fora da lista não compila.
 * Na topbar da casca ("Ajuda desta tela") e no título dos modais, ao lado do X ("Ajuda", `origem="modal"`).
 */
@Component({
  selector: 'app-botao-ajuda',
  host: { class: 'contents' },
  imports: [MatButtonModule, MatIconModule, MatTooltipModule],
  template: `
    <button mat-icon-button type="button" class="flex justify-center" [attr.aria-label]="rotulo()" [matTooltip]="rotulo()" (click)="abrir()">
      <mat-icon>help</mat-icon>
    </button>
  `,
})
export class BotaoAjuda {
  readonly secao = input.required<SecaoManual>();
  readonly origem = input<OrigemAjuda>('tela');

  private readonly ajuda = inject(AjudaService);
  /** Mesmo texto no rótulo e no tooltip (design-system §7). */
  protected readonly rotulo = computed(() => (this.origem() === 'modal' ? 'Ajuda' : 'Ajuda desta tela'));

  protected abrir(): void {
    this.ajuda.abrir(this.secao(), this.origem());
  }
}
