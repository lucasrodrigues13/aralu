import { CurrencyPipe } from '@angular/common';
import { Component, computed, DestroyRef, inject, input, OnInit, output, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialog, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { AuthService } from '../../core/auth.service';
import { mensagemDeErro } from '../../core/mensagem-erro';
import { ModeloGlobalResumo, ModelosGlobaisClient, TIPOS_GLOBAIS, TipoModeloGlobal } from '../../core/modelos-globais.client';
import type { Briefing, Cronograma, Inspiracao, MensagemModelo, Modelo, ModeloOrcamentoFunil, ModeloServicoFunil, Roteiro } from '../../core/negocio.client';
import { ToastService } from '../../core/toast.service';
import { DIALOG_LARGO } from '../../shared/dialog';
import { ehHtml } from '../../shared/editor-rico';
import { Estado } from '../../shared/estado';
import { FecharModal } from '../../shared/fechar-modal';
import { GdHoraPipe } from '../../shared/gd-hora.pipe';
import { MatIconModule } from '../../shared/icones';
import { exibirPrazoRelativo } from '../../shared/prazo-modelo';

interface ContratoGlobal {
  nome: string;
  texto: string;
  formato: string;
  wordNome: string | null;
}

interface DadosVer {
  modelo: ModeloGlobalResumo;
  podeCopiar: boolean;
}

interface FotoGlobal {
  url: string;
  imagem: boolean;
}

/** Leitura de um modelo global (SPEC-084): mostra o conteúdo, sem nenhum campo de edição. */
@Component({
  selector: 'app-modelo-global-dialog',
  imports: [FecharModal, MatDialogModule, MatButtonModule, MatIconModule, Estado, CurrencyPipe, GdHoraPipe],
  template: `
    <h2 mat-dialog-title>{{ dados.modelo.nome }} <app-fechar-modal /></h2>
    <mat-dialog-content>
      <p class="text-sm text-muted mb-4">
        Modelo Aralu, só para leitura.
        @if (dados.podeCopiar) { Para usar e editar, copie para a sua conta. }
      </p>
      @if (dados.modelo.descricao) { <p class="text-sm mb-4">{{ dados.modelo.descricao }}</p> }

      @if (erro()) {
        <app-estado titulo="Não foi possível abrir o modelo" [texto]="erro()!" />
      } @else if (!conteudo()) {
        <app-estado titulo="Carregando" />
      } @else {
        @switch (dados.modelo.tipo) {
          @case ('evento') {
            @if (evento(); as m) {
              @if (m.servicos.length) {
                <h3 class="font-semibold mb-2">Serviços</h3>
                <ul class="list-disc ps-5 mb-4 text-sm">
                  @for (servico of m.servicos; track servico.id) { <li>{{ servico.nome }}</li> }
                </ul>
              }
              @if (m.etapas?.length) {
                <h3 class="font-semibold mb-2">Etapas</h3>
                <ul class="list-disc ps-5 mb-4 text-sm">
                  @for (etapa of m.etapas; track etapa.id) { <li>{{ etapa.nome }}</li> }
                </ul>
              }
              <h3 class="font-semibold mb-2">Tarefas</h3>
              @if (m.tarefas.length) {
                <table class="tabela">
                  <thead><tr><th scope="col">Tarefa</th><th scope="col">Prazo</th></tr></thead>
                  <tbody>
                    @for (tarefa of m.tarefas; track tarefa.id) {
                      <tr>
                        <td>
                          {{ tarefa.titulo }}
                          @if (tarefa.descricao) { <span class="block text-xs text-muted">{{ tarefa.descricao }}</span> }
                        </td>
                        <td class="whitespace-nowrap">{{ prazo(tarefa.prazoRelativo) }}</td>
                      </tr>
                    }
                  </tbody>
                </table>
              } @else {
                <p class="text-sm text-muted">Sem tarefas.</p>
              }
            }
          }
          @case ('briefing') {
            @if (briefing(); as m) {
              @for (secao of m.secoes; track secao.id) {
                <h3 class="font-semibold mb-1">{{ secao.titulo }}</h3>
                @if (secao.descricao) { <p class="text-sm text-muted mb-1">{{ secao.descricao }}</p> }
                <ol class="list-decimal ps-5 mb-4 text-sm">
                  @for (pergunta of secao.perguntas; track pergunta.id) { <li>{{ pergunta.enunciado }}</li> }
                </ol>
              }
            }
          }
          @case ('roteiro') {
            @if (roteiro(); as m) {
              @for (secao of m.secoes; track secao.id) {
                <h3 class="font-semibold mb-1">
                  @if (secao.horario) { <span class="text-muted">{{ secao.horario | gdHora }}</span> }
                  {{ secao.titulo }}
                </h3>
                @if (secao.musica) { <p class="text-sm text-muted mb-1">Música: {{ secao.musica }}</p> }
                <ul class="list-disc ps-5 mb-4 text-sm">
                  @for (item of secao.itens; track item.id) { <li>{{ item.texto }}</li> }
                </ul>
              }
            }
          }
          @case ('cronograma') {
            @if (cronograma(); as m) {
              @if (m.descricao) { <p class="text-sm mb-3">{{ m.descricao }}</p> }
              <table class="tabela">
                <thead><tr><th scope="col">Hora</th><th scope="col">Momento</th><th scope="col">Responsável</th></tr></thead>
                <tbody>
                  @for (item of m.itens; track item.id) {
                    <tr>
                      <td class="whitespace-nowrap">{{ item.hora | gdHora }}</td>
                      <td>
                        {{ item.rotulo }}
                        @if (item.descricao) { <span class="block text-xs text-muted">{{ item.descricao }}</span> }
                        @if (item.recadoFornecedores) { <span class="block text-xs text-muted">Recado aos fornecedores: {{ item.recadoFornecedores }}</span> }
                      </td>
                      <td>{{ item.responsavel }}</td>
                    </tr>
                  }
                </tbody>
              </table>
            }
          }
          @case ('inspiracao') {
            @if (inspiracao(); as m) {
              <div class="grid grid-cols-2 sm:grid-cols-3 gap-3">
                @for (item of m.itens; track item.id) {
                  @if (item.arquivoId) {
                    @if (fotos()[item.arquivoId]; as foto) {
                      @if (foto.imagem) {
                        <img class="w-full h-40 object-cover rounded-lg border border-border" [src]="foto.url" alt="Foto de inspiração" />
                      } @else {
                        <a class="flex items-center justify-center h-40 rounded-lg border border-border text-sm" [href]="foto.url" target="_blank" rel="noopener noreferrer">Abrir arquivo</a>
                      }
                    } @else {
                      <div class="h-40 rounded-lg border border-border"></div>
                    }
                  } @else if (item.url) {
                    <a class="flex items-center justify-center h-40 rounded-lg border border-border text-sm p-3 break-all" [href]="item.url" target="_blank" rel="noopener noreferrer">{{ item.url }}</a>
                  }
                }
              </div>
            }
          }
          @case ('servico-funil') {
            @if (servico(); as m) {
              @if (m.valor !== null) { <p class="font-semibold mb-2">{{ m.valor | currency: 'BRL' }}</p> }
              <p class="text-sm whitespace-pre-wrap">{{ m.descricao || 'Sem descrição.' }}</p>
            }
          }
          @default {
            @if (texto(); as m) {
              @if (m.word) { <p class="text-sm text-muted mb-3">Modelo em documento Word ({{ m.word }}). Abaixo, o texto do documento.</p> }
              @if (m.html) {
                <div class="text-sm" [innerHTML]="m.texto"></div>
              } @else {
                <p class="text-sm whitespace-pre-wrap">{{ m.texto }}</p>
              }
            }
          }
        }
      }
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button mat-stroked-button type="button" mat-dialog-close>Fechar</button>
      @if (dados.podeCopiar) {
        <button mat-flat-button type="button" (click)="ref.close(true)"><mat-icon>content_copy</mat-icon> Usar este modelo</button>
      }
    </mat-dialog-actions>
  `,
})
export class ModeloGlobalDialog implements OnInit {
  protected readonly dados = inject<DadosVer>(MAT_DIALOG_DATA);
  protected readonly ref = inject(MatDialogRef<ModeloGlobalDialog, boolean>);
  private readonly globais = inject(ModelosGlobaisClient);
  protected readonly conteudo = signal<unknown>(null);
  protected readonly erro = signal<string | null>(null);
  protected readonly fotos = signal<Record<string, FotoGlobal>>({});

  protected readonly evento = computed(() => this.conteudo() as Modelo);
  protected readonly briefing = computed(() => this.conteudo() as Briefing);
  protected readonly roteiro = computed(() => this.conteudo() as Roteiro);
  protected readonly cronograma = computed(() => this.conteudo() as Cronograma);
  protected readonly inspiracao = computed(() => this.conteudo() as Inspiracao);
  protected readonly servico = computed(() => this.conteudo() as ModeloServicoFunil);
  /** Contrato, mensagem e orçamento: um texto, com ou sem formatação. */
  protected readonly texto = computed(() => {
    const modelo = this.conteudo() as ContratoGlobal | MensagemModelo | ModeloOrcamentoFunil;
    const texto = modelo.texto ?? '';
    const word = 'formato' in modelo && modelo.formato === 'word' ? (modelo.wordNome ?? 'documento') : null;
    return { texto, html: !word && ehHtml(texto), word };
  });

  constructor() {
    inject(DestroyRef).onDestroy(() => Object.values(this.fotos()).forEach((foto) => URL.revokeObjectURL(foto.url)));
  }

  ngOnInit(): void {
    const { tipo, id } = this.dados.modelo;
    this.globais.ler<unknown>(tipo, id).subscribe({
      next: (conteudo) => {
        this.conteudo.set(conteudo);
        if (tipo === 'inspiracao') {
          this.carregarFotos(conteudo as Inspiracao);
        }
      },
      error: (erro: unknown) => this.erro.set(mensagemDeErro(erro)),
    });
  }

  protected prazo(dias: number | null): string {
    return exibirPrazoRelativo(dias);
  }

  private carregarFotos(modelo: Inspiracao): void {
    const { tipo, id } = this.dados.modelo;
    for (const item of modelo.itens) {
      const arquivoId = item.arquivoId;
      if (!arquivoId) {
        continue;
      }

      this.globais.arquivo(tipo, id, arquivoId).subscribe({
        next: (blob) => this.fotos.update((atual) => ({ ...atual, [arquivoId]: { url: URL.createObjectURL(blob), imagem: blob.type.startsWith('image/') } })),
        error: () => undefined,
      });
    }
  }
}

/**
 * Acervo "Modelos Aralu" de um tipo (SPEC-084), no topo da tela de modelos daquele tipo. Some quando não há modelo
 * publicado. Com o Admin editando a conta vitrine, dá lugar ao aviso de que ali se editam os modelos globais.
 */
@Component({
  selector: 'app-modelos-globais',
  imports: [MatButtonModule, MatIconModule],
  template: `
    @if (naVitrine()) {
      <p class="mb-4 rounded-lg border border-border p-3 text-sm" role="note">
        <strong>Você está editando os modelos globais da plataforma.</strong>
        O que for salvo aqui só aparece para as assinantes depois de publicado em Administração → Modelos globais.
      </p>
    } @else if (lista().length) {
      <section class="mb-6 rounded-lg border border-border p-4" aria-labelledby="titulo-modelos-aralu">
        <h3 id="titulo-modelos-aralu" class="font-semibold">Modelos Aralu</h3>
        <p class="text-sm text-muted mb-3">
          Modelos prontos da plataforma.
          @if (podeCopiar()) { Copie para a sua conta e edite à vontade: o original não muda. }
        </p>
        <ul class="divide-y divide-border">
          @for (modelo of lista(); track modelo.id) {
            <li class="flex flex-wrap items-center justify-between gap-3 py-2">
              <div class="min-w-0">
                <button type="button" class="link-nome" (click)="ver(modelo)">{{ modelo.nome }}</button>
                @if (modelo.descricao) { <span class="block text-xs text-muted">{{ modelo.descricao }}</span> }
              </div>
              <div class="flex gap-2">
                <button mat-stroked-button type="button" (click)="ver(modelo)"><mat-icon>visibility</mat-icon> Ver</button>
                @if (podeCopiar()) {
                  <button mat-flat-button type="button" [disabled]="copiando() === modelo.id" (click)="usar(modelo)">
                    <mat-icon>content_copy</mat-icon> Usar este modelo
                  </button>
                }
              </div>
            </li>
          }
        </ul>
      </section>
    }
  `,
})
export class ModelosGlobais implements OnInit {
  readonly tipo = input.required<TipoModeloGlobal>();
  /** O modelo foi copiado para a conta: a tela recarrega a lista dela. */
  readonly clonado = output<void>();

  private readonly globais = inject(ModelosGlobaisClient);
  private readonly auth = inject(AuthService);
  private readonly dialog = inject(MatDialog);
  private readonly toast = inject(ToastService);
  protected readonly lista = signal<ModeloGlobalResumo[]>([]);
  protected readonly copiando = signal<string | null>(null);

  protected readonly naVitrine = computed(() => this.auth.ehAdmin() && !!this.auth.contaSelecionada()?.vitrine);
  protected readonly podeCopiar = computed(() => {
    const modulo = TIPOS_GLOBAIS.find((item) => item.tipo === this.tipo())?.modulo;
    return modulo ? this.auth.pode(modulo, 'Editar') : !this.auth.ehAssistente();
  });

  ngOnInit(): void {
    if (this.naVitrine()) {
      return;
    }

    // Sem o acervo a tela segue igual: erro aqui não vira aviso para quem só veio ver os próprios modelos.
    this.globais.listar(this.tipo()).subscribe({
      next: (lista) => this.lista.set(lista),
      error: () => undefined,
    });
  }

  protected ver(modelo: ModeloGlobalResumo): void {
    this.dialog
      .open(ModeloGlobalDialog, { ...DIALOG_LARGO, data: { modelo, podeCopiar: this.podeCopiar() } satisfies DadosVer })
      .afterClosed()
      .subscribe((usar) => usar && this.usar(modelo));
  }

  protected usar(modelo: ModeloGlobalResumo): void {
    if (this.copiando()) {
      return;
    }

    this.copiando.set(modelo.id);
    this.globais.clonar(modelo.tipo, modelo.id).subscribe({
      next: () => {
        this.copiando.set(null);
        this.toast.sucesso('Modelo copiado para a sua conta. Você pode editar à vontade.');
        this.clonado.emit();
      },
      error: (erro: unknown) => {
        this.copiando.set(null);
        this.toast.erro(mensagemDeErro(erro));
      },
    });
  }
}
