import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { mensagemDeErro } from '../../core/mensagem-erro';
import { ContaAssinatura, EstornoAdmin, Plano, PlanosClient, TipoDesconto, valorComDesconto } from '../../core/planos.client';
import { ToastService } from '../../core/toast.service';

/** Admin → Contas → conta (SPEC-062 §13): plano, valor, desconto, trial e histórico. Toda ação pede motivo. */
@Component({
  selector: 'app-conta-admin',
  imports: [FormsModule, RouterLink, MatCardModule, MatButtonModule, MatFormFieldModule, MatIconModule, MatInputModule, MatSelectModule, CurrencyPipe, DatePipe],
  template: `
    <mat-card class="cardWithShadow">
      <div class="p-6">
        <a routerLink="/admin" class="text-sm">← Início Admin</a>
        <mat-card-title role="heading" aria-level="2" class="mb-0 mt-2">Assinatura da conta</mat-card-title>
      </div>
      <mat-card-content class="border-t border-border pt-6">
        @if (conta(); as c) {
          <div class="grid gap-1 mb-6">
            <p><span class="font-semibold">Situação:</span> {{ c.situacao }}</p>
            <p><span class="font-semibold">Plano:</span> {{ c.plano }} ({{ c.valorDoPlano | currency: 'BRL' }})</p>
            <p><span class="font-semibold">Valor cobrado:</span> {{ c.valorCobrado | currency: 'BRL' }}</p>
            @if (c.valorPersonalizado !== null) { <p><span class="font-semibold">Valor personalizado:</span> {{ c.valorPersonalizado | currency: 'BRL' }}</p> }
            @if (c.descontoPercentual !== null || c.descontoValor !== null) {
              <p>
                <span class="font-semibold">Desconto:</span>
                {{ c.descontoValor !== null ? (c.descontoValor | currency: 'BRL') : c.descontoPercentual + '%' }}
                {{ c.descontoAte ? 'até ' + (c.descontoAte | date: 'dd/MM/yyyy') : 'sem data de fim' }}
              </p>
            }
            <p><span class="font-semibold">Fim do trial:</span> {{ c.trialTerminaEm | date: 'dd/MM/yyyy' }}</p>
          </div>

          <div class="grid gap-4 max-w-xl">
            <mat-form-field appearance="outline">
              <mat-label>Motivo (obrigatório)</mat-label>
              <input matInput name="motivo" [(ngModel)]="motivo" />
            </mat-form-field>

            <div class="flex gap-3 items-center flex-wrap">
              <mat-form-field appearance="outline" class="flex-1">
                <mat-label>Trocar plano</mat-label>
                <mat-select name="plano" [(ngModel)]="planoId">
                  @for (p of planos(); track p.id) {
                    <mat-option [value]="p.id">{{ p.nome }} · {{ p.valorMensal | currency: 'BRL' }}{{ p.publico ? '' : ' (não público)' }}</mat-option>
                  }
                </mat-select>
              </mat-form-field>
              <button mat-stroked-button type="button" (click)="ajustar('plano', { planoId })">Aplicar</button>
            </div>

            <div class="flex gap-3 items-center flex-wrap">
              <mat-form-field appearance="outline" class="flex-1">
                <mat-label>Valor personalizado (R$)</mat-label>
                <input matInput type="number" min="0" step="0.01" name="valor" [(ngModel)]="valor" />
              </mat-form-field>
              <button mat-stroked-button type="button" (click)="ajustar('valor', { valor })">Aplicar</button>
              <button mat-button type="button" (click)="ajustar('valor', { remover: true })">Remover</button>
            </div>

            <div class="grid gap-1">
              <div class="flex gap-3 items-center flex-wrap">
                <mat-form-field appearance="outline" class="w-36">
                  <mat-label>Desconto em</mat-label>
                  <mat-select name="tipoDesconto" [(ngModel)]="tipoDesconto" aria-label="Tipo de desconto">
                    <mat-option value="percentual">%</mat-option>
                    <mat-option value="valor">R$</mat-option>
                  </mat-select>
                </mat-form-field>
                <mat-form-field appearance="outline" class="w-36">
                  <mat-label>{{ tipoDesconto === 'valor' ? 'Desconto (R$)' : 'Desconto (%)' }}</mat-label>
                  @if (tipoDesconto === 'valor') {
                    <input matInput type="number" min="0.01" step="0.01" name="descontoValor" [(ngModel)]="quantoDesconto" />
                  } @else {
                    <input matInput type="number" min="1" max="100" name="percentual" [(ngModel)]="quantoDesconto" />
                  }
                </mat-form-field>
                <mat-form-field appearance="outline" class="flex-1">
                  <mat-label>Até (opcional)</mat-label>
                  <input matInput type="date" name="ate" [(ngModel)]="ate" />
                </mat-form-field>
                <button mat-stroked-button type="button" (click)="aplicarDesconto()">Aplicar</button>
                <button mat-button type="button" (click)="ajustar('desconto', { remover: true })">Remover</button>
              </div>
              @if (previaDesconto(c.valorDoPlano); as previa) {
                <p class="text-sm text-muted m-0" data-testid="previa-desconto">{{ c.valorDoPlano | currency: 'BRL' }} → {{ previa | currency: 'BRL' }} por mês enquanto o desconto valer.</p>
              }
            </div>

            <div class="flex gap-3 items-center flex-wrap">
              <mat-form-field appearance="outline" class="flex-1">
                <mat-label>Estender trial até</mat-label>
                <input matInput type="date" name="trial" [(ngModel)]="trialAte" />
              </mat-form-field>
              <button mat-stroked-button type="button" (click)="ajustar('trial', { trialAte })">Aplicar</button>
            </div>
          </div>

          @if (c.estornos?.length) {
            <h3 class="font-semibold mt-8 mb-2">Estornos</h3>
            @if (naoConcluido()) {
              <div class="flex items-center gap-3 rounded p-4 mb-4 bg-light-error text-error" role="status">
                <mat-icon aria-hidden="true">error</mat-icon>
                <span>Estorno não concluído depois de 10 tentativas. Faça o estorno pelo painel do Asaas. O aviso do Asaas fecha o registro aqui.</span>
              </div>
            }
            <div class="relative overflow-auto">
              <table class="tabela">
                <thead>
                  <tr>
                    <th scope="col">Pedido em</th>
                    <th scope="col">Cobrança</th>
                    <th scope="col" class="text-end">Valor</th>
                    <th scope="col">Situação</th>
                    <th scope="col">Tentativas</th>
                    <th scope="col">Último erro</th>
                  </tr>
                </thead>
                <tbody>
                  @for (e of c.estornos; track e.cobrancaAsaasId) {
                    <tr>
                      <td>{{ e.solicitadoEm | date: 'dd/MM/yyyy HH:mm' }}</td>
                      <td>
                        {{ e.origem === 'Upgrade' ? 'Upgrade' : 'Mensalidade' }}
                        <span class="block text-xs text-muted">{{ e.cobrancaAsaasId }}</span>
                      </td>
                      <td class="text-end">{{ e.valor | currency: 'BRL' }}</td>
                      <td><span [class]="etiquetaDoEstorno(e.situacao).classe">{{ etiquetaDoEstorno(e.situacao).texto }}</span></td>
                      <td>{{ e.tentativas }} de 10</td>
                      <td>@if (e.erro) { <span class="text-xs text-muted">{{ e.erro }}</span> } @else { — }</td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          }

          <h3 class="font-semibold mt-8 mb-2">Histórico</h3>
          @if (c.historico.length === 0) {
            <p class="text-muted">Nenhuma alteração.</p>
          }
          <ul class="grid gap-2">
            @for (h of c.historico; track h.feitoEm) {
              <li class="border-t border-border pt-2">
                <strong>{{ h.tipo }}</strong> · {{ h.feitoEm | date: 'dd/MM/yyyy HH:mm' }} · {{ h.feitoPor }}<br />
                @if (h.tipo === 'Estorno') {
                  {{ h.valorNovo | currency: 'BRL' }} estornado
                } @else {
                  @if (h.planoAnterior !== h.planoNovo) { {{ h.planoAnterior }} → {{ h.planoNovo }} · }
                  {{ h.valorAnterior | currency: 'BRL' }} → {{ h.valorNovo | currency: 'BRL' }}
                }
                @if (h.detalhe) { · {{ h.detalhe }} }
                <br /><span class="text-muted">Motivo: {{ h.motivo }}</span>
              </li>
            }
          </ul>
        } @else {
          <p class="text-muted">{{ aviso() }}</p>
        }
      </mat-card-content>
    </mat-card>
  `,
})
export class ContaAdminPage implements OnInit {
  private readonly cliente = inject(PlanosClient);
  private readonly toast = inject(ToastService);
  private readonly rota = inject(ActivatedRoute);
  protected readonly conta = signal<ContaAssinatura | null>(null);
  protected readonly planos = signal<Plano[]>([]);
  protected readonly aviso = signal('Carregando…');
  /** SPEC-070 D5: algum estorno parou depois de 10 tentativas e o Admin precisa resolver pelo painel do Asaas. */
  protected readonly naoConcluido = computed(() => this.conta()?.estornos?.some((e) => e.situacao === 'NaoConcluido') === true);
  protected motivo = '';
  protected planoId: string | null = null;
  protected valor: number | null = null;
  protected tipoDesconto: TipoDesconto = 'percentual';
  protected quantoDesconto: number | null = null;
  protected ate = '';
  protected trialAte = '';
  private contaId = '';

  ngOnInit(): void {
    this.contaId = this.rota.snapshot.paramMap.get('contaId') ?? '';
    this.cliente.listar().subscribe({ next: (lista) => this.planos.set(lista.filter((p) => p.ativo)), error: () => undefined });
    this.carregar();
  }

  /** Etiqueta da situação do estorno (D5): "Não concluído" é o único que pede ação do Admin. */
  protected etiquetaDoEstorno(situacao: EstornoAdmin['situacao']): { texto: string; classe: string } {
    const base = 'inline-block rounded font-semibold px-2 py-1 text-xs whitespace-nowrap ';
    switch (situacao) {
      case 'Concluido':
        return { texto: 'Estornada', classe: base + 'bg-light-success text-success' };
      case 'EmAndamento':
        return { texto: 'Em andamento no Asaas', classe: base + 'bg-light-info text-info' };
      case 'Pendente':
        return { texto: 'Tentando de novo', classe: base + 'bg-light-warning text-warning' };
      case 'NaoConcluido':
        return { texto: 'Não concluído', classe: base + 'bg-light-error text-error' };
    }
  }

  protected previaDesconto(valorDoPlano: number): number | null {
    return valorComDesconto(valorDoPlano, this.tipoDesconto, this.quantoDesconto);
  }

  /** Desconto em % ou em R$, os dois com a data de fim opcional. */
  protected aplicarDesconto(): void {
    const quanto = this.quantoDesconto === null || `${this.quantoDesconto}` === '' ? null : Number(this.quantoDesconto);
    this.ajustar('desconto', {
      ...(this.tipoDesconto === 'valor' ? { descontoValor: quanto } : { percentual: quanto }),
      ate: this.ate || null,
    });
  }

  protected ajustar(tipo: 'plano' | 'valor' | 'desconto' | 'trial', pedido: Record<string, unknown>): void {
    this.cliente.ajustar(this.contaId, tipo, { ...pedido, motivo: this.motivo }).subscribe({
      next: (conta) => {
        this.conta.set(conta);
        this.motivo = '';
        this.toast.sucesso('Alteração gravada. Se a conta já assina, vale na próxima cobrança.');
      },
      error: (erro: unknown) => this.toast.erro(mensagemDeErro(erro)),
    });
  }

  private carregar(): void {
    this.cliente.conta(this.contaId).subscribe({
      next: (conta) => {
        this.conta.set(conta);
        this.planoId = conta.planoId;
      },
      error: () => this.aviso.set('Esta conta ainda não tem assinatura.'),
    });
  }
}
