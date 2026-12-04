import { Component, computed, inject, OnInit, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { MatAutocompleteModule, MatAutocompleteSelectedEvent } from '@angular/material/autocomplete';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatCardModule } from '@angular/material/card';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatDialog } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatTooltipModule } from '@angular/material/tooltip';
import { mensagemDeErro } from '../../core/mensagem-erro';
import { EventoResumo, NegocioClient } from '../../core/negocio.client';
import { PublicoRelatorio, RelatoriosClient, RelatorioTarefas } from '../../core/relatorios.client';
import { ToastService } from '../../core/toast.service';
import { CampoDataComponent } from '../../shared/campo-data';
import { copiarTexto } from '../../shared/copiar-texto';
import { deDataParaIso, deIsoParaData, hojeEmBrasilia } from '../../shared/data';
import { DIALOG } from '../../shared/dialog';
import { Estado } from '../../shared/estado';
import { MatIconModule } from '../../shared/icones';
import { normalizarBusca } from '../fornecedores/busca-servico';
import { EnviarRelatorioDialog } from './enviar-relatorio.dialog';
import { FolhaRelatorioComponent } from './folha-relatorio.component';
import {
  deslocar,
  mesDe,
  nomeDoArquivo,
  OpcoesRelatorio,
  Periodo,
  rotuloPeriodo,
  semanaDe,
  textoWhatsApp,
  TipoPeriodo,
} from './relatorio-tarefas';

/** Valor do campo de evento para "Todos os eventos (uso interno)". */
const TODOS = 'todos';

/**
 * Relatório de tarefas (SPEC-082 §12.5): escolhe evento, período e para quem; a prévia é a mesma folha do PDF.
 * Daqui sai o envio para a cliente (e-mail e WhatsApp), o texto do WhatsApp, o PDF e a planilha.
 */
@Component({
  selector: 'app-relatorio-tarefas',
  imports: [
    CampoDataComponent,
    Estado,
    FolhaRelatorioComponent,
    FormsModule,
    MatAutocompleteModule,
    MatButtonModule,
    MatButtonToggleModule,
    MatCardModule,
    MatCheckboxModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatTooltipModule,
  ],
  template: `
    <div class="flex flex-col gap-6">
      <mat-card class="cardWithShadow mb-0!">
        <div class="p-6 flex flex-wrap items-center justify-between gap-4">
          <div>
            <mat-card-title role="heading" aria-level="2" class="mb-0">Relatório de tarefas</mat-card-title>
            <mat-card-subtitle>Andamento do evento para mandar à cliente, ou de todos os eventos para a equipe.</mat-card-subtitle>
          </div>
          <div class="acoes flex flex-wrap gap-2">
            @if (podeEnviar()) {
              <button mat-flat-button type="button" (click)="enviarParaCliente()"><mat-icon>send</mat-icon> Enviar para a cliente</button>
            }
            <button mat-stroked-button type="button" [disabled]="!relatorio()" (click)="copiarWhatsApp()"><mat-icon>chat</mat-icon> Copiar para WhatsApp</button>
            <button mat-stroked-button type="button" [disabled]="!relatorio()" (click)="salvarPdf()"><mat-icon>picture_as_pdf</mat-icon> Salvar em PDF</button>
            <button mat-stroked-button type="button" [disabled]="!relatorio()" (click)="exportar()"><mat-icon>download</mat-icon> Exportar planilha</button>
          </div>
        </div>
        <mat-card-content class="border-t border-border">
          <div class="filtros grid gap-x-6 gap-y-4">
            <div class="campo-evento">
              <mat-label class="font-semibold mb-2 block">Evento</mat-label>
              <mat-form-field appearance="outline" class="w-full">
                <mat-icon matIconPrefix>search</mat-icon>
                <input matInput aria-label="Evento" placeholder="Busque pelo nome do evento" [matAutocomplete]="autoEvento"
                  [ngModel]="textoEvento()" (ngModelChange)="buscar($event)" />
                <mat-autocomplete #autoEvento="matAutocomplete" (optionSelected)="escolherEvento($event)">
                  @for (evento of eventosFiltrados(); track evento.id) {
                    <mat-option [value]="evento.id">{{ evento.nome }}</mat-option>
                  } @empty {
                    <mat-option disabled>Nenhum evento encontrado</mat-option>
                  }
                  <mat-option [value]="todos">Todos os eventos (uso interno)</mat-option>
                </mat-autocomplete>
              </mat-form-field>
            </div>

            <div>
              <span class="font-semibold mb-2 block" id="rotulo-publico">Para quem</span>
              <mat-button-toggle-group aria-labelledby="rotulo-publico" [value]="publico()" (change)="mudarPublico($event.value)">
                <mat-button-toggle value="Cliente" [disabled]="eventoId() === todos">Para a cliente</mat-button-toggle>
                <mat-button-toggle value="Interno">Uso interno</mat-button-toggle>
              </mat-button-toggle-group>
            </div>

            <div class="campo-periodo">
              <span class="font-semibold mb-2 block" id="rotulo-periodo">Período</span>
              <div class="flex flex-wrap items-center gap-2">
                <mat-button-toggle-group aria-labelledby="rotulo-periodo" [value]="tipoPeriodo()" (change)="mudarTipoPeriodo($event.value)">
                  <mat-button-toggle value="semana">Semana</mat-button-toggle>
                  <mat-button-toggle value="mes">Mês</mat-button-toggle>
                  <mat-button-toggle value="evento">Evento inteiro</mat-button-toggle>
                  <mat-button-toggle value="personalizado">Personalizado</mat-button-toggle>
                </mat-button-toggle-group>
                @if (tipoPeriodo() === 'semana' || tipoPeriodo() === 'mes') {
                  <span class="flex items-center">
                    <button mat-icon-button type="button" (click)="andar(-1)" [attr.aria-label]="tipoPeriodo() === 'semana' ? 'Semana anterior' : 'Mês anterior'" [matTooltip]="tipoPeriodo() === 'semana' ? 'Semana anterior' : 'Mês anterior'"><mat-icon>chevron_left</mat-icon></button>
                    <span class="rotulo-periodo text-sm font-semibold" aria-live="polite">{{ rotulo() }}</span>
                    <button mat-icon-button type="button" (click)="andar(1)" [attr.aria-label]="tipoPeriodo() === 'semana' ? 'Semana seguinte' : 'Mês seguinte'" [matTooltip]="tipoPeriodo() === 'semana' ? 'Semana seguinte' : 'Mês seguinte'"><mat-icon>chevron_right</mat-icon></button>
                  </span>
                }
              </div>
              @if (tipoPeriodo() === 'personalizado') {
                <div class="flex flex-wrap items-end gap-4 mt-3">
                  <app-campo-data class="w-full sm:w-40" rotulo="Início" [ngModel]="dataInicio()" (ngModelChange)="mudarData('inicio', $event)" />
                  <app-campo-data class="w-full sm:w-40" rotulo="Fim" [ngModel]="dataFim()" (ngModelChange)="mudarData('fim', $event)" />
                </div>
              }
            </div>

            <div>
              <span class="font-semibold mb-2 block">Mostrar</span>
              <div class="flex flex-wrap gap-x-4">
                <mat-checkbox [ngModel]="opcoes().incluirAtrasadas" (ngModelChange)="mudarOpcao('incluirAtrasadas', $event)">Em atraso</mat-checkbox>
                <mat-checkbox [ngModel]="opcoes().incluirDescricao" (ngModelChange)="mudarOpcao('incluirDescricao', $event)">Descrição</mat-checkbox>
                <mat-checkbox [ngModel]="opcoes().incluirLista" (ngModelChange)="mudarOpcao('incluirLista', $event)">Lista completa</mat-checkbox>
              </div>
            </div>
          </div>
        </mat-card-content>
      </mat-card>

      <mat-card class="cardWithShadow mb-0! previa">
        <mat-card-content>
          @if (!eventoId()) {
            <app-estado icone="checklist" titulo="Escolha um evento" texto="O relatório mostra o andamento das tarefas do evento no período. Para ver todos os eventos, escolha &quot;Todos os eventos (uso interno)&quot;." />
          } @else if (relatorio(); as atual) {
            <app-folha-relatorio [relatorio]="atual" [opcoes]="opcoes()" />
          } @else if (carregando()) {
            <p class="text-muted" role="status">Carregando o relatório</p>
          }
        </mat-card-content>
      </mat-card>
    </div>
  `,
  styles: `
    .filtros { grid-template-columns: minmax(0, 1fr); }
    @media (min-width: 960px) { .filtros { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); } }
    .campo-evento, .campo-periodo { min-width: 0; }
    .rotulo-periodo { min-width: 12ch; text-align: center; }
    .previa { background: var(--cor-fundo-pagina); }
    @media (max-width: 599px) {
      .acoes { width: 100%; }
      .acoes > * { flex: 1 1 100%; }
    }
  `,
})
export class RelatorioTarefasPage implements OnInit {
  private readonly negocio = inject(NegocioClient);
  private readonly relatorios = inject(RelatoriosClient);
  private readonly toast = inject(ToastService);
  private readonly dialog = inject(MatDialog);
  private readonly rota = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly folha = viewChild(FolhaRelatorioComponent);

  protected readonly todos = TODOS;
  protected readonly eventos = signal<EventoResumo[]>([]);
  protected readonly eventoId = signal<string | null>(this.rota.snapshot.queryParamMap.get('evento'));
  private readonly busca = signal<string | null>(null);
  protected readonly publico = signal<PublicoRelatorio>(this.eventoId() === TODOS ? 'Interno' : 'Cliente');
  protected readonly tipoPeriodo = signal<TipoPeriodo>('semana');
  protected readonly periodo = signal<Periodo>(semanaDe(hojeEmBrasilia()));
  protected readonly opcoes = signal<OpcoesRelatorio>({ incluirAtrasadas: true, incluirDescricao: false, incluirLista: false });
  protected readonly relatorio = signal<RelatorioTarefas | null>(null);
  protected readonly carregando = signal(false);
  private pedidoAtual = 0;

  protected readonly rotulo = computed(() => rotuloPeriodo(this.periodo()));
  protected readonly dataInicio = computed(() => deIsoParaData(this.periodo().inicio));
  protected readonly dataFim = computed(() => deIsoParaData(this.periodo().fim));
  protected readonly podeEnviar = computed(() => {
    const atual = this.relatorio();
    return !!atual?.evento && atual.publico === 'Cliente';
  });

  /** Texto do campo: o que a pessoa digita, ou o nome do evento escolhido. */
  protected readonly textoEvento = computed(() => {
    const digitado = this.busca();
    if (digitado !== null) return digitado;
    const id = this.eventoId();
    if (id === TODOS) return 'Todos os eventos (uso interno)';
    return this.eventos().find((evento) => evento.id === id)?.nome ?? this.relatorio()?.evento?.nome ?? '';
  });

  protected readonly eventosFiltrados = computed(() => {
    const termo = normalizarBusca(this.busca() ?? '');
    return this.eventos().filter((evento) => !termo || normalizarBusca(evento.nome).includes(termo));
  });

  ngOnInit(): void {
    this.negocio.eventos({ situacao: 'EmAndamento' }).subscribe({
      next: (lista) => this.eventos.set([...lista].sort((a, b) => (a.data ?? '9999').localeCompare(b.data ?? '9999'))),
      error: () => this.eventos.set([]),
    });
    this.carregar();
  }

  protected buscar(texto: string): void {
    this.busca.set(texto);
  }

  protected escolherEvento(evento: MatAutocompleteSelectedEvent): void {
    const id = evento.option.value as string;
    this.busca.set(null);
    this.eventoId.set(id);
    if (id === TODOS) this.publico.set('Interno');
    void this.router.navigate([], { relativeTo: this.rota, queryParams: { evento: id }, replaceUrl: true });
    this.carregar();
  }

  protected mudarPublico(valor: PublicoRelatorio): void {
    this.publico.set(valor);
    this.carregar();
  }

  protected mudarTipoPeriodo(tipo: TipoPeriodo): void {
    this.tipoPeriodo.set(tipo);
    const hoje = hojeEmBrasilia();
    if (tipo === 'semana') this.periodo.set(semanaDe(hoje));
    else if (tipo === 'mes') this.periodo.set(mesDe(hoje));
    else if (tipo === 'evento') this.periodo.set({ inicio: null, fim: null });
    else if (!this.periodo().inicio) this.periodo.set(semanaDe(hoje));
    this.carregar();
  }

  protected andar(passo: -1 | 1): void {
    this.periodo.set(deslocar(this.tipoPeriodo(), this.periodo(), passo));
    this.carregar();
  }

  protected mudarData(campo: 'inicio' | 'fim', data: Date | null): void {
    const iso = deDataParaIso(data);
    if (!iso) return;
    this.periodo.update((atual) => ({ ...atual, [campo]: iso }));
    const { inicio, fim } = this.periodo();
    if (inicio && fim && fim < inicio) {
      this.toast.erro('O fim não pode ser anterior ao início.');
      return;
    }
    this.carregar();
  }

  protected mudarOpcao(opcao: keyof OpcoesRelatorio, valor: boolean): void {
    this.opcoes.update((atual) => ({ ...atual, [opcao]: valor }));
  }

  protected enviarParaCliente(): void {
    const atual = this.relatorio();
    if (!atual) return;
    this.dialog.open(EnviarRelatorioDialog, { ...DIALOG, data: { relatorio: atual, opcoes: this.opcoes() } });
  }

  protected async copiarWhatsApp(): Promise<void> {
    const atual = this.relatorio();
    if (!atual) return;
    if (await copiarTexto(textoWhatsApp(atual, this.opcoes()))) this.toast.sucesso('Texto copiado. Cole na conversa do WhatsApp.');
    else this.toast.erro('Não foi possível copiar. Selecione o texto da prévia e copie.');
  }

  protected salvarPdf(): void {
    const atual = this.relatorio();
    if (!atual) return;
    if (!this.folha()?.imprimir(nomeDoArquivo(atual))) {
      this.toast.erro('O navegador bloqueou a janela do PDF. Libere as janelas deste site e tente de novo.');
    }
  }

  /** Planilha .xlsx gerada no servidor, com o mesmo evento, período e público do relatório na tela. */
  protected exportar(): void {
    const atual = this.relatorio();
    if (!atual) return;
    this.relatorios
      .planilhaTarefas({ eventoId: atual.evento?.id ?? null, inicio: atual.inicio, fim: atual.fim, publico: atual.publico })
      .subscribe({
        next: (blob) => {
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `${nomeDoArquivo(atual)}.xlsx`;
          a.click();
          URL.revokeObjectURL(url);
        },
        error: (erro: unknown) => this.toast.erro(mensagemDeErro(erro)),
      });
  }

  private carregar(): void {
    const id = this.eventoId();
    if (!id) {
      this.relatorio.set(null);
      return;
    }

    const pedido = ++this.pedidoAtual;
    const { inicio, fim } = this.periodo();
    this.carregando.set(true);
    this.relatorios
      .tarefas({ eventoId: id === TODOS ? null : id, inicio, fim, publico: id === TODOS ? 'Interno' : this.publico() })
      .subscribe({
        next: (dados) => {
          if (pedido !== this.pedidoAtual) return;
          this.carregando.set(false);
          this.relatorio.set(dados);
        },
        error: (erro: unknown) => {
          if (pedido !== this.pedidoAtual) return;
          this.carregando.set(false);
          this.relatorio.set(null);
          this.toast.erro(mensagemDeErro(erro));
        },
      });
  }
}
