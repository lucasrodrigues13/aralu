import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MatCardModule } from '@angular/material/card';
import { MatIconModule } from '@angular/material/icon';
import { AuthService } from '../../core/auth.service';
import { Estado } from '../../shared/estado';
import { TIPOS_DE_MODELO } from './tipos-de-modelo';

/** Modelos: uma tela com um atalho para cada tipo de modelo, no lugar dos 9 itens do menu (card #138). */
@Component({
  selector: 'app-modelos',
  imports: [RouterLink, MatCardModule, MatIconModule, Estado],
  template: `
    <mat-card class="cardWithShadow">
      <div class="p-6">
        <mat-card-title role="heading" aria-level="2" class="mb-0">Modelos</mat-card-title>
        <mat-card-subtitle>O que você prepara uma vez e reaproveita em cada evento, proposta e contrato.</mat-card-subtitle>
      </div>
      <mat-card-content class="border-t border-border">
        @if (tipos().length > 0) {
          <ul class="grade-modelos">
            @for (tipo of tipos(); track tipo.rota) {
              <li>
                <a class="cartao-modelo" [routerLink]="tipo.rota">
                  <mat-icon aria-hidden="true">{{ tipo.icone }}</mat-icon>
                  <span class="min-w-0">
                    <span class="block font-semibold text-primary">{{ tipo.rotulo }}</span>
                    <span class="block text-sm text-muted">{{ tipo.descricao }}</span>
                  </span>
                </a>
              </li>
            }
          </ul>
        } @else {
          <app-estado icone="content_copy" titulo="Nenhum modelo liberado para você" texto="Quem define o que cada pessoa vê é o responsável pela conta, em Grupos de acesso." />
        }
      </mat-card-content>
    </mat-card>
  `,
  styles: `
    .grade-modelos { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); gap: 12px; }
    .cartao-modelo { display: flex; gap: 12px; align-items: flex-start; height: 100%; min-height: 48px; padding: 16px; border: 1px solid var(--mat-sys-outline-variant); border-radius: var(--mat-sys-corner-small); color: inherit; text-decoration: none; }
    .cartao-modelo:hover { border-color: var(--mat-sys-primary); background: var(--mat-sys-surface-bright); }
    .cartao-modelo mat-icon { flex: none; font-size: 24px; width: 24px; height: 24px; line-height: 24px; color: var(--mat-sys-surface-container-lowest); }
  `,
})
export class ModelosPage {
  private readonly auth = inject(AuthService);

  /** Só os tipos que a pessoa pode ver (mesma regra que valia para os itens do menu). */
  protected readonly tipos = computed(() => {
    this.auth.permissoes();
    return TIPOS_DE_MODELO.filter((tipo) => !(tipo.soDona && this.auth.ehAssistente()) && !(tipo.modulo && !this.auth.pode(tipo.modulo)));
  });
}
