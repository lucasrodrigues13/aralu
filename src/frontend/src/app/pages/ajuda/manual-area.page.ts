import { Component, computed, effect, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { map, of, switchMap } from 'rxjs';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatIconModule } from '@angular/material/icon';
import { TituloTela } from '../../core/titulo-tela';
import { Estado } from '../../shared/estado';
import { ManualConteudo, grupoPorId, rotaDaSecao } from '../../shared/ajuda/manual-conteudo';
import type { SecaoManual } from '../../shared/ajuda/secoes-manual';

/** Manual de Uso › área: as telas de um grupo do menu, cada uma com a frase de para que serve e o link da página dela. */
@Component({
  selector: 'app-manual-area',
  imports: [RouterLink, MatButtonModule, MatCardModule, MatIconModule, Estado],
  template: `
    @if (grupo(); as g) {
      <mat-card class="cardWithShadow">
        <div class="p-6">
          <mat-card-title role="heading" aria-level="2" class="mb-0">Telas de {{ g.titulo }}</mat-card-title>
          <mat-card-subtitle>Escolha a tela para ver o que ela é, para que serve, como usar e como não usar.</mat-card-subtitle>
        </div>
        <mat-card-content class="border-t border-border">
          @if (telas(); as lista) {
            <ul class="manual-lista">
              @for (tela of lista; track tela.id) {
                <li>
                  <a class="link-nome" [routerLink]="rota(tela.id)">{{ tela.titulo }}</a>
                  <span class="block text-sm text-muted">{{ tela.resumo }}</span>
                </li>
              }
            </ul>
          } @else {
            <app-estado titulo="Carregando" />
          }
        </mat-card-content>
      </mat-card>
    } @else {
      <mat-card class="cardWithShadow">
        <mat-card-content>
          <app-estado icone="menu_book" titulo="Esta área do manual não existe" texto="Volte ao começo do manual e escolha a área pelo menu.">
            <a mat-flat-button routerLink="/ajuda">Abrir o começo do manual</a>
          </app-estado>
        </mat-card-content>
      </mat-card>
    }
  `,
})
export class ManualAreaPage {
  private readonly rotaAtual = inject(ActivatedRoute);
  private readonly conteudo = inject(ManualConteudo);
  private readonly tituloTela = inject(TituloTela);

  private readonly parametros = toSignal(this.rotaAtual.paramMap, { requireSync: true });
  protected readonly grupo = computed(() => grupoPorId(this.parametros().get('grupo')));
  protected readonly telas = toSignal(
    this.rotaAtual.paramMap.pipe(
      map((parametros) => grupoPorId(parametros.get('grupo'))),
      switchMap((grupo) => (grupo ? this.conteudo.telasDoGrupo(grupo) : of([]))),
    ),
  );

  constructor() {
    effect(() => {
      const grupo = this.grupo();
      if (grupo) {
        this.tituloTela.definirDetalhe(grupo.titulo);
      }
    });
  }

  protected rota(id: SecaoManual): string[] {
    return rotaDaSecao(id);
  }
}
