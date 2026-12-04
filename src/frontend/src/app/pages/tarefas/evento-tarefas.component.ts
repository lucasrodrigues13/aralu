import { ExpandirTodosComponent } from '../../shared/expandir-todos.component';
import { Component, computed, inject, input, OnInit, output, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatDialog } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '../../shared/icones';
import { MatInputModule } from '@angular/material/input';
import { MatMenuModule } from '@angular/material/menu';
import { MatSelectModule } from '@angular/material/select';
import { AssistentesClient } from '../../core/assistentes.client';
import { AuthService } from '../../core/auth.service';
import { mensagemDeErro } from '../../core/mensagem-erro';
import { EtapaEvento, NegocioClient, SITUACOES_TAREFA, Tarefa } from '../../core/negocio.client';
import { ToastService } from '../../core/toast.service';
import { ConfirmaDialog } from '../../shared/confirma-dialog';
import { DIALOG, DIALOG_EM_MASSA, DIALOG_PEQUENO } from '../../shared/dialog';
import { GdDataPipe } from '../../shared/gd-data.pipe';
import { chaveResponsavel, opcoesResponsavel, OpcaoResponsavel, rotuloResponsavel } from '../../shared/responsaveis';
import { AplicarModeloDialog } from '../eventos/aplicar-modelo.dialog';
import { ChecklistTarefaComponent, progressoChecklist } from './checklist-tarefa';
import { EtapaNomeDados, EtapaNomeDialog } from './etapa-nome.dialog';
import { blocosPorServico, chaveDoBloco, FILTRO_SEM_GRUPO, ordenarPorPrazo, secoesAteEvento, tarefaNoGrupo, TipoBloco, valorDaEtapa } from './grupo-tarefa';
import { TarefaFormDialog } from './tarefa-form.dialog';
import { AdicionarTarefasEmMassaDialog } from './adicionar-tarefas-em-massa.dialog';
import { exibirPrazoRelativo } from '../../shared/prazo-modelo';
import { TarefaLeituraDialog } from './tarefa-leitura.dialog';
import { MatTooltipModule } from '@angular/material/tooltip';
import { Estado } from '../../shared/estado';

type ModoAgrupamento = 'servico' | 'prazo';

/** Onde o navegador guarda a visão escolhida na aba (SPEC-083). */
const CHAVE_MODO = 'aralu.tarefas-evento.modo';

/** Grupo da lista: uma faixa de prazo ("2 semanas antes") ou um bloco de serviço, etapa ou "Sem serviço". */
interface SecaoDaAba {
  id: string;
  rotulo: string;
  tipo: 'prazo' | TipoBloco;
  servicoId: string | null;
  etapa: EtapaEvento | null;
  tarefas: Tarefa[];
}

/**
 * Tarefas do evento dentro do Resumo (SPEC-051), com todas as ações (SPEC-003 v4). Duas visões (SPEC-083): por tempo
 * faltante (a lista agrupada pela distância até o evento) e por serviço (um bloco por serviço e por etapa do evento).
 */
@Component({
  selector: 'app-evento-tarefas',
  imports: [ExpandirTodosComponent, MatMenuModule, MatCardModule, MatButtonModule, MatIconModule, MatFormFieldModule, MatInputModule, MatSelectModule, MatCheckboxModule, GdDataPipe, ChecklistTarefaComponent, MatTooltipModule, Estado],
  template: `
    <mat-card class="cardWithShadow" id="tarefas-do-evento">
    <div class="p-6 flex flex-wrap items-center justify-between gap-4">
      <div>
        <mat-card-title role="heading" aria-level="2" class="mb-0">Tarefas do evento</mat-card-title>
        <mat-card-subtitle>Tudo o que falta fazer, por prazo ou por serviço e etapa.</mat-card-subtitle>
      </div>
    </div>
    <mat-card-content class="border-t border-border">
    @if (podeEditar()) {
      <div class="barra-lista">
        <div class="barra-lista-acoes">
          <div class="hidden sm:flex gap-2">
            <button mat-stroked-button type="button" (click)="aplicarModelo()">
              <mat-icon>playlist_add</mat-icon>
              Aplicar modelo
            </button>
            <button mat-stroked-button type="button" (click)="emMassa()">
              <mat-icon>library_add</mat-icon>
              Adicionar em massa
            </button>
            <button mat-stroked-button type="button" (click)="adicionarEtapa()">
              <mat-icon>flag</mat-icon>
              Adicionar etapa
            </button>
          </div>
          <div class="sm:hidden">
            <button mat-icon-button type="button" aria-label="Mais ações" matTooltip="Mais ações" [matMenuTriggerFor]="maisAcoes">
              <mat-icon>more_vert</mat-icon>
            </button>
            <mat-menu #maisAcoes="matMenu" xPosition="before">
              <button mat-menu-item type="button" (click)="aplicarModelo()"><mat-icon>playlist_add</mat-icon> Aplicar modelo</button>
              <button mat-menu-item type="button" (click)="emMassa()"><mat-icon>library_add</mat-icon> Adicionar em massa</button>
              <button mat-menu-item type="button" (click)="adicionarEtapa()"><mat-icon>flag</mat-icon> Adicionar etapa</button>
            </mat-menu>
          </div>
          <button mat-flat-button type="button" (click)="nova()">
            <mat-icon>add</mat-icon>
            Nova tarefa
          </button>
        </div>
      </div>
    }
    @if (somenteAtrasadas()) {
      <div class="flex items-center gap-3 rounded p-4 mb-6 bg-light-warning text-warning">
        <mat-icon>warning</mat-icon>
        <strong class="flex-1 min-w-0">Mostrando só as tarefas atrasadas.</strong>
        <button mat-stroked-button type="button" (click)="somenteAtrasadas.set(false)">Ver todas</button>
      </div>
    }
        <div class="flex flex-wrap items-end gap-4 mb-6">
            <div class="campo w-full sm:w-64">
              <mat-label class="font-semibold mb-2 block">Buscar</mat-label>
              <mat-form-field appearance="outline" class="w-full">
              <mat-icon matIconPrefix>search</mat-icon>
              <input matInput aria-label="Buscar" placeholder="Título da tarefa" [value]="buscaEvento()" (input)="buscaEvento.set($any($event.target).value)" />
            </mat-form-field>
            </div>
            <div class="campo w-full sm:w-48">
              <mat-label class="font-semibold mb-2 block">Situação</mat-label>
              <mat-form-field appearance="outline" class="w-full">
                <mat-select [value]="situacaoEvento()" (valueChange)="situacaoEvento.set($event)" aria-label="Situação">
                  <mat-option value="">Todas</mat-option>
                  @for (item of situacoes; track item.valor) { <mat-option [value]="item.valor">{{ item.rotulo }}</mat-option> }
                </mat-select>
              </mat-form-field>
            </div>
            <div class="campo w-full sm:w-48">
              <mat-label class="font-semibold mb-2 block">Responsável</mat-label>
              <mat-form-field appearance="outline" class="w-full">
                <mat-select [value]="responsavelEvento()" (valueChange)="responsavelEvento.set($event)" aria-label="Responsável">
                  <mat-option value="">Todos</mat-option>
                  @for (papel of papeis(); track papel.valor) { <mat-option [value]="papel.valor">{{ papel.rotulo }}</mat-option> }
                </mat-select>
              </mat-form-field>
            </div>
            @if (servicos().length > 0 || etapas().length > 0) {
              <div class="campo w-full sm:w-48">
                <mat-label class="font-semibold mb-2 block">Serviço</mat-label>
                <mat-form-field appearance="outline" class="w-full">
                  <mat-select [value]="servicoEvento()" (valueChange)="servicoEvento.set($event)" aria-label="Serviço">
                    <mat-option value="">Todos</mat-option>
                    <mat-option [value]="semGrupo">Sem serviço</mat-option>
                    @for (servico of servicos(); track servico.id) { <mat-option [value]="servico.id">{{ servico.nome }}</mat-option> }
                    @if (etapas().length > 0) {
                      <mat-optgroup label="Etapas">
                        @for (etapa of etapas(); track etapa.id) { <mat-option [value]="valorDaEtapa(etapa.id)">{{ etapa.nome }}</mat-option> }
                      </mat-optgroup>
                    }
                  </mat-select>
                </mat-form-field>
              </div>
            }
            <mat-checkbox class="mb-1" [checked]="soChecklist()" (change)="soChecklist.set($event.checked)">Só com checklist</mat-checkbox>
            @if (temFiltro()) {
              <button mat-stroked-button type="button" class="mb-1" (click)="limparFiltros()">
                <mat-icon>filter_alt_off</mat-icon>
                Limpar filtros
              </button>
            }
            <span class="text-sm text-muted mb-2.5 ml-auto">{{ plural(visiveisEvento().length, 'tarefa encontrada', 'tarefas encontradas') }}</span>
        </div>
        <div class="modo-agrupamento" role="radiogroup" aria-label="Agrupar tarefas por" [class.prazo]="modo() === 'prazo'">
          <span class="marcador" aria-hidden="true"></span>
          <button type="button" role="radio" [attr.aria-checked]="modo() === 'servico'" (click)="trocarModo('servico')"><mat-icon>category</mat-icon> Por serviço</button>
          <button type="button" role="radio" [attr.aria-checked]="modo() === 'prazo'" (click)="trocarModo('prazo')"><mat-icon>schedule</mat-icon> Por tempo faltante</button>
        </div>
        @if (!carregado()) {
          <app-estado titulo="Carregando" />
        } @else if (secoesEvento().length === 0) {
          <app-estado [titulo]="tarefas().length === 0 ? 'Nenhuma tarefa ainda' : 'Nada encontrado'" [texto]="tarefas().length === 0 ? undefined : 'Mude a busca ou os filtros.'" />
        } @else {
          <app-expandir-todos [abertos]="todosGruposAbertos()" (alternar)="alternarTodosGrupos()">
            {{ resumoSecoes() }} ·
            {{ plural(visiveisEvento().length, 'tarefa', 'tarefas') }}
          </app-expandir-todos>
          <!-- @container: as colunas somem pela largura do cartão, não da janela, e respondem ao menu expandido ou recolhido (SPEC-077 D6). -->
          <div class="relative @container">
            <table class="tabela agrupada">
              <thead>
                <tr>
                  <th scope="col" class="coluna-expandir"><span class="sr-only">Checklist</span></th>
                  <th scope="col" class="coluna-tarefa min-w-56">Tarefa</th>
                  <th scope="col" class="whitespace-nowrap">Prazo</th>
                  <th scope="col" class="hidden @3xl:table-cell">Serviço ou etapa</th>
                  <th scope="col" class="hidden @2xl:table-cell">Responsáveis</th>
                  <th scope="col" class="text-end! whitespace-nowrap">Ações</th>
                </tr>
              </thead>
              @for (secao of secoesEvento(); track secao.id) {
                <tbody>
                  <tr class="cabeca-grupo grupo" [class.aberto]="!grupoFechado(secao.id)" (click)="alternarGrupo(secao.id)">
                    <td colspan="6">
                      @if (secao.tipo === 'prazo') {
                        <button type="button" class="grupo-cabecalho" [attr.aria-expanded]="!grupoFechado(secao.id)">
                          <mat-icon class="seta">expand_more</mat-icon>
                          <span class="grupo-texto nome-grupo">{{ secao.rotulo }}</span>
                          <span class="contagem-grupo">
                            {{ plural(secao.tarefas.length, 'tarefa', 'tarefas') }}
                          </span>
                        </button>
                      } @else {
                        <!-- Bloco de serviço, etapa ou "Sem serviço" (SPEC-083): as ações ficam ao lado do botão de recolher. -->
                        <div class="grupo-cabecalho com-acoes">
                          <button type="button" class="grupo-alternar" [attr.aria-expanded]="!grupoFechado(secao.id)">
                            <mat-icon class="seta">expand_more</mat-icon>
                            <span class="grupo-texto">
                              <span class="nome-grupo">{{ secao.rotulo }}</span>
                              @if (secao.etapa) { <span class="etiqueta neutro ml-2">Etapa</span> }
                            </span>
                            <span class="contagem-grupo">
                              {{ plural(secao.tarefas.length, 'tarefa', 'tarefas') }}
                            </span>
                          </button>
                          @if (podeEditar()) {
                            <div class="grupo-acoes" (click)="$event.stopPropagation()">
                              <button mat-stroked-button type="button" [attr.aria-label]="'Nova tarefa em ' + secao.rotulo" (click)="nova(secao)"><mat-icon>add</mat-icon> Tarefa</button>
                              @if (secao.etapa; as etapa) {
                                <button mat-icon-button type="button" aria-label="Ações da etapa" matTooltip="Ações da etapa" [matMenuTriggerFor]="menuEtapa"><mat-icon>more_vert</mat-icon></button>
                                <mat-menu #menuEtapa="matMenu" xPosition="before">
                                  <button mat-menu-item type="button" (click)="renomearEtapa(etapa)"><mat-icon>edit</mat-icon> Renomear</button>
                                  <button mat-menu-item type="button" (click)="removerEtapa(etapa)"><mat-icon>delete</mat-icon> Remover</button>
                                </mat-menu>
                              }
                            </div>
                          }
                        </div>
                      }
                    </td>
                  </tr>
                  @if (!grupoFechado(secao.id) && secao.tarefas.length === 0) {
                    <tr class="linha-vazia">
                      <td colspan="6" class="text-sm text-muted">{{ secao.etapa ? 'Nenhuma tarefa nesta etapa.' : 'Nenhuma tarefa neste serviço.' }}</td>
                    </tr>
                  }
                  @if (!grupoFechado(secao.id)) {
                    @for (tarefa of secao.tarefas; track tarefa.id) {
                      <tr class="linha-tarefa" [class.com-detalhe]="aberta(tarefa)" (click)="ler(tarefa)">
                        <td class="coluna-expandir" (click)="$event.stopPropagation()">
                          @if (tarefa.checklist.length > 0) {
                            <button
                              mat-icon-button
                              type="button"
                              class="seta"
                              [class.aberta]="aberta(tarefa)"
                              [attr.aria-expanded]="aberta(tarefa)"
                              [attr.aria-label]="(aberta(tarefa) ? 'Recolher' : 'Expandir') + ' checklist de ' + tarefa.titulo"
                              [matTooltip]="(aberta(tarefa) ? 'Recolher' : 'Expandir') + ' checklist de ' + tarefa.titulo"
                              (click)="alternar(tarefa)"
                            >
                              <mat-icon>chevron_right</mat-icon>
                            </button>
                          }
                        </td>
                        <td class="coluna-tarefa min-w-56">
                          <div class="titulo-tarefa" [class.concluida]="tarefa.situacao === 'Concluida'">
                            <mat-checkbox
                              class="concluir"
                              [checked]="tarefa.situacao === 'Concluida'"
                              [disabled]="!tarefa.eventoEmAndamento || concluindo() === tarefa.id"
                              [attr.aria-label]="(tarefa.situacao === 'Concluida' ? 'Reabrir tarefa: ' : 'Marcar como concluída: ') + tarefa.titulo"
                              (click)="$event.stopPropagation()"
                              (change)="concluir(tarefa, $event.checked)"
                            />
                            <span class="ponto" [class]="'ponto ' + corSituacao(tarefa.situacao)" [title]="rotulo(tarefa.situacao)"></span>
                            <span class="sr-only">{{ rotulo(tarefa.situacao) }}:</span>
                            <div class="texto-tarefa">
                              <button type="button" class="link-nome neutro" (click)="$event.stopPropagation(); ler(tarefa)">{{ tarefa.titulo }}</button>
                              @if (tarefa.checklist.length > 0) {
                                <span class="block text-xs text-muted">
                                  <span class="progresso"><mat-icon>checklist</mat-icon>{{ progresso(tarefa).feitos }}/{{ progresso(tarefa).total }}</span>
                                </span>
                              }
                            </div>
                          </div>
                        </td>
                        <td class="prazo" data-rotulo="Prazo">
                          {{ tarefa.prazo ? (tarefa.prazo | gdData) : (tarefa.prazoRelativo != null ? '' : '—') }}
                          @if (tarefa.prazoRelativo != null) { <span class="block text-xs text-muted">{{ prazoRelativoTexto(tarefa.prazoRelativo) }}</span> }
                          @if (prazoBadge(tarefa); as badge) {
                            <span class="ml-2 etiqueta" [class]="badge.classe">{{ badge.rotulo }}</span>
                          }
                        </td>
                        <td class="campo-servico hidden @3xl:table-cell" [attr.data-rotulo]="tarefa.servico || !tarefa.etapa ? 'Serviço' : 'Etapa'" [class.vazio]="!tarefa.servico && !tarefa.etapa">{{ tarefa.servico ?? tarefa.etapa ?? '—' }}</td>
                        <td class="campo-responsaveis hidden @2xl:table-cell" data-rotulo="Responsáveis" [class.vazio]="tarefa.responsaveis.length === 0">{{ nomesResponsaveis(tarefa) }}</td>
                        <td class="acoes text-end! whitespace-nowrap" (click)="$event.stopPropagation()">
                          @if (tarefa.eventoEmAndamento) {
                            <button mat-icon-button type="button" aria-label="Editar" matTooltip="Editar" (click)="editar(tarefa)"><mat-icon>edit</mat-icon></button>
                          }
                          <button mat-icon-button type="button" aria-label="Excluir" matTooltip="Excluir" (click)="excluir()"><mat-icon>delete</mat-icon></button>
                        </td>
                      </tr>
                      @if (aberta(tarefa)) {
                        <tr class="linha-detalhe">
                          <td class="detalhe" colspan="6">
                            <app-checklist-tarefa [tarefa]="tarefa" [opcoes]="papeis()" [editavel]="tarefa.eventoEmAndamento" (mudou)="atualizar($event)" />
                          </td>
                        </tr>
                      }
                    }
                  }
                </tbody>
              }
            </table>
          </div>
        }
    </mat-card-content>
    </mat-card>
  `,
  styles: `
    tr { cursor: pointer; }
    .coluna-expandir { width: 40px; padding-right: 0 !important; }
    button.seta { width: 32px; height: 32px; padding: 4px; color: var(--mat-sys-surface-container-lowest); }
    button.seta mat-icon { transition: transform 0.15s; }
    button.seta.aberta mat-icon { transform: rotate(90deg); }
    .progresso { display: inline-flex; align-items: center; gap: 2px; vertical-align: middle; }
    .progresso mat-icon { font-size: 14px; width: 14px; height: 14px; }
    tr.com-detalhe td { border-bottom-color: transparent !important; }
    tr.linha-detalhe { cursor: default; }
    tr.linha-detalhe.fechada { display: none; }
    tr.linha-detalhe:hover td { background: transparent !important; }
    td.detalhe { padding: 0 0 12px 40px !important; }
    .agrupada tr.cabeca-grupo td { padding: 0 !important; background: color-mix(in oklab, var(--mat-sys-surface-bright) 60%, transparent); border-bottom: 1px solid var(--mat-sys-outline-variant); }
    .agrupada tr.cabeca-grupo:hover td { background: var(--mat-sys-surface-bright) !important; }
    tr.linha-vazia { cursor: default; }
    tr.linha-vazia td { padding-left: 52px !important; }
    tr.linha-vazia:hover td { background: transparent !important; }
    .agrupada tr.cabeca-grupo .grupo-cabecalho.com-acoes { cursor: pointer; }
    .nome-grupo { font-size: 13px; font-weight: 600; letter-spacing: 0.02em; text-transform: uppercase; }
    .contagem-grupo { display: inline-flex; align-items: center; gap: 4px; font-size: 13px; color: var(--mat-sys-surface-container-lowest); }
    .titulo-tarefa { display: flex; align-items: flex-start; gap: 10px; }
    .titulo-tarefa .concluir { flex-shrink: 0; margin: -10px -6px -10px -10px; }
    .titulo-tarefa.concluida .texto-tarefa { color: var(--mat-sys-surface-container-lowest); text-decoration: line-through; }
    .ponto { flex-shrink: 0; width: 10px; height: 10px; margin-top: 5px; border-radius: 50%; background: var(--mat-sys-surface-container-lowest); }
    .ponto.ok { background: var(--success-color); }
    .ponto.erro { background: var(--mat-sys-error); }
    .ponto.info { background: var(--info-color); }
    .ponto.alerta { background: var(--warning-color); }
    td.prazo { white-space: nowrap; }

    /*
     * Celular (card #111): abaixo de 640px de largura do cartão a tabela vira lista de cartões. Cada tarefa mostra título,
     * ações, prazo e, quando há, serviço e responsáveis (que na tabela estreita ficavam escondidos). A largura é a do
     * cartão (@container), como as colunas que já somem pela largura (SPEC-077 D6).
     */
    @container (max-width: 639px) {
      table.agrupada, table.agrupada tbody { display: block; }
      table.agrupada thead { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
      table.agrupada tr.cabeca-grupo, table.agrupada tr.cabeca-grupo td { display: block; }
      table.agrupada tr.linha-tarefa {
        display: grid;
        grid-template-columns: 32px minmax(0, 1fr) auto;
        column-gap: 8px;
        row-gap: 4px;
        padding: 12px 0;
        border-bottom: 1px solid var(--mat-sys-outline-variant);
      }
      table.agrupada tr.linha-tarefa.com-detalhe { border-bottom-color: transparent; }
      table.agrupada tr.linha-tarefa > td { display: block; min-width: 0; padding: 0; border: 0; }
      table.agrupada tr.linha-tarefa > td.coluna-expandir { grid-column: 1; grid-row: 1 / span 4; width: auto; }
      table.agrupada tr.linha-tarefa > td.coluna-tarefa { grid-column: 2; grid-row: 1; }
      table.agrupada tr.linha-tarefa > td.acoes { grid-column: 3; grid-row: 1; margin: -8px 0; }
      table.agrupada tr.linha-tarefa > td.prazo,
      table.agrupada tr.linha-tarefa > td.campo-servico,
      table.agrupada tr.linha-tarefa > td.campo-responsaveis { grid-column: 2 / 4; font-size: 13px; white-space: normal; }
      table.agrupada tr.linha-tarefa > td.campo-servico.vazio,
      table.agrupada tr.linha-tarefa > td.campo-responsaveis.vazio { display: none; }
      table.agrupada tr.linha-tarefa > td[data-rotulo]::before { content: attr(data-rotulo) ": "; font-weight: 600; }
      table.agrupada tr.linha-detalhe, table.agrupada tr.linha-detalhe td { display: block; }
      table.agrupada tr.linha-vazia, table.agrupada tr.linha-vazia td { display: block; }
      table.agrupada tr.linha-vazia td { padding: 12px 0 12px 40px !important; border-bottom: 1px solid var(--mat-sys-outline-variant); }
      table.agrupada td.detalhe { padding: 0 0 12px 40px !important; }
    }
  `,
})
export class EventoTarefasComponent implements OnInit {
  readonly eventoId = input.required<string>();
  /** Avisa o Resumo quando algo mudou (os cartões de contagem se refazem). */
  readonly mudou = output<void>();
  private readonly negocio = inject(NegocioClient);
  private readonly dialog = inject(MatDialog);
  private readonly toast = inject(ToastService);
  private readonly assistentes = inject(AssistentesClient);
  private readonly auth = inject(AuthService);
  protected readonly situacoes = SITUACOES_TAREFA;
  protected readonly papeis = signal<OpcaoResponsavel[]>(opcoesResponsavel([], this.auth.ehAssistente() ? 'Dona da conta' : 'Eu'));
  protected readonly tarefas = signal<Tarefa[]>([]);
  protected readonly carregado = signal(false);
  protected readonly podeEditar = signal(false);
  protected readonly somenteAtrasadas = signal(false);
  protected readonly dataEvento = signal<string | null>(null);
  protected readonly buscaEvento = signal('');
  protected readonly situacaoEvento = signal('');
  protected readonly responsavelEvento = signal('');
  protected readonly servicoEvento = signal('');
  protected readonly soChecklist = signal(false);
  private readonly gruposFechados = signal<ReadonlySet<string>>(new Set());
  /** Blocos abertos na visão por serviço, que começa com todos recolhidos (como no editor de modelo). */
  private readonly blocosAbertos = signal<ReadonlySet<string>>(new Set());
  /** Visão da lista (SPEC-083): por tempo faltante é a inicial; a escolha fica guardada no navegador. */
  protected readonly modo = signal<ModoAgrupamento>(modoGuardado());
  protected readonly etapas = signal<EtapaEvento[]>([]);
  private readonly servicosDoEvento = signal<{ id: string; nome: string }[]>([]);
  protected readonly semGrupo = FILTRO_SEM_GRUPO;
  protected readonly valorDaEtapa = valorDaEtapa;
  protected readonly visiveisEvento = computed(() => {
    const termo = this.buscaEvento().trim().toLocaleLowerCase('pt');
    const servico = this.servicoEvento();
    const base = this.somenteAtrasadas() ? this.tarefas().filter(atrasada) : this.tarefas();
    return base.filter((tarefa) =>
      (!termo || tarefa.titulo.toLocaleLowerCase('pt').includes(termo))
      && (!this.situacaoEvento() || tarefa.situacao === this.situacaoEvento())
      && (!this.responsavelEvento() || tarefa.responsaveis.some((item) => chaveResponsavel(item) === this.responsavelEvento()))
      && tarefaNoGrupo(tarefa, servico)
      && (!this.soChecklist() || tarefa.checklist.length > 0));
  });
  protected readonly secoesEvento = computed<SecaoDaAba[]>(() => {
    if (this.modo() === 'prazo') {
      return secoesAteEvento(this.visiveisEvento(), this.dataEvento())
        .map((secao) => ({ ...secao, tipo: 'prazo' as const, servicoId: null, etapa: null }));
    }
    // Por serviço: serviços na ordem do evento, etapas na ordem de criação e "Sem serviço" por último. Sem filtro, o
    // serviço e a etapa sem tarefa aparecem mesmo assim; filtrando, só fica o bloco com tarefa encontrada.
    return blocosPorServico(ordenarPorPrazo(this.visiveisEvento()), this.servicos(), this.etapas(), {
      idDoServico: (servico) => servico.id,
      nomeDoServico: (servico) => servico.nome,
      idDaEtapa: (etapa) => etapa.id,
      nomeDaEtapa: (etapa) => etapa.nome,
      grupoDaTarefa: (tarefa) => ({ servicoId: tarefa.servicoEventoId, etapaId: tarefa.etapaEventoId }),
      ocultarVazios: this.temFiltro(),
    }).map((bloco) => ({ id: bloco.chave, rotulo: bloco.nome, tipo: bloco.tipo, servicoId: bloco.servico?.id ?? null, etapa: bloco.etapa, tarefas: bloco.tarefas }));
  });
  /** Serviços do evento, na ordem dele; os que só aparecem nas tarefas entram no fim. */
  protected readonly servicos = computed(() => {
    const vistos = new Map<string, string>(this.servicosDoEvento().map((servico) => [servico.id, servico.nome]));
    for (const tarefa of this.tarefas()) {
      if (tarefa.servicoEventoId && tarefa.servico && !vistos.has(tarefa.servicoEventoId)) vistos.set(tarefa.servicoEventoId, tarefa.servico);
    }
    return [...vistos.entries()].map(([id, nome]) => ({ id, nome }));
  });
  private readonly abertas = signal<ReadonlySet<string>>(new Set());
  protected readonly progresso = progressoChecklist;

  ngOnInit(): void {
    this.assistentes.nomes().subscribe({
      next: (nomes) => this.papeis.set(opcoesResponsavel(nomes, this.auth.ehAssistente() ? 'Dona da conta' : 'Eu', nomes.map((item) => `Assistente:${item.id}`))),
      error: () => undefined,
    });
    this.carregar();
  }

  /** O evento diz se dá para editar, a data (visão por tempo faltante) e os serviços (visão por serviço). */
  private carregarEvento(): void {
    this.negocio.evento(this.eventoId()).subscribe({
      next: (evento) => {
        this.podeEditar.set(evento.situacao === 'EmAndamento');
        this.dataEvento.set(evento.data ?? null);
        this.servicosDoEvento.set((evento.servicos ?? []).map((servico) => ({ id: servico.id, nome: servico.nome })));
      },
      error: () => this.podeEditar.set(false),
    });
    this.negocio.etapasDoEvento(this.eventoId()).subscribe({
      next: (etapas) => this.etapas.set(etapas),
      error: () => undefined,
    });
  }

  /** Refaz a lista (o Resumo chama depois de aplicar um modelo). */
  recarregar(): void {
    this.carregar();
  }

  /** Chamado pelo Resumo (alerta de tarefas atrasadas): filtra e leva a lista para a tela. */
  mostrarAtrasadas(): void {
    this.somenteAtrasadas.set(true);
    document.getElementById('tarefas-do-evento')?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
  }

  /** Chamado pelo cartão Tarefas do Resumo: só leva a lista para a tela. */
  irParaLista(): void {
    document.getElementById('tarefas-do-evento')?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
  }

  protected readonly temFiltro = computed(() => !!(this.buscaEvento().trim() || this.situacaoEvento() || this.responsavelEvento() || this.servicoEvento() || this.soChecklist() || this.somenteAtrasadas()));

  protected limparFiltros(): void {
    this.buscaEvento.set('');
    this.situacaoEvento.set('');
    this.responsavelEvento.set('');
    this.servicoEvento.set('');
    this.soChecklist.set(false);
    this.somenteAtrasadas.set(false);
  }

  /** Atrasada em vermelho, para hoje em amarelo; prazo futuro, sem prazo ou concluída não ganham badge. */
  protected prazoBadge(tarefa: Tarefa): { rotulo: string; classe: string } | null {
    if (atrasada(tarefa)) return { rotulo: 'Atrasada', classe: 'bg-light-error text-error' };
    if (tarefa.situacao !== 'Concluida' && tarefa.prazo && tarefa.prazo.slice(0, 10) === hojeIso()) return { rotulo: 'Hoje', classe: 'bg-light-warning text-warning' };
    return null;
  }

  protected rotulo(situacao: string): string {
    return this.situacoes.find((item) => item.valor === situacao)?.rotulo ?? situacao;
  }

  protected nomesResponsaveis(tarefa: Tarefa): string {
    return tarefa.responsaveis.map((item) => rotuloResponsavel(item, this.papeis())).join(', ');
  }

  protected plural(n: number, um: string, varios: string): string {
    return `${n} ${n === 1 ? um : varios}`;
  }

  protected corSituacao(situacao: string): string {
    if (situacao === 'Concluida') return 'ok';
    if (situacao === 'Atrasada') return 'erro';
    if (situacao === 'EmAndamento') return 'info';
    return 'alerta';
  }

  protected readonly todosGruposAbertos = computed(() => this.secoesEvento().every((secao) => !this.grupoFechado(secao.id)));

  protected alternarTodosGrupos(): void {
    const ids = this.secoesEvento().map((secao) => secao.id);
    if (this.modo() === 'servico') this.blocosAbertos.set(this.todosGruposAbertos() ? new Set() : new Set(ids));
    else this.gruposFechados.set(this.todosGruposAbertos() ? new Set(ids) : new Set());
  }

  /** Por tempo faltante os grupos começam abertos; por serviço, recolhidos, e abrem sozinhos enquanto há filtro. */
  protected grupoFechado(id: string): boolean {
    if (this.modo() === 'servico') return !this.temFiltro() && !this.blocosAbertos().has(id);
    return this.gruposFechados().has(id);
  }

  protected alternarGrupo(id: string): void {
    (this.modo() === 'servico' ? this.blocosAbertos : this.gruposFechados).update((atual) => {
      const proximo = new Set(atual);
      if (!proximo.delete(id)) proximo.add(id);
      return proximo;
    });
  }

  protected trocarModo(modo: ModoAgrupamento): void {
    if (this.modo() === modo) return;
    this.modo.set(modo);
    try {
      localStorage.setItem(CHAVE_MODO, modo);
    } catch {
      // Sem armazenamento (navegação privada): a escolha vale só para esta visita.
    }
  }

  /** "2 serviços · 1 etapa" (ou os grupos de prazo) no cabeçalho da lista. */
  protected resumoSecoes(): string {
    const secoes = this.secoesEvento();
    if (this.modo() === 'prazo') return this.plural(secoes.length, 'grupo', 'grupos');
    const etapas = secoes.filter((secao) => secao.tipo === 'etapa').length;
    const servicos = secoes.filter((secao) => secao.tipo === 'servico').length;
    return [servicos > 0 || etapas === 0 ? this.plural(servicos, 'serviço', 'serviços') : '', etapas > 0 ? this.plural(etapas, 'etapa', 'etapas') : '']
      .filter((parte) => parte).join(' · ');
  }

  // ---------------------------------------------------------------- Etapas do evento (SPEC-083)

  protected adicionarEtapa(): void {
    this.pedirNomeDaEtapa({ existentes: this.etapas().map((etapa) => etapa.nome) }, (nome) => {
      this.negocio.criarEtapaEvento(this.eventoId(), nome).subscribe({
        next: (etapa) => {
          this.etapas.update((lista) => [...lista, etapa]);
          // A etapa só aparece como bloco na visão por serviço.
          this.trocarModo('servico');
          this.blocosAbertos.update((atual) => new Set(atual).add(chaveDoBloco('etapa', etapa.id)));
          this.toast.sucesso('Etapa adicionada.');
        },
        error: (erro: unknown) => this.toast.erro(mensagemDeErro(erro)),
      });
    });
  }

  protected renomearEtapa(etapa: EtapaEvento): void {
    const outras = this.etapas().filter((item) => item.id !== etapa.id).map((item) => item.nome);
    this.pedirNomeDaEtapa({ nome: etapa.nome, existentes: outras }, (nome) => {
      this.negocio.renomearEtapaEvento(this.eventoId(), etapa.id, nome).subscribe({
        next: () => {
          this.toast.sucesso('Etapa renomeada.');
          this.carregar();
        },
        error: (erro: unknown) => this.toast.erro(mensagemDeErro(erro)),
      });
    });
  }

  /** Remover a etapa nunca exclui tarefa: as dela ficam em "Sem serviço". */
  protected removerEtapa(etapa: EtapaEvento): void {
    const quantas = this.tarefas().filter((tarefa) => tarefa.etapaEventoId === etapa.id).length;
    const destino = quantas === 0
      ? 'Ela não tem tarefas.'
      : `${quantas === 1 ? 'A tarefa dela fica' : `As ${quantas} tarefas dela ficam`} em Sem serviço; nenhuma tarefa é excluída.`;
    this.dialog.open(ConfirmaDialog, {
      ...DIALOG_PEQUENO,
      data: { titulo: 'Remover etapa', texto: `Remover a etapa "${etapa.nome}"? ${destino}`, confirmar: 'Remover', destrutivo: true },
    }).afterClosed().subscribe((confirmou) => {
      if (!confirmou) return;
      this.negocio.removerEtapaEvento(this.eventoId(), etapa.id).subscribe({
        next: () => {
          if (this.servicoEvento() === valorDaEtapa(etapa.id)) this.servicoEvento.set('');
          this.toast.sucesso('Etapa removida.');
          this.carregar();
        },
        error: (erro: unknown) => this.toast.erro(mensagemDeErro(erro)),
      });
    });
  }

  private pedirNomeDaEtapa(dados: EtapaNomeDados, aoConfirmar: (nome: string) => void): void {
    this.dialog.open(EtapaNomeDialog, { ...DIALOG_PEQUENO, data: dados }).afterClosed().subscribe((nome?: string) => {
      if (nome) aoConfirmar(nome);
    });
  }

  protected aberta(tarefa: Tarefa): boolean {
    return this.abertas().has(tarefa.id);
  }

  protected alternar(tarefa: Tarefa): void {
    this.abertas.update((atual) => {
      const proximo = new Set(atual);
      if (!proximo.delete(tarefa.id)) proximo.add(tarefa.id);
      return proximo;
    });
  }

  protected atualizar(tarefa: Tarefa): void {
    this.tarefas.update((lista) => lista.map((item) => (item.id === tarefa.id ? tarefa : item)));
    this.mudou.emit();
  }

  protected readonly concluindo = signal<string | null>(null);

  /** Marca a tarefa como concluída ou a reabre; o Resumo refaz os cartões de contagem. */
  protected concluir(tarefa: Tarefa, concluida: boolean, desfazendo = false): void {
    this.concluindo.set(tarefa.id);
    this.negocio.concluirTarefa(tarefa.id, concluida).subscribe({
      next: (atual) => {
        this.concluindo.set(null);
        this.atualizar(atual);
        // Concluiu: oferece desfazer por 5 s (reabrir pelo aviso não oferece desfazer de novo).
        if (concluida && !desfazendo) {
          this.toast.desfazer('Tarefa concluída', () => this.concluir(atual, false, true));
        }
      },
      error: (erro: unknown) => {
        this.concluindo.set(null);
        this.toast.erro(mensagemDeErro(erro));
        this.carregar();
      },
    });
  }

  /** Adicionar tarefas em massa (SPEC-003 v5, item 6). */
  protected emMassa(): void {
    this.dialog.open(AdicionarTarefasEmMassaDialog, { ...DIALOG_EM_MASSA, data: { modo: 'evento', eventoId: this.eventoId() } }).afterClosed().subscribe((salvo) => {
      if (salvo) this.carregar();
    });
  }

  protected prazoRelativoTexto(dias: number): string {
    return exibirPrazoRelativo(dias);
  }

  /** Nova tarefa; pelo "+ Tarefa" de um bloco, o formulário já abre apontando para o serviço ou a etapa dele. */
  protected nova(secao?: SecaoDaAba): void {
    const data: { eventoId: string; servicoEventoId?: string; etapaEventoId?: string } = { eventoId: this.eventoId() };
    if (secao?.servicoId) data.servicoEventoId = secao.servicoId;
    if (secao?.etapa) data.etapaEventoId = secao.etapa.id;
    this.dialog.open(TarefaFormDialog, { ...DIALOG, data }).afterClosed().subscribe((salvo) => {
      // Mesmo cancelando, o formulário pode ter criado uma etapa ("+ Adicionar etapa").
      if (!salvo) {
        this.carregarEvento();
        return;
      }
      if (secao && secao.tipo !== 'prazo') this.blocosAbertos.update((atual) => new Set(atual).add(secao.id));
      this.carregar();
    });
  }

  protected ler(tarefa: Tarefa): void {
    this.dialog.open(TarefaLeituraDialog, { ...DIALOG, data: tarefa }).afterClosed().subscribe((acao) => {
      if (acao === 'editar') this.editar(tarefa);
      if (acao === 'mudou') this.carregar();
    });
  }

  protected editar(tarefa: Tarefa): void {
    this.dialog.open(TarefaFormDialog, { ...DIALOG, data: { eventoId: tarefa.eventoId, tarefa } }).afterClosed().subscribe((salvo) => {
      // Mesmo cancelando, o formulário pode ter criado uma etapa ("+ Adicionar etapa").
      if (salvo) this.carregar();
      else this.carregarEvento();
    });
  }

  protected aplicarModelo(): void {
    this.negocio.evento(this.eventoId()).subscribe({
      next: (evento) => {
        this.dialog.open(AplicarModeloDialog, {
          ...DIALOG,
          data: { eventoId: this.eventoId(), tipo: evento.tipo },
        }).afterClosed().subscribe((ok) => {
          if (ok) this.carregar();
        });
      },
      error: (erro: unknown) => this.toast.erro(mensagemDeErro(erro)),
    });
  }

  protected excluir(): void {
    this.dialog.open(ConfirmaDialog, {
      ...DIALOG_PEQUENO,
      data: { titulo: 'Excluir tarefa', texto: 'Confirma a exclusão desta tarefa?', confirmar: 'Excluir', destrutivo: true },
    }).afterClosed().subscribe((confirmou) => {
      if (confirmou) this.toast.erro('A exclusão ainda não está disponível neste fluxo.');
    });
  }

  private carregar(): void {
    // Serviços e etapas mudam junto com as tarefas (aplicar modelo, cadastrar serviço pelo formulário).
    this.carregarEvento();
    this.negocio.tarefasDoEvento(this.eventoId()).subscribe({
      next: (tarefas) => {
        this.tarefas.set(tarefas);
        this.carregado.set(true);
        this.mudou.emit();
      },
      error: (erro: unknown) => { this.carregado.set(true); this.toast.erro(mensagemDeErro(erro)); },
    });
  }
}

function modoGuardado(): ModoAgrupamento {
  try {
    return localStorage.getItem(CHAVE_MODO) === 'servico' ? 'servico' : 'prazo';
  } catch {
    return 'prazo';
  }
}

/** Mesma regra do resumo do evento: não concluída e marcada como atrasada ou com prazo vencido. */
function atrasada(tarefa: Tarefa): boolean {
  if (tarefa.situacao === 'Concluida') return false;
  if (tarefa.situacao === 'Atrasada') return true;
  return !!tarefa.prazo && tarefa.prazo.slice(0, 10) < hojeIso();
}

function hojeIso(): string {
  const hoje = new Date();
  return `${hoje.getFullYear()}-${String(hoje.getMonth() + 1).padStart(2, '0')}-${String(hoje.getDate()).padStart(2, '0')}`;
}
