import { Component, ElementRef, computed, inject, signal, viewChild } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, forkJoin, of } from 'rxjs';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { AuthService } from '../core/auth.service';
import { NegocioClient } from '../core/negocio.client';
import { normalizarBusca } from '../pages/fornecedores/busca-servico';
import { FecharModal } from './fechar-modal';
import { MatIconModule } from './icones';

/** Tela do menu que a busca pode abrir. */
export interface TelaDaBusca {
  rotulo: string;
  grupo: string;
  icone: string;
  rota: string;
}

export interface DadosBuscaGlobal {
  telas: TelaDaBusca[];
}

interface Resultado {
  tipo: 'Tela' | 'Evento' | 'Cliente' | 'Fornecedor';
  titulo: string;
  apoio: string;
  icone: string;
  /** Endereço e, para cliente e fornecedor, o nome que a lista de destino já abre filtrada. */
  rota: string[];
  busca?: string;
}

const MAXIMO_POR_GRUPO = 6;

/**
 * Busca global (card #140), aberta pela lupa da barra de topo ou por Ctrl+K: acha telas do menu, eventos, clientes e
 * fornecedores. As listas vêm da API uma vez, ao abrir, e só as que o grupo de acesso da pessoa permite ver; o filtro
 * roda na tela, sem diferenciar maiúsculas e acentos.
 */
@Component({
  selector: 'app-busca-global',
  imports: [MatDialogModule, MatIconModule, FecharModal],
  template: `
    <h2 mat-dialog-title>Busca geral <app-fechar-modal /></h2>
    <mat-dialog-content>
      <div class="caixa">
        <mat-icon aria-hidden="true">search</mat-icon>
        <input
          #campo
          type="search"
          class="entrada"
          role="combobox"
          aria-label="Buscar tela, evento, cliente ou fornecedor"
          aria-controls="resultados-busca"
          aria-autocomplete="list"
          [attr.aria-expanded]="resultados().length > 0"
          [attr.aria-activedescendant]="resultados().length > 0 ? 'resultado-' + ativo() : null"
          placeholder="Ex.: Casamento Ana e Pedro"
          autocomplete="off"
          [value]="termo()"
          (input)="digitar($event)"
          (keydown)="tecla($event)"
        />
      </div>
      <p class="sr-only" role="status">{{ anuncio() }}</p>
      @if (termo().trim().length === 0) {
        <p class="text-sm text-muted mt-4 mb-0">Digite o nome de uma tela, de um evento, de um cliente ou de um fornecedor.</p>
      } @else if (resultados().length === 0) {
        <p class="text-sm text-muted mt-4 mb-0">{{ carregando() ? 'Carregando' : 'Nada encontrado. Confira o nome ou tente outra palavra.' }}</p>
      } @else {
        <ul id="resultados-busca" class="lista" role="listbox" aria-label="Resultados">
          @for (resultado of resultados(); track $index; let i = $index) {
            <li
              role="option"
              class="resultado"
              [id]="'resultado-' + i"
              [class.ativo]="i === ativo()"
              [attr.aria-selected]="i === ativo()"
              (click)="abrir(resultado)"
              (mousemove)="ativo.set(i)"
            >
              <mat-icon aria-hidden="true">{{ resultado.icone }}</mat-icon>
              <span class="min-w-0 flex-1">
                <span class="block font-semibold">{{ resultado.titulo }}</span>
                <span class="block text-sm text-muted">{{ resultado.tipo }}{{ resultado.apoio ? ' · ' + resultado.apoio : '' }}</span>
              </span>
            </li>
          }
        </ul>
      }
    </mat-dialog-content>
  `,
  styles: `
    .caixa { display: flex; align-items: center; gap: 8px; height: 48px; padding: 0 12px; border: 1px solid var(--mat-sys-outline); border-radius: var(--mat-sys-corner-small); }
    .caixa:focus-within { outline: 2px solid var(--cor-foco); outline-offset: 2px; }
    .caixa mat-icon { flex: none; color: var(--mat-sys-surface-container-lowest); }
    .entrada { flex: 1; min-width: 0; height: 100%; border: 0; outline: 0; background: none; color: inherit; font: inherit; font-size: 16px; }
    .lista { list-style: none; margin: 12px 0 0; padding: 0; }
    .resultado { display: flex; align-items: center; gap: 12px; min-height: 48px; padding: 8px 12px; border-radius: var(--mat-sys-corner-small); cursor: pointer; }
    .resultado.ativo { background: var(--mat-sys-primary-fixed-dim); outline: 2px solid var(--cor-foco); outline-offset: -2px; }
    .resultado mat-icon { flex: none; color: var(--mat-sys-surface-container-lowest); }
  `,
})
export class BuscaGlobalDialog {
  private readonly dados = inject<DadosBuscaGlobal>(MAT_DIALOG_DATA);
  private readonly ref = inject(MatDialogRef<BuscaGlobalDialog>);
  private readonly router = inject(Router);
  private readonly auth = inject(AuthService);
  private readonly negocio = inject(NegocioClient);
  private readonly campo = viewChild.required<ElementRef<HTMLInputElement>>('campo');

  protected readonly termo = signal('');
  protected readonly ativo = signal(0);
  protected readonly carregando = signal(true);
  private readonly registros = signal<Resultado[]>([]);

  private readonly telas: Resultado[] = this.dados.telas.map((tela) => ({
    tipo: 'Tela',
    titulo: tela.rotulo,
    apoio: tela.grupo,
    icone: tela.icone,
    rota: [tela.rota],
  }));

  protected readonly resultados = computed(() => {
    const termo = normalizarBusca(this.termo());
    if (!termo) {
      return [];
    }
    const combina = (resultado: Resultado) => normalizarBusca(resultado.titulo).includes(termo);
    const grupos: Resultado['tipo'][] = ['Tela', 'Evento', 'Cliente', 'Fornecedor'];
    const todos = [...this.telas, ...this.registros()].filter(combina);
    return grupos.flatMap((tipo) => todos.filter((resultado) => resultado.tipo === tipo).slice(0, MAXIMO_POR_GRUPO));
  });

  protected readonly anuncio = computed(() => {
    if (!this.termo().trim()) return '';
    const total = this.resultados().length;
    return total === 0 ? 'Nada encontrado' : `${total} ${total === 1 ? 'resultado' : 'resultados'}`;
  });

  constructor() {
    const vazio = <T>() => of([] as T[]);
    forkJoin({
      eventos: this.auth.pode('Eventos') ? this.negocio.eventos({}).pipe(catchError(() => vazio<{ id: string; nome: string; data: string | null; situacao: string }>())) : vazio<{ id: string; nome: string; data: string | null; situacao: string }>(),
      clientes: this.auth.pode('Clientes') ? this.negocio.clientes().pipe(catchError(() => vazio<{ id: string; nome: string; email: string }>())) : vazio<{ id: string; nome: string; email: string }>(),
      fornecedores: this.auth.pode('Fornecedores') ? this.negocio.fornecedores().pipe(catchError(() => vazio<{ id: string; nome: string; servicos: string[] }>())) : vazio<{ id: string; nome: string; servicos: string[] }>(),
    }).subscribe(({ eventos, clientes, fornecedores }) => {
      this.registros.set([
        ...eventos.map((evento): Resultado => ({ tipo: 'Evento', titulo: evento.nome, apoio: dataCurta(evento.data), icone: 'event', rota: ['/eventos', evento.id] })),
        ...clientes.map((cliente): Resultado => ({ tipo: 'Cliente', titulo: cliente.nome, apoio: cliente.email, icone: 'group', rota: ['/clientes'], busca: cliente.nome })),
        ...fornecedores.map((fornecedor): Resultado => ({ tipo: 'Fornecedor', titulo: fornecedor.nome, apoio: fornecedor.servicos.join(', '), icone: 'storefront', rota: ['/fornecedores'], busca: fornecedor.nome })),
      ]);
      this.carregando.set(false);
    });
  }

  protected digitar(evento: Event): void {
    this.termo.set((evento.target as HTMLInputElement).value);
    this.ativo.set(0);
  }

  protected tecla(evento: KeyboardEvent): void {
    const total = this.resultados().length;
    if (evento.key === 'ArrowDown' && total > 0) {
      evento.preventDefault();
      this.ativo.set((this.ativo() + 1) % total);
    } else if (evento.key === 'ArrowUp' && total > 0) {
      evento.preventDefault();
      this.ativo.set((this.ativo() - 1 + total) % total);
    } else if (evento.key === 'Enter' && total > 0) {
      evento.preventDefault();
      this.abrir(this.resultados()[this.ativo()]);
    }
  }

  protected abrir(resultado: Resultado): void {
    this.ref.close();
    void this.router.navigate(resultado.rota, resultado.busca ? { queryParams: { busca: resultado.busca } } : undefined);
  }
}

/** "15/05/2027" a partir de "2027-05-15"; sem data, vazio. */
function dataCurta(iso: string | null): string {
  const partes = (iso ?? '').slice(0, 10).split('-');
  return partes.length === 3 && partes[0] ? `${partes[2]}/${partes[1]}/${partes[0]}` : '';
}
