import { Component, computed, input } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { AvaliacaoSenha, EstadoItem, MotivoFacil, NivelSenha, avaliarSenha } from '../core/senha/avaliar-senha';

const TEXTO_DO_NIVEL: Record<NivelSenha, string> = {
  vazia: '',
  fraca: 'Fraca: ainda não pode ser usada.',
  media: 'Média: pode ser usada.',
  forte: 'Forte.',
};

const ICONE_DO_NIVEL: Record<NivelSenha, { nome: string; classe: string }> = {
  vazia: { nome: '', classe: '' },
  fraca: { nome: 'error', classe: 'text-error' },
  media: { nome: 'check_circle', classe: 'text-warning' },
  forte: { nome: 'verified', classe: 'text-success' },
};

const MOTIVO_FACIL: Record<MotivoFacil, string> = {
  maisUsadas: 'Está entre as senhas mais usadas.',
  palavraComNumeros: 'Palavra comum ou de casamento com números em volta, como aralu2026!.',
  sequencia: 'Sequência de números com poucas letras, como 12345678ab.',
};

/** Partes cheias da barra de 3 partes e a classe de cor de cada nível (SPEC-076 D1). */
const BARRA: Record<NivelSenha, { cheias: number; classe: string }> = {
  vazia: { cheias: 0, classe: '' },
  fraca: { cheias: 1, classe: 'bg-error' },
  media: { cheias: 2, classe: 'bg-warning' },
  forte: { cheias: 3, classe: 'bg-success' },
};

interface ItemDaLegenda {
  chave: string;
  texto: string;
  estado: EstadoItem;
  detalhe: string | null;
}

/**
 * Indicador (fraca, média ou forte) e legenda da senha nova (SPEC-076 D1). A avaliação é local: a senha não sai do
 * navegador. O estado de cada item é dito em palavra ("Cumprido:" ou "Falta:" para o leitor de tela), não só em cor.
 *
 * O campo da senha aponta para a legenda com `aria-describedby="{id}-legenda"` (o `id` padrão é `forca-senha`).
 */
@Component({
  selector: 'app-forca-senha',
  imports: [MatIconModule],
  template: `
    <div class="flex flex-col gap-2 mt-3" [id]="id() + '-legenda'">
      <div class="flex items-center gap-3 min-h-5">
        <div class="grid grid-cols-3 gap-1 w-24 shrink-0" aria-hidden="true">
          @for (parte of partes(); track $index) {
            <div class="h-1 rounded" [class]="parte"></div>
          }
        </div>
        @if (nivel() !== 'vazia') {
          <mat-icon class="icone-nivel shrink-0" [class]="icone().classe" aria-hidden="true">{{ icone().nome }}</mat-icon>
        }
        <!-- Só o texto do nível é uma região viva, e ele só muda quando o nível muda (não a cada tecla). -->
        <span class="text-sm font-semibold" aria-live="polite">{{ textoDoNivel() }}</span>
      </div>
      <ul class="list-none m-0 p-0 flex flex-col gap-1">
        @for (item of itens(); track item.chave) {
          <li>
            <div class="flex items-center gap-2 text-sm" [class.text-muted]="item.estado === 'neutro'">
              @switch (item.estado) {
                @case ('ok') { <mat-icon class="icone-item text-success" aria-hidden="true">check_circle</mat-icon> }
                @case ('falta') { <mat-icon class="icone-item text-error" aria-hidden="true">cancel</mat-icon> }
                @default { <mat-icon class="icone-item" aria-hidden="true">radio_button_unchecked</mat-icon> }
              }
              <span>
                @if (item.estado === 'ok') { <span class="sr-only">Cumprido: </span> }
                @if (item.estado === 'falta') { <span class="sr-only">Falta: </span> }
                {{ item.texto }}
              </span>
            </div>
            @if (item.detalhe) {
              <p class="text-xs text-muted m-0 ml-6">{{ item.detalhe }}</p>
            }
          </li>
        }
      </ul>
      <p class="text-xs text-muted m-0">Dica: junte três ou mais palavras, como ceu-de-junho-42.</p>
    </div>
  `,
  styles: `
    .icone-nivel { width: 20px; height: 20px; font-size: 20px; }
    .icone-item { width: 16px; height: 16px; font-size: 16px; flex-shrink: 0; }
  `,
})
export class ForcaSenha {
  readonly senha = input.required<string>();
  /** E-mail da conta, quando a tela o conhece: liga o item "Diferente do seu e-mail". */
  readonly email = input<string | null>(null);
  readonly id = input('forca-senha');

  private readonly avaliacao = computed<AvaliacaoSenha>(() => avaliarSenha(this.senha(), this.email()));
  protected readonly nivel = computed(() => this.avaliacao().nivel);
  protected readonly textoDoNivel = computed(() => TEXTO_DO_NIVEL[this.nivel()]);
  protected readonly icone = computed(() => ICONE_DO_NIVEL[this.nivel()]);
  protected readonly partes = computed(() => {
    const { cheias, classe } = BARRA[this.nivel()];
    return [0, 1, 2].map((indice) => (indice < cheias ? classe : 'bg-border'));
  });

  protected readonly itens = computed<ItemDaLegenda[]>(() => {
    const { itens, faltam, motivoFacil } = this.avaliacao();
    const lista: ItemDaLegenda[] = [
      {
        chave: 'tamanho',
        texto: itens.tamanho === 'falta' ? `Pelo menos 10 caracteres (faltam ${faltam})` : 'Pelo menos 10 caracteres',
        estado: itens.tamanho,
        detalhe: null,
      },
      { chave: 'minuscula', texto: 'Pelo menos uma letra minúscula', estado: itens.minuscula, detalhe: null },
      { chave: 'letras', texto: 'Letras, não só números e símbolos', estado: itens.letras, detalhe: null },
    ];
    if (this.email()?.trim()) {
      lista.push({ chave: 'email', texto: 'Diferente do seu e-mail', estado: itens.email, detalhe: null });
    }
    lista.push({
      chave: 'facil',
      texto: 'Não ser fácil de adivinhar',
      estado: itens.facil,
      detalhe: itens.facil === 'falta' && motivoFacil ? MOTIVO_FACIL[motivoFacil] : null,
    });
    return lista;
  });
}
