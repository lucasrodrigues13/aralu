import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatCardModule } from '@angular/material/card';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '../../shared/icones';
import { MatTableModule } from '@angular/material/table';
import { MatTabsModule } from '@angular/material/tabs';
import { AbaAtivaVisivelDirective } from '../../shared/aba-ativa-visivel';
import { mensagemDeErro } from '../../core/mensagem-erro';
import { CatalogoRelatoriosFunil, NegocioClient } from '../../core/negocio.client';
import { ToastService } from '../../core/toast.service';
import { CampoDataComponent } from '../../shared/campo-data';
import { GdDinheiroPipe } from '../../shared/gd-dinheiro.pipe';
import { deDataParaIso } from '../../shared/data';
import { Estado } from '../../shared/estado';

@Component({
  selector: 'app-relatorios-funil',
  imports: [RouterLink, MatCardModule, ReactiveFormsModule, MatButtonModule, MatFormFieldModule, MatIconModule, MatTableModule, MatTabsModule, AbaAtivaVisivelDirective, CampoDataComponent, GdDinheiroPipe, Estado],
  template: `
    <div class="flex flex-col gap-6">
      <!-- Mesmo padrão das seções do evento (app-evento-abas): abas num cartão próprio, acima do conteúdo. -->
      <mat-card class="cardWithShadow overflow-hidden mb-0!">
        <nav mat-tab-nav-bar appAbaAtivaVisivel [tabPanel]="painel" class="min-w-0" aria-label="Relatórios do funil">
          @for (aba of abas; track aba.chave) {
            <a mat-tab-link [routerLink]="[]" [queryParams]="{ relatorio: aba.chave }" [active]="abaAtiva().chave === aba.chave">{{ aba.titulo }}</a>
          }
        </nav>
      </mat-card>
      <mat-tab-nav-panel #painel>
        <mat-card class="cardWithShadow mb-0!">
          <div class="p-6 flex flex-wrap items-center justify-between gap-4">
            <div><mat-card-title role="heading" aria-level="2" class="mb-0">{{ abaAtiva().titulo }}</mat-card-title><mat-card-subtitle>Relatórios do funil · métricas comerciais da conta.</mat-card-subtitle></div>
            <button mat-stroked-button type="button" (click)="exportar()"><mat-icon>download</mat-icon> Exportar</button>
          </div>
          <mat-card-content class="border-t border-border">
            <form class="flex flex-wrap items-end gap-4 mb-6" [formGroup]="periodo" (ngSubmit)="carregar()">
              <app-campo-data class="w-full sm:w-40" formControlName="inicio" rotulo="Início" />
              <app-campo-data class="w-full sm:w-40" formControlName="fim" rotulo="Fim" />
              <button mat-flat-button type="submit">Atualizar</button>
            </form>
            @if (dados(); as catalogo) {
              @if (abaAtiva().chave === 'rsvp') {
                <div class="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-6">
                  @for (indicador of indicadoresRsvp(catalogo); track indicador.rotulo) {
                    <div><mat-card class="shadow-none text-center mb-0! h-full bg-light-primary"><mat-card-content><h4 class="text-sm font-semibold text-primary">{{ indicador.rotulo }}</h4><h6 class="text-xl font-semibold text-primary mt-2!">{{ indicador.valor }}</h6></mat-card-content></mat-card></div>
                  }
                </div>
              } @else {
                @let linhas = linhasDa(catalogo, abaAtiva().chave);
                @if (linhas.length === 0) {
                  <app-estado titulo="Sem movimento no período" />
                } @else {
                  <table mat-table class="min-w-full" [dataSource]="linhas">
                    <ng-container matColumnDef="chave">
                      <th scope="col" mat-header-cell *matHeaderCellDef>Item</th>
                      <td mat-cell *matCellDef="let item">{{ item.chave }}</td>
                    </ng-container>
                    <ng-container matColumnDef="quantidade">
                      <th scope="col" mat-header-cell *matHeaderCellDef>Qtd</th>
                      <td mat-cell *matCellDef="let item">{{ item.quantidade }}</td>
                    </ng-container>
                    <ng-container matColumnDef="valor">
                      <th scope="col" mat-header-cell *matHeaderCellDef>Valor</th>
                      <td mat-cell *matCellDef="let item">{{ item.valor | gdDinheiro }}</td>
                    </ng-container>
                    <tr mat-header-row *matHeaderRowDef="colunas"></tr>
                    <tr mat-row *matRowDef="let row; columns: colunas"></tr>
                  </table>
                }
              }
            }
          </mat-card-content>
        </mat-card>
      </mat-tab-nav-panel>
    </div>
  `,
})
export class RelatoriosFunilPage implements OnInit {
  private readonly negocio = inject(NegocioClient);
  private readonly toast = inject(ToastService);
  private readonly fb = inject(FormBuilder);
  private readonly rota = inject(ActivatedRoute);
  protected readonly dados = signal<CatalogoRelatoriosFunil | null>(null);
  protected readonly colunas = ['chave', 'quantidade', 'valor'];
  protected readonly periodo = this.fb.nonNullable.group({
    inicio: this.fb.control<Date | null>(primeiroDoMes(), Validators.required),
    fim: this.fb.control<Date | null>(new Date(), Validators.required),
  });

  ngOnInit(): void {
    this.carregar();
  }

  /** Aba escolhida; vem do `?relatorio=` para o link abrir no relatório certo. */
  private readonly chaveDaUrl = toSignal(this.rota.queryParamMap.pipe(map((q) => q.get('relatorio'))), {
    initialValue: this.rota.snapshot.queryParamMap.get('relatorio'),
  });
  protected readonly abaAtiva = computed(() => ABAS.find((aba) => aba.chave === this.chaveDaUrl()) ?? ABAS[0]);
  protected readonly abas = ABAS;

  protected linhasDa(catalogo: CatalogoRelatoriosFunil, chave: ChaveRelatorio): LinhaRelatorio[] {
    switch (chave) {
      case 'fechados-perdidos': return catalogo.fechadosPerdidos;
      case 'fonte': return catalogo.porFonte;
      case 'servico': return catalogo.porServicoProduto;
      case 'estagio': return catalogo.porEstagio;
      case 'regiao': return catalogo.porRegiao.map((r) => ({ chave: `${r.uf} / ${r.cidade}`, quantidade: r.quantidade, valor: r.valor }));
      case 'responsavel': return catalogo.porResponsavel;
      case 'data-prevista': return catalogo.porDataPrevista;
      case 'descarte': return catalogo.porMotivosDescarte;
      case 'rsvp': return [];
    }
  }

  protected indicadoresRsvp(catalogo: CatalogoRelatoriosFunil): { rotulo: string; valor: number }[] {
    const rsvp = catalogo.oportunidadesRsvp;
    return [
      { rotulo: 'Visualizações', valor: rsvp.visualizacoes },
      { rotulo: 'Cliques', valor: rsvp.cliquesBotao },
      { rotulo: 'Contatados', valor: rsvp.contatados },
      { rotulo: 'Descartados', valor: rsvp.descartados },
      { rotulo: 'Geradas', valor: rsvp.geradas },
      { rotulo: 'Conversão %', valor: rsvp.conversao },
      { rotulo: 'Conversões anteriores', valor: rsvp.conversoesAnteriores },
    ];
  }

  protected carregar(): void {
    if (this.periodo.invalid) {
      this.toast.erro('Informe um período válido.');
      return;
    }
    const v = this.periodo.getRawValue();
    const inicio = deDataParaIso(v.inicio)!;
    const fim = deDataParaIso(v.fim)!;
    this.negocio.relatoriosFunil(inicio, fim).subscribe({
      next: (dados) => this.dados.set(dados),
      error: (erro: unknown) => this.toast.erro(mensagemDeErro(erro)),
    });
  }

  protected exportar(): void {
    const v = this.periodo.getRawValue();
    const inicio = deDataParaIso(v.inicio);
    const fim = deDataParaIso(v.fim);
    if (!inicio || !fim) return;
    this.negocio.exportarRelatoriosFunil(inicio, fim).subscribe({
      next: (blob) => {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `relatorios-funil-${inicio}-a-${fim}.xlsx`;
        a.click();
        URL.revokeObjectURL(url);
      },
      error: (erro: unknown) => this.toast.erro(mensagemDeErro(erro)),
    });
  }
}

type ChaveRelatorio = 'fechados-perdidos' | 'fonte' | 'servico' | 'estagio' | 'regiao' | 'responsavel' | 'data-prevista' | 'descarte' | 'rsvp';

interface LinhaRelatorio {
  chave: string;
  quantidade: number;
  valor: number;
}

const ABAS: { chave: ChaveRelatorio; titulo: string }[] = [
  { chave: 'fechados-perdidos', titulo: 'Negócios fechados x perdidos' },
  { chave: 'fonte', titulo: 'Por fonte' },
  { chave: 'servico', titulo: 'Por serviço/produto' },
  { chave: 'estagio', titulo: 'Por estágio' },
  { chave: 'regiao', titulo: 'Por região' },
  { chave: 'responsavel', titulo: 'Por responsável' },
  { chave: 'data-prevista', titulo: 'Por data prevista' },
  { chave: 'descarte', titulo: 'Por motivos de descarte' },
  { chave: 'rsvp', titulo: 'Oportunidades de RSVP' },
];

function primeiroDoMes(): Date {
  const hoje = new Date();
  return new Date(hoje.getFullYear(), hoje.getMonth(), 1);
}
