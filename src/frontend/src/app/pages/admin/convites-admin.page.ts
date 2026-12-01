import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { mensagemDeErro } from '../../core/mensagem-erro';
import { ConvitePromocional, ConvitesClient, Plano, PlanosClient, SalvarConvite, TipoDesconto, valorComDesconto } from '../../core/planos.client';
import { ToastService } from '../../core/toast.service';

interface Edicao {
  id: string | null;
  codigo: string;
  nome: string;
  planoId: string | null;
  diasDeTrial: number | null;
  tipoDesconto: TipoDesconto;
  quantoDesconto: number | null;
  mesesDeDesconto: number | null;
  limiteDeUsos: number | null;
  validoAte: string;
  ativo: boolean;
}

/** Campo numérico do ngModel: vazio (ou texto vazio) vira nulo. */
function numero(valor: unknown): number | null {
  return valor === null || valor === undefined || `${valor}`.trim() === '' ? null : Number(valor);
}

/**
 * Admin → Convites: links de cadastro com plano, dias de teste e desconto em % ou em R$ nos primeiros meses
 * (ex.: parceiras fundadoras, para as 5 primeiras). Quem se cadastra pelo link já nasce com a condição aplicada.
 */
@Component({
  selector: 'app-convites-admin',
  imports: [FormsModule, RouterLink, MatCardModule, MatButtonModule, MatCheckboxModule, MatFormFieldModule, MatInputModule, MatSelectModule, CurrencyPipe, DatePipe],
  template: `
    <mat-card class="cardWithShadow">
      <div class="p-6 flex items-center justify-between gap-3">
        <div>
          <mat-card-title role="heading" aria-level="2" class="mb-0">Convites</mat-card-title>
          <mat-card-subtitle>Links de cadastro com plano, teste estendido e desconto nos primeiros meses.</mat-card-subtitle>
        </div>
        <button mat-flat-button type="button" (click)="novo()">Novo convite</button>
      </div>
      <mat-card-content class="border-t border-border">
        @if (convites().length === 0) {
          <p class="py-4">Nenhum convite criado.</p>
        } @else {
          <table class="tabela">
            <thead>
              <tr>
                <th scope="col">Convite</th>
                <th scope="col">Condição</th>
                <th scope="col" class="whitespace-nowrap">Cadastros</th>
                <th scope="col">Situação</th>
                <th scope="col" class="text-end! whitespace-nowrap">Ações</th>
              </tr>
            </thead>
            <tbody>
              @for (c of convites(); track c.id) {
                <tr>
                  <td>
                    <button type="button" class="link-nome" (click)="editar(c)">{{ c.nome }}</button>
                    <br /><small class="text-muted">{{ c.codigo }}</small>
                  </td>
                  <td>
                    {{ c.plano }} ({{ c.valorDoPlano | currency: 'BRL' }}) · {{ c.diasDeTrial }} dias de teste
                    @if (c.mesesDeDesconto !== null) {
                      <br />
                      {{ c.descontoValor !== null ? (c.descontoValor | currency: 'BRL') : c.descontoPercentual + '%' }} de desconto por
                      {{ c.mesesDeDesconto }} {{ c.mesesDeDesconto === 1 ? 'mês' : 'meses' }}: {{ c.valorComDesconto | currency: 'BRL' }}/mês
                    }
                  </td>
                  <td>{{ c.usos }}{{ c.limiteDeUsos !== null ? ' de ' + c.limiteDeUsos : '' }}</td>
                  <td>
                    {{ situacao(c) }}
                    @if (c.validoAte) {
                      <br /><small class="text-muted">até {{ c.validoAte | date: 'dd/MM/yyyy' }}</small>
                    }
                  </td>
                  <td class="text-end! whitespace-nowrap">
                    <button mat-stroked-button type="button" (click)="copiar(c)">Copiar link</button>
                    <button mat-stroked-button type="button" class="ml-2" (click)="editar(c)">Editar</button>
                  </td>
                </tr>
                @if (c.contas.length > 0) {
                  <tr>
                    <td colspan="5" class="text-sm">
                      <span class="text-muted mr-1">Cadastradas:</span>
                      @for (conta of c.contas; track conta.contaId; let ultima = $last) {
                        <a class="text-primary" [routerLink]="['/admin/contas', conta.contaId]">{{ conta.email ?? conta.contaId }}</a>
                        ({{ conta.cadastradaEm | date: 'dd/MM/yyyy' }}){{ ultima ? '' : ', ' }}
                      }
                    </td>
                  </tr>
                }
              }
            </tbody>
          </table>
        }

        @if (edicao(); as e) {
          <form class="grid gap-4 mt-8 max-w-xl" (ngSubmit)="salvar()">
            <h3 class="font-semibold">{{ e.id ? 'Editar convite' : 'Novo convite' }}</h3>
            <mat-form-field appearance="outline"><mat-label>Nome</mat-label><input matInput name="nome" required maxlength="80" [(ngModel)]="e.nome" placeholder="Parceiras fundadoras" /></mat-form-field>
            @if (!e.id) {
              <mat-form-field appearance="outline" subscriptSizing="dynamic">
                <mat-label>Código do link (opcional)</mat-label>
                <input matInput name="codigo" maxlength="40" [(ngModel)]="e.codigo" />
                <mat-hint>Em branco, o sistema gera um código difícil de adivinhar. Não muda depois de criado.</mat-hint>
              </mat-form-field>
            }
            <mat-form-field appearance="outline" subscriptSizing="dynamic">
              <mat-label>Plano</mat-label>
              <mat-select name="plano" [(ngModel)]="e.planoId" required>
                @for (p of planos(); track p.id) {
                  <mat-option [value]="p.id">{{ p.nome }} · {{ p.valorMensal | currency: 'BRL' }}{{ p.publico ? '' : ' (não público)' }}</mat-option>
                }
              </mat-select>
              <mat-hint>Crie um plano não público em Planos para oferecer só por convite.</mat-hint>
            </mat-form-field>
            <mat-form-field appearance="outline"><mat-label>Dias de teste grátis</mat-label><input matInput type="number" min="1" max="90" name="dias" required [(ngModel)]="e.diasDeTrial" /></mat-form-field>
            <div class="flex gap-4 flex-wrap">
              <mat-form-field appearance="outline" class="w-36">
                <mat-label>Desconto em</mat-label>
                <mat-select name="tipoDesconto" [(ngModel)]="e.tipoDesconto" aria-label="Tipo de desconto">
                  <mat-option value="percentual">%</mat-option>
                  <mat-option value="valor">R$</mat-option>
                </mat-select>
              </mat-form-field>
              <mat-form-field appearance="outline" class="flex-1">
                <mat-label>{{ e.tipoDesconto === 'valor' ? 'Desconto (R$)' : 'Desconto (%)' }}</mat-label>
                <input matInput type="number" min="0" step="0.01" name="quanto" [(ngModel)]="e.quantoDesconto" />
              </mat-form-field>
              <mat-form-field appearance="outline" class="flex-1">
                <mat-label>Por quantos meses</mat-label>
                <input matInput type="number" min="1" max="24" name="meses" [(ngModel)]="e.mesesDeDesconto" />
              </mat-form-field>
            </div>
            <p class="text-muted text-sm -mt-2 m-0" data-testid="previa-convite">
              @if (previa(e); as p) {
                {{ p.plano | currency: 'BRL' }} → <strong>{{ p.comDesconto | currency: 'BRL' }}/mês</strong>
                {{ e.mesesDeDesconto ? 'nas ' + e.mesesDeDesconto + ' primeiras mensalidades' : '' }}.
              }
              Os meses contam a partir da 1ª cobrança, no fim do teste. Depois, o valor volta sozinho ao do plano. Sem desconto, deixe em branco.
            </p>
            <div class="flex gap-4 flex-wrap">
              <mat-form-field appearance="outline" class="flex-1">
                <mat-label>Limite de cadastros</mat-label>
                <input matInput type="number" min="1" name="limite" [(ngModel)]="e.limiteDeUsos" />
                <mat-hint>Em branco: sem limite.</mat-hint>
              </mat-form-field>
              <mat-form-field appearance="outline" class="flex-1">
                <mat-label>Aceita cadastro até</mat-label>
                <input matInput type="date" name="validoAte" [(ngModel)]="e.validoAte" />
                <mat-hint>Em branco: sem data.</mat-hint>
              </mat-form-field>
            </div>
            <mat-checkbox name="ativo" [(ngModel)]="e.ativo">Ativo (o link aceita cadastro)</mat-checkbox>
            <div class="flex gap-3">
              <button mat-flat-button type="submit">Salvar</button>
              <button mat-stroked-button type="button" (click)="edicao.set(null)">Cancelar</button>
            </div>
          </form>
        }
      </mat-card-content>
    </mat-card>
  `,
})
export class ConvitesAdminPage implements OnInit {
  private readonly cliente = inject(ConvitesClient);
  private readonly planosCliente = inject(PlanosClient);
  private readonly toast = inject(ToastService);
  protected readonly convites = signal<ConvitePromocional[]>([]);
  protected readonly planos = signal<Plano[]>([]);
  protected readonly edicao = signal<Edicao | null>(null);

  ngOnInit(): void {
    this.carregar();
    this.planosCliente.listar().subscribe({
      next: (lista) => this.planos.set(lista.filter((p) => p.ativo)),
      error: (erro: unknown) => this.toast.erro(mensagemDeErro(erro)),
    });
  }

  protected situacao(c: ConvitePromocional): string {
    if (c.disponivel) return 'Aceitando cadastros';
    if (!c.ativo) return 'Desligado';
    if (c.limiteDeUsos !== null && c.usos >= c.limiteDeUsos) return 'Esgotado';
    if (c.validoAte) return 'Vencido';
    return 'Plano inativo';
  }

  /** Valor do plano escolhido e a mensalidade com o desconto digitado (nulo sem plano ou sem desconto). */
  protected previa(e: Edicao): { plano: number; comDesconto: number } | null {
    const plano = this.planos().find((p) => p.id === e.planoId);
    const comDesconto = plano ? valorComDesconto(plano.valorMensal, e.tipoDesconto, e.quantoDesconto) : null;
    return plano && comDesconto !== null ? { plano: plano.valorMensal, comDesconto } : null;
  }

  protected link(c: ConvitePromocional): string {
    return `${window.location.origin}/cadastro?convite=${encodeURIComponent(c.codigo)}`;
  }

  protected copiar(c: ConvitePromocional): void {
    const link = this.link(c);
    navigator.clipboard.writeText(link).then(
      () => this.toast.sucesso('Link copiado.'),
      () => this.toast.erro(`Não foi possível copiar. O link é ${link}`),
    );
  }

  protected novo(): void {
    this.edicao.set({
      id: null,
      codigo: '',
      nome: '',
      planoId: this.planos().find((p) => p.padrao)?.id ?? null,
      diasDeTrial: 30,
      tipoDesconto: 'percentual',
      quantoDesconto: null,
      mesesDeDesconto: null,
      limiteDeUsos: null,
      validoAte: '',
      ativo: true,
    });
  }

  protected editar(c: ConvitePromocional): void {
    this.edicao.set({
      id: c.id,
      codigo: c.codigo,
      nome: c.nome,
      planoId: c.planoId,
      diasDeTrial: c.diasDeTrial,
      tipoDesconto: c.descontoValor !== null ? 'valor' : 'percentual',
      quantoDesconto: c.descontoValor ?? c.descontoPercentual,
      mesesDeDesconto: c.mesesDeDesconto,
      limiteDeUsos: c.limiteDeUsos,
      validoAte: c.validoAte ?? '',
      ativo: c.ativo,
    });
  }

  protected salvar(): void {
    const e = this.edicao();
    if (!e) return;
    const quanto = numero(e.quantoDesconto);
    const pedido: SalvarConvite = {
      nome: e.nome,
      planoId: e.planoId,
      diasDeTrial: numero(e.diasDeTrial) ?? 0,
      descontoPercentual: e.tipoDesconto === 'percentual' ? quanto : null,
      descontoValor: e.tipoDesconto === 'valor' ? quanto : null,
      mesesDeDesconto: numero(e.mesesDeDesconto),
      limiteDeUsos: numero(e.limiteDeUsos),
      validoAte: e.validoAte || null,
      ativo: e.ativo,
      ...(e.id ? {} : { codigo: e.codigo.trim() || null }),
    };
    (e.id ? this.cliente.atualizar(e.id, pedido) : this.cliente.criar(pedido)).subscribe({
      next: () => {
        this.toast.sucesso(e.id ? 'Convite salvo.' : 'Convite criado. Use "Copiar link" para enviar.');
        this.edicao.set(null);
        this.carregar();
      },
      error: (erro: unknown) => this.toast.erro(mensagemDeErro(erro)),
    });
  }

  private carregar(): void {
    this.cliente.listar().subscribe({
      next: (lista) => this.convites.set(lista),
      error: (erro: unknown) => this.toast.erro(mensagemDeErro(erro)),
    });
  }
}
