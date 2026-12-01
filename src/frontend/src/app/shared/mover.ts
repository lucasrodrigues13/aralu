import { Component, computed, input, output } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { MatTooltipModule } from '@angular/material/tooltip';

/** Mesmo formato do evento de soltar do CDK, para chamar o método que já reordena a lista. */
export interface Movimento {
  previousIndex: number;
  currentIndex: number;
}

/**
 * Reordenar sem arrastar (WCAG 2.5.7): um botão ao lado da alça que abre "Mover para cima" e "Mover para baixo".
 * Funciona com um toque e pelo teclado. `horizontal` troca os textos para "antes" e "depois" (grade de fotos).
 */
@Component({
  selector: 'app-mover',
  imports: [MatButtonModule, MatIconModule, MatMenuModule, MatTooltipModule],
  host: { class: 'inline-flex flex-none' },
  template: `
    <button mat-icon-button type="button" class="botao-mover" aria-label="Mudar a ordem" matTooltip="Mudar a ordem" [matMenuTriggerFor]="menu" (click)="$event.stopPropagation()">
      <mat-icon>swap_vert</mat-icon>
    </button>
    <mat-menu #menu="matMenu" class="cardWithShadow">
      <button mat-menu-item type="button" [disabled]="indice() === 0" (click)="mover.emit({ previousIndex: indice(), currentIndex: indice() - 1 })">
        <mat-icon>{{ horizontal() ? 'arrow_back' : 'arrow_upward' }}</mat-icon> {{ textos().antes }}
      </button>
      <button mat-menu-item type="button" [disabled]="indice() >= total() - 1" (click)="mover.emit({ previousIndex: indice(), currentIndex: indice() + 1 })">
        <mat-icon>{{ horizontal() ? 'arrow_forward' : 'arrow_downward' }}</mat-icon> {{ textos().depois }}
      </button>
    </mat-menu>
  `,
})
export class Mover {
  readonly indice = input.required<number>();
  readonly total = input.required<number>();
  readonly horizontal = input(false);
  readonly mover = output<Movimento>();

  protected readonly textos = computed(() =>
    this.horizontal() ? { antes: 'Mover para antes', depois: 'Mover para depois' } : { antes: 'Mover para cima', depois: 'Mover para baixo' },
  );
}
