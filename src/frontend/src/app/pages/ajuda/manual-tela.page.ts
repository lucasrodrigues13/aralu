import { Component, computed, effect, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, ParamMap, Router, RouterLink } from '@angular/router';
import { map, of, switchMap } from 'rxjs';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatIconModule } from '../../shared/icones';
import { TituloTela } from '../../core/titulo-tela';
import { Estado } from '../../shared/estado';
import { ManualConteudo, ehAncoraDaHistoria, grupoPorId, rotaDaSecao } from '../../shared/ajuda/manual-conteudo';
import { SECOES_MANUAL, ehSecaoManual, type SecaoManual } from '../../shared/ajuda/secoes-manual';

/** Tela pedida na URL, só se existir na lista oficial e for da área pedida. */
function idDaTela(parametros: ParamMap): SecaoManual | null {
  const id = parametros.get('tela');
  const grupo = grupoPorId(parametros.get('grupo'));
  return ehSecaoManual(id) && grupo?.telas.includes(id) ? id : null;
}

/**
 * Manual de Uso › área › tela: a seção do manual de uma tela, numa página só dela. Mostra o que é, para que serve, o que
 * dá para fazer, um exemplo de como usar e um de como não usar. O conteúdo vem do mesmo `index.html` do PDF.
 */
@Component({
  selector: 'app-manual-tela',
  imports: [RouterLink, MatButtonModule, MatCardModule, MatIconModule, Estado],
  template: `
    @if (grupo(); as g) {
      <nav class="mb-4" aria-label="Caminho no manual">
        <a mat-button [routerLink]="['/ajuda', g.id]"><mat-icon aria-hidden="true">arrow_back</mat-icon> {{ g.titulo }}</a>
      </nav>
    }
    <mat-card class="cardWithShadow">
      <mat-card-content>
        @if (tela(); as t) {
          <article class="manual-conteudo" [innerHTML]="t.html" (click)="aoClicar($event)"></article>
        } @else if (carregou()) {
          <app-estado icone="menu_book" titulo="Esta página do manual não existe" texto="Volte ao começo do manual e escolha a tela pela área.">
            <a mat-flat-button routerLink="/ajuda">Abrir o começo do manual</a>
          </app-estado>
        } @else {
          <app-estado titulo="Carregando" />
        }
      </mat-card-content>
    </mat-card>
    @if (tela() && grupo()) {
      <nav class="flex flex-wrap justify-between gap-3" aria-label="Outras telas desta área">
        @if (anterior(); as a) {
          <a mat-stroked-button [routerLink]="rota(a)"><mat-icon aria-hidden="true">chevron_left</mat-icon> {{ titulo(a) }}</a>
        } @else {
          <span></span>
        }
        @if (proxima(); as p) {
          <a mat-stroked-button [routerLink]="rota(p)">{{ titulo(p) }} <mat-icon iconPositionEnd aria-hidden="true">chevron_right</mat-icon></a>
        }
      </nav>
    }
  `,
})
export class ManualTelaPage {
  private readonly rotaAtual = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly conteudo = inject(ManualConteudo);
  private readonly tituloTela = inject(TituloTela);

  private readonly parametros = toSignal(this.rotaAtual.paramMap, { requireSync: true });
  protected readonly grupo = computed(() => grupoPorId(this.parametros().get('grupo')));
  private readonly idTela = computed<SecaoManual | null>(() => idDaTela(this.parametros()));

  private readonly carga = toSignal(
    this.rotaAtual.paramMap.pipe(
      map((parametros) => idDaTela(parametros)),
      switchMap((id) => (id ? this.conteudo.tela(id).pipe(map((tela) => ({ tela, pronto: true }))) : of({ tela: undefined, pronto: true }))),
    ),
    { initialValue: { tela: undefined, pronto: false } },
  );
  protected readonly tela = computed(() => this.carga().tela);
  protected readonly carregou = computed(() => this.carga().pronto);

  protected readonly anterior = computed(() => this.vizinha(-1));
  protected readonly proxima = computed(() => this.vizinha(1));

  constructor() {
    // Tela que mudou de área (SPEC-082: Relatórios saiu de Funil de Vendas): o endereço antigo leva para a área certa.
    effect(() => {
      const id = this.parametros().get('tela');
      if (!ehSecaoManual(id) || id.startsWith('guia-')) return;
      const certa = rotaDaSecao(id);
      if (certa.length === 3 && certa[1] !== this.parametros().get('grupo')) {
        void this.router.navigate(certa, { replaceUrl: true });
      }
    });

    // O nome da tela vira o título da página (h1 na barra de topo e aba do navegador).
    effect(() => {
      const tela = this.tela();
      if (tela) {
        this.tituloTela.definirDetalhe(tela.titulo);
      }
    });
  }

  protected rota(id: SecaoManual): string[] {
    return rotaDaSecao(id);
  }

  protected titulo(id: SecaoManual): string {
    return SECOES_MANUAL[id];
  }

  /** Links do manual (`href="#..."`): outra tela abre a página dela; capítulo da história abre a história naquele ponto. */
  protected aoClicar(evento: MouseEvent): void {
    const link = (evento.target as HTMLElement | null)?.closest('a');
    const destino = link?.getAttribute('href') ?? '';
    if (!link || !destino.startsWith('#')) {
      return;
    }
    evento.preventDefault();
    const id = destino.slice(1);
    if (ehSecaoManual(id)) {
      void this.router.navigate(rotaDaSecao(id));
    } else if (ehAncoraDaHistoria(id)) {
      void this.router.navigate(['/ajuda', 'historia'], { queryParams: { capitulo: id } });
    }
  }

  private vizinha(passo: number): SecaoManual | null {
    const grupo = this.grupo();
    const id = this.idTela();
    if (!grupo || !id) {
      return null;
    }
    return grupo.telas[grupo.telas.indexOf(id) + passo] ?? null;
  }
}
