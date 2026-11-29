import { Component, inject } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { ContratoFunil, NegocioClient, PedidoParcelas } from '../../core/negocio.client';
import { GdDinheiroPipe } from '../../shared/gd-dinheiro.pipe';
import { mensagemDeErro } from '../../core/mensagem-erro';
import { ToastService } from '../../core/toast.service';
import { CampoDataComponent } from '../../shared/campo-data';
import { CampoDinheiroComponent } from '../../shared/campo-dinheiro';
import { deDataParaIso } from '../../shared/data';
import { FecharModal } from '../../shared/fechar-modal';

/**
 * Parcelamento do contrato (SPEC-041): "à vista" (1 parcela) ou em N parcelas mensais, com entrada opcional.
 * O total é o valor do orçamento aprovado; o servidor calcula as parcelas e substitui as anteriores.
 */
@Component({
  selector: 'app-definir-parcelas-contrato-dialog',
  imports: [FecharModal, ReactiveFormsModule, MatDialogModule, MatButtonModule, MatFormFieldModule, MatInputModule, MatSelectModule, CampoDataComponent, CampoDinheiroComponent, GdDinheiroPipe],
  template: `
    <h2 mat-dialog-title>{{ dados.parcelas.length ? 'Refazer parcelamento' : 'Parcelar contrato' }} <app-fechar-modal /></h2>
    <p class="text-muted text-sm px-6 -mt-2 mb-4">
      @if (dados.lancado) {
        {{ dados.oportunidadeNome }}. O valor lançado é {{ dados.valorTotal | gdDinheiro }}. Para receber de uma vez, use 1 parcela.
      } @else {
        {{ dados.oportunidadeNome }}. O valor vem do orçamento aprovado. Para receber de uma vez, use 1 parcela.
      }
    </p>
    <mat-dialog-content>
      <form id="parcelar" class="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-4" [formGroup]="form" (ngSubmit)="salvar()">
        <div class="campo">
          <mat-label class="font-semibold mb-2 block">Número de parcelas</mat-label>
          <mat-form-field appearance="outline" class="w-full">
            <input [attr.aria-label]="'Número de parcelas'" matInput type="number" min="1" max="120" formControlName="quantidade" />
          </mat-form-field>
        </div>
        <app-campo-data rotulo="Vencimento da 1ª parcela" formControlName="primeira" />
        <div class="campo sm:col-span-2">
          <mat-label class="font-semibold mb-2 block">Entrada</mat-label>
          <mat-form-field appearance="outline" class="w-full">
            <mat-select [attr.aria-label]="'Entrada'" formControlName="comEntrada">
              <mat-option [value]="false">Sem entrada</mat-option>
              <mat-option [value]="true">Com entrada</mat-option>
            </mat-select>
          </mat-form-field>
        </div>
        @if (form.controls.comEntrada.value) {
          <app-campo-dinheiro rotulo="Valor da entrada" formControlName="valorEntrada" />
          <app-campo-data rotulo="Data da entrada" formControlName="dataEntrada" />
        }
      </form>
      @if (erro) { <p class="text-error text-xs">{{ erro }}</p> }
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button mat-stroked-button type="button" (click)="ref.close()">Cancelar</button>
      <button mat-flat-button type="submit" form="parcelar">Salvar parcelamento</button>
    </mat-dialog-actions>
  `,
})
export class DefinirParcelasContratoDialog {
  protected readonly dados = inject<ContratoFunil>(MAT_DIALOG_DATA);
  protected readonly ref = inject(MatDialogRef<DefinirParcelasContratoDialog, boolean>);
  private readonly negocio = inject(NegocioClient);
  private readonly toast = inject(ToastService);
  private readonly fb = inject(FormBuilder);
  protected erro = '';
  protected readonly form = this.fb.group({
    quantidade: this.fb.control<number | null>(1, [Validators.required, Validators.min(1), Validators.max(120)]),
    primeira: this.fb.control<Date | null>(null, Validators.required),
    comEntrada: this.fb.nonNullable.control(false),
    valorEntrada: this.fb.control<number | null>(null),
    dataEntrada: this.fb.control<Date | null>(null),
  });

  protected salvar(): void {
    const v = this.form.getRawValue();
    if (!v.quantidade || v.quantidade < 1 || v.quantidade > 120 || !v.primeira) {
      this.erro = 'Informe o número de parcelas (1 a 120) e o vencimento da primeira.';
      return;
    }
    if (v.comEntrada && (!v.valorEntrada || v.valorEntrada <= 0 || !v.dataEntrada)) {
      this.erro = 'Informe o valor e a data da entrada.';
      return;
    }
    const pedido: PedidoParcelas = {
      quantidadeParcelas: v.quantidade,
      primeiraParcela: deDataParaIso(v.primeira),
      comEntrada: v.comEntrada,
      baseEntrada: v.comEntrada ? 'Valor' : null,
      valorEntrada: v.comEntrada ? v.valorEntrada : null,
      dataEntrada: v.comEntrada ? deDataParaIso(v.dataEntrada) : null,
    };
    this.negocio.definirParcelasContratoFunil(this.dados.id, pedido).subscribe({
      next: () => {
        this.toast.sucesso('Parcelamento salvo.');
        this.ref.close(true);
      },
      error: (erro: unknown) => (this.erro = mensagemDeErro(erro)),
    });
  }
}
