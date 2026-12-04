import { Component, computed, ElementRef, inject, OnInit, signal, viewChild } from '@angular/core';
import { AbstractControl, FormArray, FormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { MatAutocompleteModule } from '@angular/material/autocomplete';
import { MatChipListbox, MatChipsModule } from '@angular/material/chips';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '../../shared/icones';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatTooltipModule } from '@angular/material/tooltip';
import { Observable, map, of, switchMap } from 'rxjs';
import { mensagemDeErro } from '../../core/mensagem-erro';
import {
  EventoResumo,
  EventoServico,
  NegocioClient,
  PAPEIS_RESPONSAVEL_MODELO,
  PRIORIDADES_TAREFA,
  SITUACOES_TAREFA,
  ServicoConta,
  Tarefa,
  VISIBILIDADES_TAREFA,
} from '../../core/negocio.client';
import { AssistentesClient } from '../../core/assistentes.client';
import { AuthService } from '../../core/auth.service';
import { ToastService } from '../../core/toast.service';
import { BotaoResponsavel, botaoDasChaves, chaveResponsavel, chavesDoBotao, opcoesResponsavel, OpcaoResponsavel, pedidoResponsavel } from '../../shared/responsaveis';
import { ATALHOS_PRAZO, AtalhoPrazo, atalhoDoPrazo, dataDoAtalho, tipoDoAtalho } from '../../shared/prazo-atalho';
import { DICA_VISIBILIDADE_TRAVA, DICA_VISIBILIDADE_TROCOU, ajustarVisibilidade, clienteResponsavel } from '../../shared/visibilidade-tarefa';
import { Estado } from '../../shared/estado';
import { CampoDataComponent } from '../../shared/campo-data';
import { deDataParaIso, deIsoParaData, formatarDataBr, hojeEmBrasilia } from '../../shared/data';
import {
  LIMITE_RELATIVO,
  SENTIDOS_PRAZO,
  SentidoPrazo,
  TIPOS_PRAZO,
  TipoPrazo,
  UNIDADES_PRAZO,
  UnidadePrazo,
  diasParaRelativo,
  prazoEfetivo,
  relativoParaDias,
} from '../../shared/prazo-modelo';
import { SeletorServicoComponent } from '../../shared/seletor-servico.component';
import { AJUDA_POR_MODAL } from '../../shared/ajuda/ajuda-por-tela';
import { BotaoAjuda } from '../../shared/ajuda/botao-ajuda';
import { FecharModal } from '../../shared/fechar-modal';
import { etapaDoValor, valorDaEtapa } from './grupo-tarefa';

/** Tarefa do modelo como o editor guarda (SPEC-012 v3 §8.2): o serviço é o id do cadastro. */
export interface TarefaModeloEdicao {
  servicoContaId: string;
  /** Etapa do modelo (SPEC-083), pela chave que o editor usa; nunca junto com o serviço. */
  etapaChave?: string | null;
  titulo: string;
  descricao: string | null;
  prazoRelativo: number | null;
  prioridade: string;
  visibilidade: string;
  responsaveis: string[];
  checklist: { texto: string; prazoRelativo: number | null; responsavelPapel: string | null }[];
}

export interface TarefaFormDados {
  /** Vazio = escolher o evento no modal ("Nova tarefa" de /tarefas). Com `escolherEvento`, vira o evento já escolhido. */
  eventoId: string;
  /** Mostra o campo Evento (SPEC-075 D6): só eventos em andamento. */
  escolherEvento?: boolean;
  tarefa?: Tarefa;
  /** Tarefa nova já apontando para um serviço do evento (o "+ Tarefa" do bloco, SPEC-083). */
  servicoEventoId?: string;
  /** Tarefa nova já apontando para uma etapa do evento (SPEC-083). */
  etapaEventoId?: string;
  /**
   * Modo modelo (SPEC-012 v3 §8.2): sem data exata, sem situação e responsáveis só por papel. Não grava: fecha
   * devolvendo a `TarefaModeloEdicao`, que o editor do modelo guarda até o Salvar.
   */
  modelo?: {
    tarefa: TarefaModeloEdicao | null;
    servicoContaId?: string;
    servicosDoModelo: string[];
    /** Etapas do modelo (SPEC-083): o id é a chave que o editor usa. */
    etapas?: { id: string; nome: string }[];
    /** Tarefa nova já apontando para uma etapa do modelo. */
    etapaChave?: string;
    /** "+ Adicionar etapa" do campo: o editor do modelo cria a etapa e devolve a chave dela. */
    criarEtapa?: (nome: string) => { id: string; nome: string };
  };
}

/** Formulário da tarefa: o mesmo no evento e no modelo (SPEC-003 v5 §6.1, SPEC-012 v3 §6.3). */
@Component({
  selector: 'app-tarefa-form',
  imports: [BotaoAjuda, FecharModal, ReactiveFormsModule, MatDialogModule, MatButtonModule, MatFormFieldModule, MatInputModule, MatSelectModule, MatCheckboxModule, MatIconModule, MatChipsModule, MatAutocompleteModule, CampoDataComponent, MatTooltipModule, SeletorServicoComponent, Estado],
  template: `
    <h2 mat-dialog-title>{{ editando ? 'Editar tarefa' : 'Nova tarefa' }} <span class="flex items-center gap-1"><app-botao-ajuda [secao]="ajuda" origem="modal" /><app-fechar-modal [manual]="true" (fechar)="ref.close(false)" /></span></h2>
    <p class="text-muted text-sm px-6 -mt-2 mb-4">
      @if (emModelo) { Tarefa do modelo: o prazo conta a partir da data de cada evento. } @else { Título, prazo, responsáveis e os detalhes da tarefa. }
    </p>
    <mat-dialog-content>
      @if (semEventos()) {
        <app-estado icone="event" titulo="Nenhum evento em andamento" texto="Crie um evento antes de criar tarefas." />
      } @else {
      <form id="tarefa-form" class="grid grid-cols-1 gap-4" [formGroup]="formulario" (ngSubmit)="salvar()">
        @if (escolherEvento) {
          <div class="campo">
            <mat-label class="font-semibold mb-2 block">Evento <span class="text-error" aria-hidden="true">*</span></mat-label>
            <mat-form-field appearance="outline" class="w-full">
              <mat-icon matIconPrefix>search</mat-icon>
              <input [attr.aria-label]="'Evento'" matInput required formControlName="evento" placeholder="Busque pelo nome do evento" [matAutocomplete]="autoEvento" [attr.cdkFocusInitial]="focoNoEvento ? '' : null" />
              <mat-autocomplete #autoEvento="matAutocomplete" [displayWith]="nomeDoEvento">
                @if (!eventosCarregados()) {
                  <mat-option disabled>Carregando</mat-option>
                } @else {
                  @for (evento of eventosFiltrados(); track evento.id) {
                    <mat-option [value]="evento">{{ evento.nome }} <span class="block text-xs text-muted">{{ dataDoEvento(evento) }}</span></mat-option>
                  } @empty {
                    <mat-option disabled>Nenhum evento encontrado</mat-option>
                  }
                }
              </mat-autocomplete>
              @if (formulario.controls.evento.invalid) { <mat-error>Escolha o evento.</mat-error> }
            </mat-form-field>
          </div>
        }
        <div class="campo">
          <mat-label class="font-semibold mb-2 block">Título</mat-label>
          <mat-form-field appearance="outline" class="w-full">
            <input [attr.aria-label]="'Título'" matInput formControlName="titulo" maxlength="200" required [attr.cdkFocusInitial]="focoNoEvento ? null : ''" />
            @if (formulario.controls.titulo.invalid) { <mat-error>Informe o título.</mat-error> }
          </mat-form-field>
        </div>

        <div class="campo">
          <mat-label class="font-semibold mb-2 block">Prazo</mat-label>
          <mat-chip-listbox #listaPrazo aria-label="Prazo" [value]="atalho()" (change)="aoEscolherAtalho($event.value)">
            @for (opcao of atalhos(); track opcao.valor) {
              <mat-chip-option class="text-sm" [value]="opcao.valor" [disabled]="opcao.valor === 'relativo' && !emModelo && semEventoEscolhido()">{{ opcao.rotulo }}</mat-chip-option>
            }
          </mat-chip-listbox>
          @if (escolherEvento && semEventoEscolhido()) {
            <p class="text-xs text-muted mt-2 mb-0">Escolha o evento para usar o prazo relativo.</p>
          }
          @switch (atalho()) {
            @case ('hoje') { <p class="text-xs text-muted mt-2 mb-0">{{ textoDoAtalho() }}</p> }
            @case ('amanha') { <p class="text-xs text-muted mt-2 mb-0">{{ textoDoAtalho() }}</p> }
            @case ('outraData') {
              <div class="prazo mt-2"><app-campo-data #campoOutraData rotulo="" ariaLabel="Data do prazo" formControlName="prazoData" class="data" /></div>
            }
            @case ('relativo') {
              <div class="prazo mt-2">
                @if (formulario.controls.unidade.value !== 'noDia') {
                  <mat-form-field appearance="outline" class="qtd">
                    <input aria-label="Quantidade" matInput type="number" min="0" [max]="limite" formControlName="quantidade" />
                  </mat-form-field>
                }
                <mat-form-field appearance="outline" class="unidade">
                  <mat-select aria-label="Unidade" formControlName="unidade">
                    @for (u of unidades; track u.valor) { <mat-option [value]="u.valor">{{ u.rotulo }}</mat-option> }
                  </mat-select>
                </mat-form-field>
                @if (formulario.controls.unidade.value !== 'noDia') {
                  <mat-form-field appearance="outline" class="sentido">
                    <mat-select aria-label="Antes ou depois" formControlName="sentido">
                      @for (s of sentidos; track s.valor) { <mat-option [value]="s.valor">{{ s.rotulo }}</mat-option> }
                    </mat-select>
                  </mat-form-field>
                }
              </div>
              @if (!emModelo) {
                <p class="text-xs text-muted mt-0 mb-0">{{ textoDataCalculada() }}</p>
              }
            }
          }
        </div>

        <div class="campo">
          <mat-label class="font-semibold mb-2 block">Responsável</mat-label>
          <mat-chip-listbox #listaResponsavel aria-label="Responsável" [value]="botaoResponsavel()" (change)="aoEscolherResponsavel($event.value)">
            @for (botao of botoesResponsavel(); track botao.valor) {
              <mat-chip-option class="text-sm" [value]="botao.valor">{{ botao.rotulo }}</mat-chip-option>
            }
          </mat-chip-listbox>
          @if (botaoResponsavel() === 'escolher') {
            <mat-form-field appearance="outline" class="w-full mt-3">
              <mat-label>Pessoas</mat-label>
              <mat-select [attr.aria-label]="'Pessoas'" formControlName="responsaveis" multiple required>
                @for (papel of papeis(); track papel.valor) { <mat-option [value]="papel.valor">{{ papel.rotulo }}</mat-option> }
              </mat-select>
              @if (formulario.controls.responsaveis.invalid) { <mat-error>Escolha ao menos uma pessoa.</mat-error> }
            </mat-form-field>
          }
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-4">
          @if (editando && !emModelo) {
            <div class="campo">
              <mat-label class="font-semibold mb-2 block">Situação</mat-label>
              <mat-form-field appearance="outline" class="w-full">
                <mat-select [attr.aria-label]="'Situação'" formControlName="situacao">
                  @for (item of situacoes; track item.valor) { <mat-option [value]="item.valor">{{ item.rotulo }}</mat-option> }
                </mat-select>
              </mat-form-field>
            </div>
          }
          <div class="campo">
            <mat-label class="font-semibold mb-2 block">Visibilidade</mat-label>
            <mat-form-field appearance="outline" class="w-full">
              <mat-select [attr.aria-label]="'Visibilidade'" formControlName="visibilidade" (selectionChange)="visibilidadeTrocada.set(false)">
                @for (item of visibilidades; track item.valor) { <mat-option [value]="item.valor" [disabled]="item.valor === 'SoEu' && clienteResponsavel()">{{ item.rotulo }}</mat-option> }
              </mat-select>
              <mat-hint aria-live="polite">{{ dicaVisibilidade() }}</mat-hint>
            </mat-form-field>
          </div>
          <div class="campo">
            <mat-label class="font-semibold mb-2 block">Prioridade</mat-label>
            <mat-form-field appearance="outline" class="w-full">
              <mat-select [attr.aria-label]="'Prioridade'" formControlName="prioridade">
                @for (item of prioridades; track item.valor) { <mat-option [value]="item.valor">{{ item.rotulo }}</mat-option> }
              </mat-select>
            </mat-form-field>
          </div>
        </div>

        <div class="campo">
          <mat-label class="font-semibold mb-2 block">Serviço ou etapa</mat-label>
          @if (escolherEvento && semEventoEscolhido()) {
            <p class="text-xs text-muted mt-0 mb-0">Escolha o evento para ver os serviços e as etapas dele.</p>
          } @else {
            <app-seletor-servico formControlName="servicoContaId" rotulo="Serviço ou etapa" [etapas]="etapas()" [permiteEtapa]="permiteEtapa" (etapaPedida)="aoPedirEtapa($event)" [destaque]="destaque()" [rotuloDestaque]="emModelo ? 'Neste modelo' : 'Neste evento'" (criado)="aoCriarServico($event)" />
          }
        </div>
        <div class="campo">
          <mat-label class="font-semibold mb-2 block">Descrição</mat-label>
          <mat-form-field appearance="outline" class="w-full"><textarea [attr.aria-label]="'Descrição'" matInput rows="2" formControlName="descricao"></textarea></mat-form-field>
        </div>

        <div class="flex flex-col gap-2" formArrayName="checklist">
          <span class="font-semibold mb-2 block">Checklist</span>
          @for (item of checklist.controls; track item; let i = $index) {
            <div class="item-lista flex flex-col gap-1" [class.line-through]="item.get('cancelado')?.value" [formGroupName]="i">
              <div class="flex items-center gap-2">
                @if (!emModelo) {
                  <mat-checkbox formControlName="feito" [attr.aria-label]="'Marcar item ' + (i + 1) + ' como feito'" />
                }
                <mat-form-field appearance="outline" class="flex-1 min-w-0">
                  <input matInput formControlName="texto" placeholder="Descreva o item" required [attr.aria-label]="'Item ' + (i + 1)" />
                  @if (item.get('texto')?.invalid) { <mat-error>Preencha ou remova o item.</mat-error> }
                </mat-form-field>
                <button mat-icon-button type="button" aria-label="Remover item" matTooltip="Remover item" (click)="removerItem(i)"><mat-icon>delete</mat-icon></button>
              </div>
              <div class="prazo-item" [class.pl-10]="!emModelo">
                <mat-form-field appearance="outline" class="tipo" subscriptSizing="dynamic">
                  <mat-select [attr.aria-label]="'Tipo de prazo do item ' + (i + 1)" formControlName="tipoPrazo">
                    @for (tipo of tiposPrazo; track tipo.valor) { <mat-option [value]="tipo.valor">{{ tipo.rotulo }}</mat-option> }
                  </mat-select>
                </mat-form-field>
                @if (item.get('tipoPrazo')?.value === 'dataExata') {
                  <app-campo-data rotulo="" [ariaLabel]="'Prazo do item ' + (i + 1)" formControlName="prazo" class="data" />
                } @else if (item.get('tipoPrazo')?.value === 'relativo') {
                  @if (item.get('unidade')?.value !== 'noDia') {
                    <mat-form-field appearance="outline" class="qtd" subscriptSizing="dynamic">
                      <input [attr.aria-label]="'Quantidade do prazo do item ' + (i + 1)" matInput type="number" min="0" [max]="limite" formControlName="quantidade" />
                    </mat-form-field>
                  }
                  <mat-form-field appearance="outline" class="unidade" subscriptSizing="dynamic">
                    <mat-select [attr.aria-label]="'Unidade do prazo do item ' + (i + 1)" formControlName="unidade">
                      @for (u of unidades; track u.valor) { <mat-option [value]="u.valor">{{ u.rotulo }}</mat-option> }
                    </mat-select>
                  </mat-form-field>
                  @if (item.get('unidade')?.value !== 'noDia') {
                    <mat-form-field appearance="outline" class="sentido" subscriptSizing="dynamic">
                      <mat-select [attr.aria-label]="'Antes ou depois, item ' + (i + 1)" formControlName="sentido">
                        @for (s of sentidos; track s.valor) { <mat-option [value]="s.valor">{{ s.rotulo }}</mat-option> }
                      </mat-select>
                    </mat-form-field>
                  }
                }
                <mat-form-field appearance="outline" class="responsavel" subscriptSizing="dynamic">
                  <mat-select formControlName="responsavel" [attr.aria-label]="'Responsável do item ' + (i + 1)">
                    <mat-option value="">Sem responsável</mat-option>
                    @for (papel of papeis(); track papel.valor) { <mat-option [value]="papel.valor">{{ papel.rotulo }}</mat-option> }
                  </mat-select>
                </mat-form-field>
              </div>
            </div>
          }
          <div>
            <button mat-stroked-button type="button" (click)="adicionarItem()"><mat-icon>add</mat-icon> Adicionar item</button>
          </div>
        </div>
      </form>
      }
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      @if (semEventos()) {
        <button mat-stroked-button type="button" (click)="ref.close(false)">Fechar</button>
      } @else {
        <button mat-stroked-button type="button" (click)="ref.close(false)">Cancelar</button>
        <button mat-flat-button type="submit" form="tarefa-form" [disabled]="salvando()">{{ emModelo ? 'Aplicar' : editando ? 'Salvar tarefa' : 'Criar tarefa' }}</button>
      }
    </mat-dialog-actions>
  `,
  styles: `
    .prazo, .prazo-item { display: flex; flex-wrap: wrap; gap: 8px; align-items: flex-start; }
    .prazo .tipo, .prazo-item .tipo { width: 190px; }
    .prazo .qtd, .prazo-item .qtd { width: 88px; }
    .prazo .unidade, .prazo-item .unidade { width: 170px; }
    .prazo .sentido, .prazo-item .sentido { width: 110px; }
    .prazo .data, .prazo-item .data { width: 170px; }
    .prazo-item .responsavel { flex: 1; min-width: 180px; }
  `,
})
export class TarefaFormDialog implements OnInit {
  protected readonly ajuda = AJUDA_POR_MODAL.TarefaFormDialog;

  protected readonly dados = inject<TarefaFormDados>(MAT_DIALOG_DATA);
  protected readonly ref = inject(MatDialogRef<TarefaFormDialog, boolean | TarefaModeloEdicao>);
  private readonly fb = inject(FormBuilder);
  private readonly negocio = inject(NegocioClient);
  private readonly toast = inject(ToastService);
  private readonly elemento = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly assistentes = inject(AssistentesClient);
  private readonly auth = inject(AuthService);

  protected readonly emModelo = !!this.dados.modelo;
  protected readonly escolherEvento = !!this.dados.escolherEvento && !this.dados.modelo && !this.dados.tarefa;
  /** O foco inicial vai para o Evento só quando ele aparece vazio; senão vai para o Título. */
  protected readonly focoNoEvento = this.escolherEvento && !this.dados.eventoId;
  protected readonly editando = this.emModelo ? !!this.dados.modelo?.tarefa : !!this.dados.tarefa;
  protected readonly situacoes = SITUACOES_TAREFA;
  protected readonly prioridades = PRIORIDADES_TAREFA;
  protected readonly visibilidades = VISIBILIDADES_TAREFA;
  protected readonly tiposPrazo = this.emModelo ? TIPOS_PRAZO.filter((tipo) => tipo.valor !== 'dataExata') : TIPOS_PRAZO;
  protected readonly unidades = UNIDADES_PRAZO;
  protected readonly sentidos = SENTIDOS_PRAZO;
  protected readonly limite = LIMITE_RELATIVO;
  protected readonly papeis = signal<OpcaoResponsavel[]>(
    this.emModelo ? PAPEIS_RESPONSAVEL_MODELO : opcoesResponsavel([], this.auth.ehAssistente() ? 'Dona da conta' : 'Eu'),
  );
  protected readonly destaque = signal<string[]>(this.dados.modelo?.servicosDoModelo ?? []);
  /** Etapas do modelo ou do evento, listadas no campo "Serviço ou etapa" (SPEC-083). */
  protected readonly etapas = signal<{ id: string; nome: string }[]>(this.dados.modelo?.etapas ?? []);
  protected readonly permiteEtapa = !this.dados.modelo || !!this.dados.modelo.criarEtapa;
  protected readonly eventosEmAndamento = signal<EventoResumo[]>([]);
  protected readonly eventosCarregados = signal(false);
  private readonly textoBusca = signal('');
  private readonly eventoAtualId = signal(this.dados.eventoId || this.dados.tarefa?.eventoId || '');
  protected readonly semEventoEscolhido = computed(() => !this.eventoAtualId());
  /** "Nova tarefa" de /tarefas numa conta sem evento em andamento: só o aviso, sem formulário (SPEC-075 D6). */
  protected readonly semEventos = computed(() => this.escolherEvento && this.eventosCarregados() && this.eventosEmAndamento().length === 0 && !this.dados.eventoId);
  protected readonly eventosFiltrados = computed(() => {
    const busca = normalizar(this.textoBusca());
    return this.eventosEmAndamento().filter((evento) => !busca || normalizar(evento.nome).includes(busca));
  });
  protected readonly visibilidadeTrocada = signal(false);
  private readonly responsaveisAtuais = signal<string[]>([]);
  private readonly responsaveisDosItens = signal<string[]>([]);
  protected readonly clienteResponsavel = computed(() => clienteResponsavel(this.responsaveisAtuais(), this.responsaveisDosItens()));
  protected readonly dicaVisibilidade = computed(() => {
    if (!this.clienteResponsavel()) return '';
    return this.visibilidadeTrocada() ? DICA_VISIBILIDADE_TROCOU : DICA_VISIBILIDADE_TRAVA;
  });
  private readonly assistentesAtivas = signal(0);
  private readonly hoje = hojeEmBrasilia();
  protected readonly listaPrazo = viewChild<MatChipListbox>('listaPrazo');
  protected readonly listaResponsavel = viewChild<MatChipListbox>('listaResponsavel');
  private readonly campoOutraData = viewChild<CampoDataComponent>('campoOutraData');
  protected readonly nomeDoEvento = (evento: EventoResumo | string | null): string => (typeof evento === 'string' ? evento : evento?.nome ?? '');
  protected readonly salvando = signal(false);
  private readonly dataEvento = signal<string | null>(null);
  private servicosDoEvento: EventoServico[] = [];
  private readonly nomesCriados = new Map<string, string>();

  protected readonly formulario = this.montarFormulario();
  private readonly contexto = { assistente: this.auth.ehAssistente(), membroId: this.auth.permissoes()?.membroId ?? null, modelo: this.emModelo };
  protected readonly atalho = signal<AtalhoPrazo>(this.atalhoInicial());
  protected readonly botaoResponsavel = signal<BotaoResponsavel>(botaoDasChaves(this.formulario.controls.responsaveis.value, this.contexto));
  protected readonly atalhos = computed(() => (this.emModelo ? ATALHOS_PRAZO.filter((opcao) => opcao.valor === 'semPrazo' || opcao.valor === 'relativo') : ATALHOS_PRAZO));
  protected readonly textoDoAtalho = computed(() => {
    const iso = dataDoAtalho(this.atalho(), this.hoje);
    const data = deIsoParaData(iso);
    if (!iso || !data) return '';
    const dia = new Intl.DateTimeFormat('pt-BR', { weekday: 'short' }).format(data);
    return `Vence ${this.atalho() === 'hoje' ? 'hoje' : 'amanhã'}, ${dia}, ${formatarDataBr(data).slice(0, 5)}`;
  });
  protected readonly botoesResponsavel = computed(() => {
    const rotulos: Record<BotaoResponsavel, string> = this.emModelo
      ? { eu: 'Organizador', dona: 'Organizador', cliente: 'Cliente', euECliente: 'Organizador e cliente', assistentes: 'Assistentes', escolher: 'Escolher' }
      : { eu: 'Eu', dona: 'Dona da conta', cliente: 'Cliente', euECliente: 'Eu e cliente', assistentes: 'Assistentes', escolher: 'Escolher' };
    const lista: BotaoResponsavel[] = ['eu'];
    if (!this.emModelo && this.contexto.assistente) lista.push('dona');
    lista.push('cliente', 'euECliente');
    if (this.emModelo || this.assistentesAtivas() > 0) lista.push('assistentes');
    // No modelo não há pessoa para escolher; só abre "Escolher" quando a combinação já gravada não bate com um botão.
    if (!this.emModelo || this.botaoResponsavel() === 'escolher') lista.push('escolher');
    return lista.map((valor) => ({ valor, rotulo: rotulos[valor] }));
  });

  protected get checklist(): FormArray {
    return this.formulario.controls.checklist;
  }

  ngOnInit(): void {
    this.acompanharVisibilidade();
    if (this.emModelo) return;
    if (this.escolherEvento) this.carregarEventosEmAndamento();
    const atuais = [
      ...(this.dados.tarefa?.responsaveis ?? []).map((item) => chaveResponsavel(item)),
      ...(this.dados.tarefa?.checklist ?? []).flatMap((item) => (item.responsavel ? [chaveResponsavel(item.responsavel)] : [])),
    ];
    this.assistentes.nomes().subscribe({
      next: (nomes) => {
        this.assistentesAtivas.set(nomes.filter((item) => !item.removida).length);
        this.papeis.set(opcoesResponsavel(nomes, this.auth.ehAssistente() ? 'Dona da conta' : 'Eu', atuais));
      },
      error: () => undefined,
    });
    this.carregarEvento(this.eventoId());
  }

  private carregarEvento(eventoId: string): void {
    if (!eventoId) return;
    this.negocio.evento(eventoId).subscribe({
      next: (evento) => {
        // Pode ter trocado o evento enquanto este carregava.
        if (this.eventoId() !== eventoId) return;
        this.dataEvento.set(evento.data ?? null);
        this.servicosDoEvento = evento.servicos;
        this.destaque.set(evento.servicos.map((servico) => servico.servicoContaId).filter((id): id is string => !!id));
        const atual = evento.servicos.find((servico) => servico.id === (this.dados.tarefa ? this.dados.tarefa.servicoEventoId : this.dados.servicoEventoId));
        if (atual?.servicoContaId && !this.formulario.controls.servicoContaId.value) {
          this.formulario.controls.servicoContaId.setValue(atual.servicoContaId);
        }
      },
      error: () => undefined,
    });
    this.negocio.etapasDoEvento(eventoId).subscribe({
      next: (etapas) => {
        if (this.eventoId() === eventoId) this.etapas.set(etapas);
      },
      error: () => undefined,
    });
  }

  /** Eventos em andamento para o campo Evento; a API já limita à conta (e aos eventos liberados para a assistente). */
  private carregarEventosEmAndamento(): void {
    this.negocio.eventos({ situacao: 'EmAndamento' }).subscribe({
      next: (eventos) => {
        this.eventosEmAndamento.set(eventos);
        this.eventosCarregados.set(true);
        const inicial = eventos.find((evento) => evento.id === this.dados.eventoId);
        if (inicial) this.formulario.controls.evento.setValue(inicial);
      },
      error: (erro: unknown) => {
        this.eventosCarregados.set(true);
        this.toast.erro(mensagemDeErro(erro));
      },
    });
  }

  /** Cliente responsável (da tarefa ou de um item) troca "Só eu" por "Cliente" à vista e trava "Só eu" (SPEC-075 D5). */
  private acompanharVisibilidade(): void {
    const sincronizar = () => {
      const valor = this.formulario.getRawValue();
      this.responsaveisAtuais.set(valor.responsaveis);
      this.responsaveisDosItens.set(valor.checklist.map((item) => item.responsavel));
      const ajuste = ajustarVisibilidade(valor.visibilidade, clienteResponsavel(valor.responsaveis, valor.checklist.map((item) => item.responsavel)));
      if (ajuste.trocou) {
        this.formulario.controls.visibilidade.setValue(ajuste.visibilidade, { emitEvent: false });
        this.visibilidadeTrocada.set(true);
      } else if (!this.clienteResponsavel()) {
        this.visibilidadeTrocada.set(false);
      }
    };
    sincronizar();
    this.formulario.valueChanges.subscribe(sincronizar);
    this.formulario.controls.evento.valueChanges.subscribe((valor) => {
      if (typeof valor === 'string') {
        this.textoBusca.set(valor);
        if (this.eventoAtualId() && this.escolherEvento) this.trocarEvento('');
        return;
      }
      this.trocarEvento(valor.id);
    });
  }

  private trocarEvento(id: string): void {
    if (id === this.eventoAtualId()) return;
    this.eventoAtualId.set(id);
    this.servicosDoEvento = [];
    this.dataEvento.set(null);
    this.destaque.set([]);
    this.etapas.set([]);
    this.formulario.controls.servicoContaId.setValue('');
    if (!id && this.atalho() === 'relativo') this.aoEscolherAtalho('semPrazo');
    this.carregarEvento(id);
  }

  protected dataDoEvento(evento: EventoResumo): string {
    return evento.data ? formatarDataBr(evento.data) : 'Sem data';
  }

  protected aoEscolherAtalho(valor: AtalhoPrazo | undefined): void {
    if (!valor) {
      // Clicar no chip marcado desmarca; o prazo sempre tem um atalho escolhido.
      const lista = this.listaPrazo();
      if (lista) lista.value = this.atalho();
      return;
    }
    this.atalho.set(valor);
    const controles = this.formulario.controls;
    controles.tipoPrazo.setValue(tipoDoAtalho(valor));
    const data = dataDoAtalho(valor, this.hoje);
    if (data) {
      controles.prazoData.setValue(deIsoParaData(data));
    } else if (valor === 'outraData') {
      controles.prazoData.setValue(null);
      // O calendário abre na hora (Design D3); espera o campo aparecer.
      setTimeout(() => this.campoOutraData()?.abrirCalendario());
    }
  }

  protected aoEscolherResponsavel(valor: BotaoResponsavel | undefined): void {
    if (!valor) {
      const lista = this.listaResponsavel();
      if (lista) lista.value = this.botaoResponsavel();
      return;
    }
    this.botaoResponsavel.set(valor);
    if (valor !== 'escolher') this.formulario.controls.responsaveis.setValue(chavesDoBotao(valor, this.contexto));
  }

  protected atalhoInicial(): AtalhoPrazo {
    const tarefa = this.dados.tarefa;
    const modelo = this.dados.modelo?.tarefa;
    const relativo = modelo ? modelo.prazoRelativo : tarefa?.prazoRelativo ?? null;
    if (relativo != null) return 'relativo';
    return atalhoDoPrazo(this.formulario.controls.tipoPrazo.value, modelo ? null : tarefa?.prazo ?? null, hojeEmBrasilia());
  }

  protected textoDataCalculada(): string {
    const valor = this.formulario.getRawValue();
    const dias = relativoParaDias(valor.quantidade, valor.unidade, valor.sentido);
    if (dias == null) return '';
    const data = prazoEfetivo(this.dataEvento(), dias);
    return data ? `= ${formatarDataBr(data)}` : 'O evento ainda não tem data: o prazo aparece quando a data for definida.';
  }

  protected aoCriarServico(servico: ServicoConta): void {
    this.nomesCriados.set(servico.id, servico.nome);
  }

  /** "+ Adicionar etapa" do campo "Serviço ou etapa": cria a etapa (no evento, já grava) e a escolhe para a tarefa. */
  protected aoPedirEtapa(nome: string): void {
    const usar = (etapa: { id: string; nome: string }) => {
      this.etapas.update((lista) => [...lista.filter((item) => item.id !== etapa.id), { id: etapa.id, nome: etapa.nome }]);
      this.formulario.controls.servicoContaId.setValue(valorDaEtapa(etapa.id));
    };
    if (this.emModelo) {
      const etapa = this.dados.modelo?.criarEtapa?.(nome);
      if (etapa) usar(etapa);
      return;
    }
    const eventoId = this.eventoId();
    this.negocio.criarEtapaEvento(eventoId, nome).subscribe({
      next: (etapa) => {
        if (this.eventoId() !== eventoId) return;
        usar(etapa);
        this.toast.sucesso('Etapa adicionada.');
      },
      error: (erro: unknown) => this.toast.erro(mensagemDeErro(erro)),
    });
  }

  protected adicionarItem(): void {
    this.checklist.push(this.item('', false, false, 'semPrazo', null, null, ''));
    setTimeout(() => {
      const campos = this.elemento.nativeElement.querySelectorAll<HTMLInputElement>('.item-lista input[matInput]:not([type=number])');
      campos[campos.length - 1]?.focus();
    });
  }

  protected removerItem(indice: number): void {
    this.checklist.removeAt(indice);
  }

  protected salvar(): void {
    if (this.formulario.invalid) {
      this.formulario.markAllAsTouched();
      this.toast.erro('Confira os campos obrigatórios destacados.');
      setTimeout(() => this.focarPrimeiroInvalido());
      return;
    }
    const valor = this.formulario.getRawValue();
    const prazoRelativo = valor.tipoPrazo === 'relativo' ? relativoParaDias(valor.quantidade, valor.unidade, valor.sentido) : null;
    if (valor.tipoPrazo === 'dataExata' && !valor.prazoData) {
      this.toast.erro('Informe a data do prazo.');
      return;
    }
    if (valor.tipoPrazo === 'relativo' && prazoRelativo == null) {
      this.toast.erro('Informe o prazo: quantidade e unidade.');
      return;
    }
    const itens = valor.checklist.map((item) => ({
      texto: item.texto.trim(),
      feito: item.feito,
      cancelado: item.cancelado,
      prazoRelativo: item.tipoPrazo === 'relativo' ? relativoParaDias(item.quantidade, item.unidade, item.sentido) : null,
      prazo: item.tipoPrazo === 'dataExata' ? deDataParaIso(item.prazo) : null,
      responsavel: item.responsavel || null,
    }));

    // O campo "Serviço ou etapa" guarda um ou outro: escolher a etapa deixa a tarefa sem serviço (SPEC-083).
    const etapaEscolhida = etapaDoValor(valor.servicoContaId);
    if (this.emModelo) {
      this.ref.close({
        servicoContaId: etapaEscolhida ? '' : valor.servicoContaId,
        etapaChave: etapaEscolhida,
        titulo: valor.titulo.trim(),
        descricao: valor.descricao.trim() || null,
        prazoRelativo,
        prioridade: valor.prioridade,
        visibilidade: valor.visibilidade,
        responsaveis: valor.responsaveis,
        checklist: itens.map((item) => ({ texto: item.texto, prazoRelativo: item.prazoRelativo, responsavelPapel: item.responsavel })),
      } satisfies TarefaModeloEdicao);
      return;
    }

    this.salvando.set(true);
    this.servicoDoEvento(etapaEscolhida ? '' : valor.servicoContaId).subscribe({
      next: (servicoEventoId) => {
        const pedido = {
          titulo: valor.titulo,
          descricao: valor.descricao,
          prazoRelativo,
          prazo: valor.tipoPrazo === 'dataExata' ? deDataParaIso(valor.prazoData) : null,
          situacao: valor.situacao,
          prioridade: valor.prioridade,
          visibilidade: valor.visibilidade,
          servicoEventoId,
          etapaEventoId: etapaEscolhida,
          atualizarServico: true,
          responsaveis: valor.responsaveis.map((chave) => pedidoResponsavel(chave)),
          checklist: itens.map((item) => ({
            texto: item.texto,
            feito: item.feito,
            cancelado: item.cancelado,
            prazo: item.prazo,
            prazoRelativo: item.prazoRelativo,
            responsavel: item.responsavel ? pedidoResponsavel(item.responsavel) : null,
          })),
        };
        const destino = this.dados.tarefa
          ? this.negocio.atualizarTarefa(this.dados.tarefa.id, pedido)
          : this.negocio.criarTarefa(this.eventoId(), pedido);
        destino.subscribe({
          next: () => {
            this.toast.sucesso(this.dados.tarefa ? 'Tarefa atualizada.' : 'Tarefa criada.');
            this.ref.close(true);
          },
          error: (erro: unknown) => {
            this.salvando.set(false);
            this.toast.erro(mensagemDeErro(erro));
          },
        });
      },
      error: (erro: unknown) => {
        this.salvando.set(false);
        this.toast.erro(mensagemDeErro(erro));
      },
    });
  }

  private eventoId(): string {
    return this.eventoAtualId();
  }

  /** Serviço do evento para o serviço do cadastro escolhido; se o evento ainda não tem, inclui (SPEC-012 v3 §8.4). */
  private servicoDoEvento(servicoContaId: string): Observable<string | null> {
    if (!servicoContaId) return of(null);
    const existente = this.servicosDoEvento.find((servico) => servico.servicoContaId === servicoContaId);
    if (existente) return of(existente.id);
    return this.negocio.servicosConta().pipe(
      switchMap((catalogo) => {
        const nome = catalogo.find((servico) => servico.id === servicoContaId)?.nome ?? this.nomesCriados.get(servicoContaId) ?? '';
        const peloNome = this.servicosDoEvento.find((servico) => normalizar(servico.nome) === normalizar(nome));
        if (peloNome) return of(peloNome.id);
        if (!nome) return of(null);
        return this.negocio.adicionarServicoEvento(this.eventoId(), nome).pipe(
          map((evento) => {
            this.servicosDoEvento = evento.servicos;
            return evento.servicos.find((servico) => servico.servicoContaId === servicoContaId)?.id
              ?? evento.servicos.find((servico) => normalizar(servico.nome) === normalizar(nome))?.id
              ?? null;
          }),
        );
      }),
    );
  }

  private montarFormulario() {
    const tarefa = this.dados.tarefa;
    const modelo = this.dados.modelo?.tarefa;
    const relativo = modelo ? modelo.prazoRelativo : tarefa?.prazoRelativo ?? null;
    const tipo: TipoPrazo = relativo != null ? 'relativo' : !modelo && tarefa?.prazo ? 'dataExata' : 'semPrazo';
    const decomposto = diasParaRelativo(relativo);
    const responsaveis = modelo
      ? modelo.responsaveis
      : tarefa?.responsaveis.map((item) => chaveResponsavel(item)) ?? ['Organizer'];
    const itens = modelo
      ? modelo.checklist.map((item) => this.item(item.texto, false, false, item.prazoRelativo != null ? 'relativo' : 'semPrazo', item.prazoRelativo, null, item.responsavelPapel ?? ''))
      : (tarefa?.checklist ?? []).map((item) => this.item(
        item.texto,
        item.feito,
        item.cancelado,
        item.prazoRelativo != null ? 'relativo' : item.prazo ? 'dataExata' : 'semPrazo',
        item.prazoRelativo,
        deIsoParaData(item.prazo),
        item.responsavel ? chaveResponsavel(item.responsavel) : '',
      ));
    return this.fb.nonNullable.group({
      evento: this.fb.control<EventoResumo | string>({ value: '', disabled: !this.escolherEvento }, { nonNullable: true, validators: [eventoEscolhido] }),
      titulo: [modelo?.titulo ?? tarefa?.titulo ?? '', [Validators.required, Validators.pattern(/\S/)]],
      descricao: modelo?.descricao ?? tarefa?.descricao ?? '',
      servicoContaId: this.grupoInicial(),
      tipoPrazo: tipo,
      quantidade: this.fb.control<number | null>(decomposto.quantidade),
      unidade: decomposto.unidade as UnidadePrazo,
      sentido: decomposto.sentido as SentidoPrazo,
      prazoData: this.fb.control<Date | null>(relativo == null ? deIsoParaData(tarefa?.prazo) : null),
      situacao: tarefa?.situacao ?? 'Pendente',
      responsaveis: [responsaveis as string[], Validators.required],
      prioridade: modelo?.prioridade ?? tarefa?.prioridade ?? 'Media',
      visibilidade: modelo?.visibilidade ?? tarefa?.visibilidade ?? 'SoEu',
      checklist: this.fb.array(itens),
    });
  }

  /** Valor inicial do campo "Serviço ou etapa": a etapa (da tarefa ou do bloco de onde veio o "+ Tarefa") ou o serviço do cadastro. */
  private grupoInicial(): string {
    const modelo = this.dados.modelo;
    if (modelo) {
      if (modelo.tarefa) return modelo.tarefa.etapaChave ? valorDaEtapa(modelo.tarefa.etapaChave) : modelo.tarefa.servicoContaId;
      return modelo.etapaChave ? valorDaEtapa(modelo.etapaChave) : modelo.servicoContaId ?? '';
    }
    const etapa = this.dados.tarefa ? this.dados.tarefa.etapaEventoId : this.dados.etapaEventoId;
    return etapa ? valorDaEtapa(etapa) : '';
  }

  private focarPrimeiroInvalido(): void {
    const campo = this.elemento.nativeElement.querySelector<HTMLElement>('input.ng-invalid, textarea.ng-invalid, .mat-mdc-select.ng-invalid');
    campo?.focus();
  }

  private item(texto: string, feito: boolean, cancelado: boolean, tipoPrazo: TipoPrazo, relativo: number | null, prazo: Date | null, responsavel: string) {
    const decomposto = diasParaRelativo(relativo);
    return this.fb.nonNullable.group({
      texto: [texto, [Validators.required, Validators.pattern(/\S/)]],
      feito,
      cancelado,
      tipoPrazo,
      quantidade: this.fb.control<number | null>(decomposto.quantidade),
      unidade: decomposto.unidade as UnidadePrazo,
      sentido: decomposto.sentido as SentidoPrazo,
      prazo: this.fb.control<Date | null>(prazo),
      responsavel,
    });
  }
}

/** Evento do campo com busca: só vale quando uma opção foi escolhida (texto solto não vale). */
function eventoEscolhido(controle: AbstractControl): ValidationErrors | null {
  const valor = controle.value as EventoResumo | string | null;
  return typeof valor === 'object' && valor?.id ? null : { required: true };
}

function normalizar(texto: string): string {
  return texto.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
}
