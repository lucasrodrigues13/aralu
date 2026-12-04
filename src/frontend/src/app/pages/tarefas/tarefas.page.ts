import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatCardModule } from '@angular/material/card';
import { MatDialog } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '../../shared/icones';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatPaginatorModule } from '@angular/material/paginator';
import { MatTableModule } from '@angular/material/table';
import { mensagemDeErro } from '../../core/mensagem-erro';
import { AssistentesClient } from '../../core/assistentes.client';
import { AuthService } from '../../core/auth.service';
import { NegocioClient, PagamentosFornecedoresAtrasados, PeriodoTarefa, SITUACOES_TAREFA, Tarefa } from '../../core/negocio.client';
import { opcoesResponsavel, OpcaoResponsavel, rotuloResponsavel } from '../../shared/responsaveis';
import { ToastService } from '../../core/toast.service';
import { DIALOG, DIALOG_PEQUENO } from '../../shared/dialog';
import { ConfirmaDialog } from '../../shared/confirma-dialog';
import { CampoDataComponent } from '../../shared/campo-data';
import { deDataParaIso, formatarDiaCurto, hojeEmBrasilia, somarDiasIso } from '../../shared/data';
import { GdDataPipe } from '../../shared/gd-data.pipe';
import { GdDinheiroPipe } from '../../shared/gd-dinheiro.pipe';
import { colunasPorDia, filtrarTarefas, FiltroTarefasLista, valorDaEtapa } from './grupo-tarefa';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { TarefaFormDialog } from './tarefa-form.dialog';
import { TarefaLeituraDialog } from './tarefa-leitura.dialog';
import { ChecklistTarefaComponent, progressoChecklist } from './checklist-tarefa';
import { MatTooltipModule } from '@angular/material/tooltip';
import { Estado } from '../../shared/estado';
import { Paginacao } from '../../shared/paginacao';

@Component({
  selector: 'app-tarefas',
  imports: [RouterLink, ReactiveFormsModule, MatCardModule, MatButtonModule, MatButtonToggleModule, MatIconModule, MatTableModule, MatPaginatorModule, MatFormFieldModule, MatInputModule, MatSelectModule, GdDataPipe, GdDinheiroPipe, CampoDataComponent, ChecklistTarefaComponent, MatCheckboxModule, MatTooltipModule, Estado],
  template: `
    <mat-card class="cardWithShadow">
    <div class="p-6 flex flex-wrap items-center justify-between gap-4">
      <div>
        <mat-card-title role="heading" aria-level="2" class="mb-0">Tarefas</mat-card-title>
        <mat-card-subtitle>Tarefas de todos os eventos da assessoria.</mat-card-subtitle>
      </div>
    </div>
    <mat-card-content class="border-t border-border">
    <div class="barra-lista">
      <div class="barra-lista-filtros">
        <!-- Atalhos de período (SPEC-074): a lista vem do servidor já filtrada; a tela não recalcula o período. -->
        <mat-button-toggle-group class="periodo-atalhos" [value]="periodo()" (change)="mudarPeriodo($event.value)" aria-label="Período">
          <mat-button-toggle value="todas">Todas</mat-button-toggle>
          <mat-button-toggle value="atrasadas">Atrasadas</mat-button-toggle>
          <mat-button-toggle value="hoje">Hoje</mat-button-toggle>
          <mat-button-toggle value="7-dias" aria-label="Próximos 7 dias"><span class="max-sm:hidden">Próximos 7 dias</span><span class="sm:hidden">7 dias</span></mat-button-toggle>
        </mat-button-toggle-group>
      </div>
      <div class="barra-lista-acoes">
        <button
          mat-stroked-button
          type="button"
          aria-controls="filtros-tarefas"
          [attr.aria-expanded]="filtrosAbertos()"
          (click)="filtrosAbertos.set(!filtrosAbertos())"
        >
          <mat-icon aria-hidden="true">filter_list</mat-icon>
          {{ filtrosAtivos() > 0 ? 'Filtros (' + filtrosAtivos() + ')' : 'Filtros' }}
        </button>
        <button mat-flat-button type="button" (click)="nova()">
          <mat-icon>add</mat-icon>
          Nova tarefa
        </button>
      </div>
      @if (periodo() !== 'todas') {
        <p class="text-sm text-muted m-0 w-full">Só tarefas não concluídas de eventos em andamento.</p>
      }
    </div>
    <!-- SPEC-074 D11: parcelas de fornecedor vencidas e não pagas, só em Atrasadas. Os filtros e a visão não se aplicam. -->
    @if (periodo() === 'atrasadas' && pagamentosAtrasados(); as pagamentos) {
      <mat-card class="border! border-border! shadow-none! mb-6" id="pagamentos-atrasados">
        <div class="p-4 max-sm:p-3">
          <h2 class="text-base font-semibold m-0">Pagamentos a fornecedores atrasados</h2>
          <p class="text-sm text-muted m-0 mt-1">Parcelas vencidas e não pagas. Marque como pago no Financeiro do evento.</p>
          <div class="relative overflow-auto mt-4">
            <table class="tabela">
              <thead>
                <tr><th scope="col" class="max-sm:px-1! [overflow-wrap:break-word]!">Evento</th><th scope="col" class="max-sm:px-1! [overflow-wrap:break-word]!">Vencimento</th><th scope="col" class="max-sm:px-1! text-end! [overflow-wrap:break-word]!">Valor</th></tr>
              </thead>
              <tbody>
                @for (item of pagamentos.parcelas; track $index) {
                  <tr>
                    <td class="max-sm:px-1! [overflow-wrap:break-word]!">
                      <a [routerLink]="['/eventos', item.eventoId, 'dinheiro']">{{ item.evento }}</a>
                      <span class="block text-xs text-muted">{{ item.fornecedor }} · {{ item.servico }}</span>
                    </td>
                    <td class="max-sm:px-1! whitespace-nowrap">{{ diaCurto(item.vencimento) }}<span class="block text-xs text-muted">{{ item.parcela }}</span></td>
                    <td class="max-sm:px-1! text-end!"><span class="valor">{{ item.valor | gdDinheiro }}</span></td>
                  </tr>
                }
                <tr class="font-semibold">
                  <td colspan="2" class="max-sm:px-1!">Total · {{ pagamentos.quantidade }} {{ pagamentos.quantidade === 1 ? 'parcela' : 'parcelas' }}</td>
                  <td class="max-sm:px-1! text-end!"><span class="valor">{{ pagamentos.total | gdDinheiro }}</span></td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </mat-card>
    }
    <!-- Os filtros ficam recolhidos para a lista aparecer logo; o botão Filtros mostra quantos estão ligados (card #137). -->
    <form id="filtros-tarefas" class="flex flex-wrap items-end gap-4 mb-6" [class.hidden]="!filtrosAbertos()" [formGroup]="filtro" (ngSubmit)="aplicarFiltro()">
      <div class="campo w-full sm:w-48">
        <mat-label class="font-semibold mb-2 block">Situação</mat-label>
        <mat-form-field appearance="outline" subscriptSizing="dynamic" class="w-full">
        <mat-select [attr.aria-label]="'Situação'" formControlName="situacao">
          <mat-option value="">Todas</mat-option>
          @for (item of situacoes; track item.valor) { <mat-option [value]="item.valor">{{ item.rotulo }}</mat-option> }
        </mat-select>
      </mat-form-field>
      </div>
      <div class="campo w-full sm:w-48">
        <mat-label class="font-semibold mb-2 block">Evento</mat-label>
        <mat-form-field appearance="outline" subscriptSizing="dynamic" class="w-full">
          <mat-select [attr.aria-label]="'Evento'" formControlName="eventoId">
            <mat-option value="">Todos</mat-option>
            @for (evento of eventos(); track evento.id) { <mat-option [value]="evento.id">{{ evento.nome }}</mat-option> }
          </mat-select>
        </mat-form-field>
      </div>
        <div class="campo w-full sm:w-48">
          <mat-label class="font-semibold mb-2 block">Responsável</mat-label>
          <mat-form-field appearance="outline" subscriptSizing="dynamic" class="w-full">
          <mat-select [attr.aria-label]="'Responsável'" formControlName="responsavel">
            <mat-option value="">Todos</mat-option>
            @for (papel of papeis(); track papel.valor) { <mat-option [value]="papel.valor">{{ papel.rotulo }}</mat-option> }
          </mat-select>
        </mat-form-field>
        </div>
        <div class="campo w-full sm:w-48">
          <mat-label class="font-semibold mb-2 block">Serviço</mat-label>
          <mat-form-field appearance="outline" subscriptSizing="dynamic" class="w-full">
          <mat-select [attr.aria-label]="'Serviço'" formControlName="servicoId">
            <mat-option value="">Todos</mat-option>
            @for (servico of servicos(); track servico.id) { <mat-option [value]="servico.id">{{ servico.nome }}</mat-option> }
            @if (etapas().length > 0) {
              <mat-optgroup label="Etapas">
                @for (etapa of etapas(); track etapa.id) { <mat-option [value]="etapa.id">{{ etapa.nome }}</mat-option> }
              </mat-optgroup>
            }
          </mat-select>
        </mat-form-field>
        </div>
        <app-campo-data class="w-full sm:w-40" rotulo="Prazo de" formControlName="prazoDe" />
        <app-campo-data class="w-full sm:w-40" rotulo="Prazo até" formControlName="prazoAte" />
        <div class="campo w-full sm:w-48">
          <mat-label class="font-semibold mb-2 block">Tag</mat-label>
          <mat-form-field appearance="outline" subscriptSizing="dynamic" class="w-full">
          <input [attr.aria-label]="'Tag'" matInput formControlName="tag" />
        </mat-form-field>
        </div>
      <div class="flex gap-2"><button mat-flat-button type="submit">Filtrar</button>
      <button mat-stroked-button type="button" (click)="limparFiltros()">Limpar</button></div>
    </form>
    <mat-button-toggle-group [value]="visao()" (change)="visao.set($event.value)" aria-label="Visão" class="mb-6">
      <mat-button-toggle value="lista">Lista</mat-button-toggle>
      <mat-button-toggle value="situacao">Quadro por situação</mat-button-toggle>
      <mat-button-toggle value="dia">Quadro por dia</mat-button-toggle>
    </mat-button-toggle-group>
    @if (visao() === 'lista') {
        @if (!carregado()) {
          <app-estado titulo="Carregando" />
        } @else if (visiveis().length === 0) {
          <app-estado [titulo]="vazio().titulo" [texto]="vazio().texto" />
        } @else {
          <!-- @container: a coluna some pela largura do cartão, não da janela (SPEC-077 D6). -->
          <div class="relative @container lista-tarefas">
          <table mat-table class="min-w-full" [dataSource]="pagina.itens()" multiTemplateDataRows>
            <ng-container matColumnDef="expandir">
              <th scope="col" mat-header-cell *matHeaderCellDef class="coluna-expandir"><span class="sr-only">Checklist</span></th>
              <td mat-cell *matCellDef="let tarefa" class="coluna-expandir" (click)="$event.stopPropagation()">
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
            </ng-container>
            <ng-container matColumnDef="detalhe">
              <td mat-cell *matCellDef="let tarefa" class="detalhe" [attr.colspan]="colunas.length">
                @if (aberta(tarefa)) {
                  <app-checklist-tarefa [tarefa]="tarefa" [opcoes]="papeis()" [editavel]="tarefa.eventoEmAndamento" (mudou)="atualizar($event)" />
                }
              </td>
            </ng-container>
            <ng-container matColumnDef="titulo">
              <th scope="col" mat-header-cell *matHeaderCellDef class="coluna-tarefa min-w-56">Tarefa</th>
              <td mat-cell *matCellDef="let tarefa" class="coluna-tarefa min-w-56">
                <button type="button" class="link-nome neutro" (click)="$event.stopPropagation(); ler(tarefa)">{{ tarefa.titulo }}</button>
                @if (tarefa.checklist.length > 0) {
                  <span class="block text-xs text-muted">
                    <span class="progresso"><mat-icon>checklist</mat-icon>{{ progresso(tarefa).feitos }}/{{ progresso(tarefa).total }}</span>
                  </span>
                }
              </td>
            </ng-container>
            <ng-container matColumnDef="evento">
              <th scope="col" mat-header-cell *matHeaderCellDef class="coluna-evento min-w-24">Evento</th>
              <td mat-cell *matCellDef="let tarefa" class="coluna-evento min-w-24" data-rotulo="Evento"><a [routerLink]="['/eventos', tarefa.eventoId]" (click)="$event.stopPropagation()">{{ tarefa.evento }}</a></td>
            </ng-container>
            <ng-container matColumnDef="prazo">
              <th scope="col" mat-header-cell *matHeaderCellDef class="whitespace-nowrap">Prazo</th>
              <td mat-cell *matCellDef="let tarefa" class="coluna-prazo whitespace-nowrap" data-rotulo="Prazo" [class.vazio]="!tarefa.prazo">{{ tarefa.prazo | gdData }}</td>
            </ng-container>
            <ng-container matColumnDef="situacao">
              <th scope="col" mat-header-cell *matHeaderCellDef class="whitespace-nowrap">Situação</th>
              <td mat-cell *matCellDef="let tarefa" class="coluna-situacao whitespace-nowrap"><span [class]="classeSituacao(tarefa.situacao)">{{ rotulo(tarefa.situacao) }}</span></td>
            </ng-container>
            <ng-container matColumnDef="responsavel">
              <th scope="col" mat-header-cell *matHeaderCellDef class="hidden @4xl:table-cell">Responsáveis</th>
              <td mat-cell *matCellDef="let tarefa" class="coluna-responsaveis hidden @4xl:table-cell" data-rotulo="Responsáveis" [class.vazio]="tarefa.responsaveis.length === 0">{{ nomesResponsaveis(tarefa) }}</td>
            </ng-container>
            <ng-container matColumnDef="acoes">
              <th scope="col" mat-header-cell *matHeaderCellDef class="text-end! whitespace-nowrap">Ações</th>
              <td mat-cell *matCellDef="let tarefa" class="coluna-acoes text-end! whitespace-nowrap" (click)="$event.stopPropagation()">
                @if (tarefa.eventoEmAndamento) {
                  <button mat-icon-button type="button" aria-label="Editar" matTooltip="Editar" (click)="editar(tarefa)"><mat-icon>edit</mat-icon></button>
                }
                <button mat-icon-button type="button" aria-label="Excluir" matTooltip="Excluir" (click)="excluir()"><mat-icon>delete</mat-icon></button>
              </td>
            </ng-container>
            <tr mat-header-row *matHeaderRowDef="colunas"></tr>
            <tr mat-row *matRowDef="let row; columns: colunas" [class.com-detalhe]="aberta(row)" (click)="ler(row)"></tr>
            <tr mat-row *matRowDef="let row; columns: ['detalhe']" class="linha-detalhe" [class.fechada]="!aberta(row)"></tr>
          </table>
          </div>
          <mat-paginator showFirstLastButtons aria-label="Páginas de tarefas"
            [length]="pagina.total()" [pageIndex]="pagina.indice()" [pageSize]="pagina.tamanho()"
            [pageSizeOptions]="pagina.tamanhos" (page)="pagina.mudar($event)" />
        }
    } @else if (visao() === 'situacao') {
      @if (!carregado()) {
        <app-estado titulo="Carregando" />
      } @else if (visiveis().length === 0) {
        <app-estado [titulo]="vazio().titulo" [texto]="vazio().texto" />
      } @else {
        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          @for (coluna of situacoes; track coluna.valor) {
            <mat-card class="border! border-border! shadow-none mb-0!"><mat-card-content>
              <mat-card-title role="heading" aria-level="2" class="mb-2">{{ coluna.rotulo }}</mat-card-title>
              @for (tarefa of daSituacao(coluna.valor); track tarefa.id) {
                <button type="button" class="cartao" (click)="ler(tarefa)">{{ tarefa.titulo }} @if (tarefa.prazo) { — {{ tarefa.prazo | gdData }} }</button>
              }
            </mat-card-content></mat-card>
          }
        </div>
      }
    } @else {
      @if (!carregado()) {
        <app-estado titulo="Carregando" />
      } @else if (porDia().length === 0) {
        <app-estado [titulo]="vazio().titulo" [texto]="vazio().texto" />
      } @else {
        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          @for (coluna of porDia(); track coluna.id) {
            <mat-card class="border! border-border! shadow-none mb-0!"><mat-card-content>
              <mat-card-title role="heading" aria-level="2" class="mb-2">{{ coluna.id === 'sem-prazo' ? coluna.rotulo : (coluna.rotulo | gdData) }}</mat-card-title>
              @for (tarefa of coluna.tarefas; track tarefa.id) {
                <button type="button" class="cartao" (click)="ler(tarefa)">
                  {{ tarefa.titulo }}
                  <span class="block text-xs text-muted">{{ tarefa.evento }}</span>
                  @if (tarefa.atrasada) { <span class="block mt-1"><span [class]="classeSituacao('Atrasada')">Atrasada</span></span> }
                </button>
              }
            </mat-card-content></mat-card>
          }
        </div>
      }
    }
    </mat-card-content>
    </mat-card>
  `,
  styles: `
    /* Abaixo de 600px os 4 atalhos de período estouravam ~11px a 360px: recuo menor no texto de cada atalho. */
    @media (max-width: 599px) {
      .periodo-atalhos ::ng-deep .mat-button-toggle-label-content { padding: 0 8px; }
    }
    .quadro { display: grid; grid-template-columns: repeat(auto-fit, minmax(160px, 1fr)); gap: 12px; margin-top: 16px; }
    .cartao { display: block; width: 100%; text-align: left; margin-top: 8px; padding: 10px 12px; border: 1px solid var(--mat-sys-outline-variant); border-radius: var(--mat-sys-corner-small); background: transparent; color: inherit; font: inherit; cursor: pointer; }
    .cartao:hover { border-color: var(--mat-sys-primary); color: var(--mat-sys-primary); }
    tr { cursor: pointer; }
    .coluna-expandir { width: 40px; padding-right: 0 !important; }
    .seta { width: 32px; height: 32px; padding: 4px; color: var(--mat-sys-surface-container-lowest); }
    .seta mat-icon { transition: transform 0.15s; }
    .seta.aberta mat-icon { transform: rotate(90deg); }
    .progresso { display: inline-flex; align-items: center; gap: 2px; vertical-align: middle; }
    .progresso mat-icon { font-size: 14px; width: 14px; height: 14px; }
    tr.com-detalhe td { border-bottom-color: transparent !important; }
    tr.linha-detalhe { cursor: default; }
    tr.linha-detalhe.fechada { display: none; }
    tr.linha-detalhe:hover td { background: transparent !important; }
    td.detalhe { padding: 0 0 12px 40px !important; }
    .agrupada tr.cabeca-grupo td { padding: 0 !important; background: color-mix(in oklab, var(--mat-sys-surface-bright) 60%, transparent); border-bottom: 1px solid var(--mat-sys-outline-variant); }
    .agrupada tr.cabeca-grupo:hover td { background: var(--mat-sys-surface-bright) !important; }
    .botao-grupo { display: flex; width: 100%; align-items: center; justify-content: space-between; padding: 10px 12px; border: 0; background: transparent; color: var(--mat-sys-on-background); font: inherit; cursor: pointer; }
    .nome-grupo { font-size: 13px; font-weight: 600; letter-spacing: 0.02em; text-transform: uppercase; }
    .contagem-grupo { display: inline-flex; align-items: center; gap: 4px; font-size: 13px; color: var(--mat-sys-surface-container-lowest); }
    .contagem-grupo mat-icon { font-size: 18px; width: 18px; height: 18px; }
    .titulo-tarefa { display: flex; align-items: flex-start; gap: 10px; }
    .ponto { flex-shrink: 0; width: 10px; height: 10px; margin-top: 5px; border-radius: 50%; background: var(--mat-sys-surface-container-lowest); }
    .ponto.ok { background: var(--success-color); }
    .ponto.erro { background: var(--mat-sys-error); }
    .ponto.info { background: var(--info-color); }
    .ponto.alerta { background: var(--warning-color); }
    td.prazo { white-space: nowrap; }

    /*
     * Celular (card #111): abaixo de 640px de largura do cartão a lista vira cartões. Cada tarefa mostra título, ações,
     * evento, prazo, situação e responsáveis (que na tabela estreita ficavam escondidos). O thead e o tbody são criados
     * pelo mat-table, fora deste template, por isso o ::ng-deep, preso ao .lista-tarefas.
     */
    @container (max-width: 639px) {
      .lista-tarefas ::ng-deep table.mat-mdc-table,
      .lista-tarefas ::ng-deep table.mat-mdc-table > tbody { display: block; }
      .lista-tarefas ::ng-deep table.mat-mdc-table > thead { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
      tr.mat-mdc-row:not(.linha-detalhe) {
        display: grid;
        grid-template-columns: 32px minmax(0, 1fr) auto;
        column-gap: 8px;
        row-gap: 4px;
        height: auto;
        padding: 12px 0;
        border-bottom: 1px solid var(--mat-sys-outline-variant);
      }
      tr.mat-mdc-row.com-detalhe { border-bottom-color: transparent; }
      /* !important: o padding das células do mat-table vem com !important do template (_table.scss). */
      tr.mat-mdc-row:not(.linha-detalhe) > td { display: block; min-width: 0; padding: 0 !important; border: 0; }
      tr.mat-mdc-row > td.coluna-expandir { grid-column: 1; grid-row: 1 / span 5; width: auto; }
      tr.mat-mdc-row > td.coluna-tarefa { grid-column: 2; grid-row: 1; }
      tr.mat-mdc-row > td.coluna-acoes { grid-column: 3; grid-row: 1; margin: -8px 0; }
      tr.mat-mdc-row > td.coluna-evento,
      tr.mat-mdc-row > td.coluna-prazo,
      tr.mat-mdc-row > td.coluna-situacao,
      tr.mat-mdc-row > td.coluna-responsaveis { grid-column: 2 / 4; font-size: 13px; white-space: normal; }
      tr.mat-mdc-row > td.vazio { display: none; }
      tr.mat-mdc-row > td[data-rotulo]::before { content: attr(data-rotulo) ": "; font-weight: 600; }
      tr.linha-detalhe:not(.fechada), tr.linha-detalhe:not(.fechada) > td { display: block; height: auto; }
      td.detalhe { padding: 0 0 12px 40px !important; }
    }
  `,
})
export class TarefasPage implements OnInit {
  private readonly negocio = inject(NegocioClient);
  private readonly rota = inject(ActivatedRoute);
  private readonly roteador = inject(Router);
  private readonly dialog = inject(MatDialog);
  private readonly toast = inject(ToastService);
  private readonly fb = inject(FormBuilder);
  protected readonly situacoes = SITUACOES_TAREFA;
  private readonly assistentes = inject(AssistentesClient);
  private readonly auth = inject(AuthService);
  protected readonly papeis = signal<OpcaoResponsavel[]>(opcoesResponsavel([], this.auth.ehAssistente() ? 'Dona da conta' : 'Eu'));
  protected readonly tarefas = signal<Tarefa[]>([]);
  protected readonly carregado = signal(false);
  /** Parcelas de fornecedor vencidas e não pagas (SPEC-074 D11); só são lidas em Atrasadas e só aparecem com pelo menos 1. */
  protected readonly pagamentosAtrasados = signal<PagamentosFornecedoresAtrasados | null>(null);
  protected readonly diaCurto = formatarDiaCurto;
  protected readonly visao = signal('lista');
  /** Atalho de período escolhido; vem do `?periodo=` (ou do antigo `?filtro=atrasadas`) e fica na URL (SPEC-074 §5.4). */
  protected readonly periodo = signal<PeriodoSelecionado>(periodoDaUrl(this.rota.snapshot.queryParamMap.get('periodo'), this.rota.snapshot.queryParamMap.get('filtro')));
  protected readonly filtroAplicado = signal<FiltroTarefasLista>(filtroVazio());
  protected readonly filtrosAbertos = signal(false);
  /** Quantos filtros estão valendo na lista. */
  protected readonly filtrosAtivos = computed(() => Object.values(this.filtroAplicado()).filter((valor) => valor !== '' && valor !== null && valor !== undefined).length);
  protected readonly filtro = this.fb.nonNullable.group({
    situacao: '',
    eventoId: '',
    responsavel: '',
    servicoId: '',
    tag: '',
    prazoDe: this.fb.control<Date | null>(null),
    prazoAte: this.fb.control<Date | null>(null),
  });
  protected readonly visiveis = computed(() => {
    return filtrarTarefas(this.tarefas(), this.filtroAplicado());
  });
  /** Estado vazio: sem tarefa no período, o texto diz o período; com filtros por cima, o "Nada encontrado" de sempre. */
  protected readonly vazio = computed(() => textoVazio(this.periodo(), this.tarefas().length === 0, formatarDiaCurto(somarDiasIso(hojeEmBrasilia(), 7))));
  protected readonly pagina = new Paginacao(this.visiveis);
  protected readonly porDia = computed(() => colunasPorDia(this.visiveis()));
  protected readonly eventos = computed(() => {
    const vistos = new Map<string, string>();
    for (const tarefa of this.tarefas()) vistos.set(tarefa.eventoId, tarefa.evento);
    return [...vistos.entries()].map(([id, nome]) => ({ id, nome }));
  });
  protected readonly servicos = computed(() => {
    const vistos = new Map<string, string>();
    for (const tarefa of this.tarefas()) {
      if (tarefa.servicoEventoId && tarefa.servico) vistos.set(tarefa.servicoEventoId, tarefa.servico);
    }
    return [...vistos.entries()].map(([id, nome]) => ({ id, nome }));
  });
  /** Etapas das tarefas listadas (SPEC-083): entram no filtro "Serviço", com o valor de etapa. */
  protected readonly etapas = computed(() => {
    const vistos = new Map<string, string>();
    for (const tarefa of this.tarefas()) {
      if (tarefa.etapaEventoId && tarefa.etapa) vistos.set(valorDaEtapa(tarefa.etapaEventoId), tarefa.etapa);
    }
    return [...vistos.entries()].map(([id, nome]) => ({ id, nome }));
  });
  protected readonly colunas = ['expandir', 'titulo', 'evento', 'prazo', 'situacao', 'responsavel', 'acoes'];
  /** Tarefas com a checklist aberta na lista. */
  private readonly abertas = signal<ReadonlySet<string>>(new Set());
  protected readonly progresso = progressoChecklist;

  ngOnInit(): void {
    this.assistentes.nomes().subscribe({
      next: (nomes) => this.papeis.set(opcoesResponsavel(nomes, this.auth.ehAssistente() ? 'Dona da conta' : 'Eu', nomes.map((item) => `Assistente:${item.id}`))),
      error: () => undefined,
    });
    this.carregar();
  }

  /** Troca o atalho, grava na URL (sem empilhar histórico) e pede a lista nova ao servidor. */
  protected mudarPeriodo(valor: PeriodoSelecionado): void {
    if (valor === this.periodo()) return;
    this.periodo.set(valor);
    this.pagina.inicio();
    this.carregado.set(false);
    void this.roteador.navigate([], {
      relativeTo: this.rota,
      queryParams: { periodo: valor === 'todas' ? null : valor, filtro: null },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
    this.carregar();
  }

  protected rotulo(situacao: string): string {
    return this.situacoes.find((item) => item.valor === situacao)?.rotulo ?? situacao;
  }

  protected classeSituacao(situacao: string): string {
    if (situacao === 'Concluida') return 'etiqueta etiqueta-sucesso bg-light-success text-success';
    if (situacao === 'Atrasada') return 'etiqueta etiqueta-erro bg-light-error text-error';
    if (situacao === 'EmAndamento') return 'etiqueta etiqueta-info bg-light-info text-info';
    return 'etiqueta etiqueta-alerta bg-light-warning text-warning';
  }

  protected nomesResponsaveis(tarefa: Tarefa): string {
    return tarefa.responsaveis
      .map((item) => rotuloResponsavel(item, this.papeis()))
      .join(', ');
  }

  protected plural(n: number, um: string, varios: string): string {
    return `${n} ${n === 1 ? um : varios}`;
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
  }

  protected daSituacao(situacao: string): Tarefa[] {
    return this.visiveis().filter((tarefa) => tarefa.situacao === situacao);
  }

  protected aplicarFiltro(): void {
    const valor = this.filtro.getRawValue();
    this.pagina.inicio();
    this.filtroAplicado.set({
      situacao: valor.situacao,
      eventoId: valor.eventoId,
      responsavel: valor.responsavel,
      servicoId: valor.servicoId,
      tag: valor.tag,
      prazoDe: deDataParaIso(valor.prazoDe),
      prazoAte: deDataParaIso(valor.prazoAte),
    });
  }

  protected limparFiltros(): void {
    this.filtro.reset({ situacao: '', eventoId: '', responsavel: '', servicoId: '', tag: '', prazoDe: null, prazoAte: null });
    this.filtroAplicado.set(filtroVazio());
    this.pagina.inicio();
  }

  protected ler(tarefa: Tarefa): void {
    this.dialog.open(TarefaLeituraDialog, { ...DIALOG, data: tarefa }).afterClosed().subscribe((acao) => {
      if (acao === 'editar') this.editar(tarefa);
      if (acao === 'mudou') this.carregar();
    });
  }

  /** "Nova tarefa" da lista de todos os eventos: o modal pede o Evento, já preenchido se o filtro tem um (SPEC-075 §5.4). */
  protected nova(): void {
    const eventoId = this.filtro.controls.eventoId.value;
    this.dialog.open(TarefaFormDialog, { ...DIALOG, data: { eventoId, escolherEvento: true } }).afterClosed().subscribe((salvo) => {
      if (salvo) this.carregar();
    });
  }

  protected editar(tarefa: Tarefa): void {
    this.dialog.open(TarefaFormDialog, { ...DIALOG, data: { eventoId: tarefa.eventoId, tarefa } }).afterClosed().subscribe((salvo) => {
      if (salvo) this.carregar();
    });
  }

  protected excluir(): void {
    this.dialog.open(ConfirmaDialog, {
      ...DIALOG_PEQUENO,
      data: { titulo: 'Excluir tarefa', texto: 'Confirma a exclusão desta tarefa?', confirmar: 'Excluir', destrutivo: true },
    }).afterClosed().subscribe((confirmou) => {
      if (confirmou) {
        this.toast.erro('A exclusão ainda não está disponível neste fluxo.');
      }
    });
  }

  private carregar(): void {
    const periodo = this.periodo();
    this.negocio.tarefas(periodo === 'todas' ? undefined : periodo).subscribe({
      next: (tarefas) => { this.tarefas.set(tarefas); this.carregado.set(true); },
      error: (erro: unknown) => { this.carregado.set(true); this.toast.erro(mensagemDeErro(erro)); },
    });
    this.carregarPagamentosAtrasados(periodo);
  }

  /**
   * Bloco "Pagamentos a fornecedores atrasados" (SPEC-074 D11): só em Atrasadas. Lista vazia ou `null` (quem não vê o
   * financeiro) não mostra nada; erro na leitura também não (sem toast: a tela não é sobre pagamentos).
   */
  private carregarPagamentosAtrasados(periodo: PeriodoSelecionado): void {
    this.pagamentosAtrasados.set(null);
    if (periodo !== 'atrasadas') return;
    this.negocio.pagamentosFornecedoresAtrasados().subscribe({
      next: (pagamentos) => {
        // O usuário pode ter trocado de atalho enquanto a resposta vinha.
        if (this.periodo() === 'atrasadas') this.pagamentosAtrasados.set(pagamentos && pagamentos.parcelas.length > 0 ? pagamentos : null);
      },
      error: () => this.pagamentosAtrasados.set(null),
    });
  }
}

function filtroVazio(): FiltroTarefasLista {
  return { situacao: '', eventoId: '', responsavel: '', servicoId: '', tag: '', prazoDe: null, prazoAte: null };
}

export type PeriodoSelecionado = 'todas' | PeriodoTarefa;

const PERIODOS: PeriodoTarefa[] = ['hoje', '7-dias', 'atrasadas'];

/**
 * Atalho que a URL pede: `?periodo=` (sem diferenciar maiúsculas), ou o antigo `?filtro=atrasadas`. Valor desconhecido
 * abre em Todas, sem erro: a tela nunca manda à API um período que ela recusaria (SPEC-074 §5.4 itens 5 e 6).
 */
export function periodoDaUrl(periodo: string | null, filtroAntigo: string | null): PeriodoSelecionado {
  const alvo = (periodo ?? '').toLowerCase();
  const valido = PERIODOS.find((item) => item === alvo);
  if (valido) return valido;
  return !periodo && (filtroAntigo ?? '').toLowerCase() === 'atrasadas' ? 'atrasadas' : 'todas';
}

/** Título e texto do estado vazio da lista (SPEC-074 D1). `semNenhuma`: o servidor não devolveu tarefa nenhuma. */
export function textoVazio(periodo: PeriodoSelecionado, semNenhuma: boolean, ateSeteDias: string): { titulo: string; texto?: string } {
  if (!semNenhuma) return { titulo: 'Nada encontrado', texto: 'Mude a busca ou os filtros.' };
  switch (periodo) {
    case 'atrasadas': return { titulo: 'Nenhuma tarefa neste período', texto: 'Nenhuma tarefa atrasada nos eventos em andamento.' };
    case 'hoje': return { titulo: 'Nenhuma tarefa neste período', texto: 'Nada vence hoje nos eventos em andamento.' };
    case '7-dias': return { titulo: 'Nenhuma tarefa neste período', texto: `Nada vence até ${ateSeteDias} nos eventos em andamento.` };
    default: return { titulo: 'Nenhuma tarefa ainda' };
  }
}
