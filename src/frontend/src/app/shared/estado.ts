import { Component, computed, input } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';

/**
 * Estado vazio, carregando ou de erro de uma lista ou tela, no desenho da marca (docs/marca/regras-de-design.md, 6):
 * ícone de 48px, linha do horizonte, título, uma frase e uma ação, alinhados à esquerda. Sem ícone e sem texto mostra só
 * o título em cinza ("Carregando").
 */
@Component({
  selector: 'app-estado',
  imports: [MatIconModule],
  template: `
    <!-- Um só ng-content: com dois (um por ramo do @if) o Angular projeta o conteúdo só no último. -->
    <div [class]="completo() ? 'estado' : 'py-10'" role="status">
      @if (icone()) {
        <mat-icon class="estado-icone" aria-hidden="true">{{ icone() }}</mat-icon>
      }
      @if (completo()) {
        <hr class="estado-horizonte" aria-hidden="true" />
        <p class="estado-titulo">{{ titulo() }}</p>
      } @else {
        <p class="text-muted m-0">{{ titulo() }}</p>
      }
      @if (texto()) {
        <p class="estado-texto">{{ texto() }}</p>
      }
      <ng-content />
    </div>
  `,
})
export class Estado {
  readonly icone = input<string>();
  readonly titulo = input.required<string>();
  readonly texto = input<string>();
  protected readonly completo = computed(() => !!this.icone() || !!this.texto());
}
