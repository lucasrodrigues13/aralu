import { Component, inject } from '@angular/core';
import { AbstractControl, FormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { FecharModal } from '../../shared/fechar-modal';
import { normalizarTexto } from './grupo-tarefa';

export interface EtapaNomeDados {
  /** Nome atual, ao renomear. Sem ele, o modal é o de "Adicionar etapa". */
  nome?: string;
  /** Texto inicial de uma etapa nova (o que já foi digitado na busca do campo "Serviço ou etapa"). */
  sugestao?: string;
  /** Nomes das outras etapas do modelo ou do evento: o nome é único, sem diferenciar maiúsculas. */
  existentes: string[];
}

/** Nome da etapa (SPEC-083): a etapa é só nome e ordem. Usado no editor de modelo e na aba de tarefas do evento. */
@Component({
  selector: 'app-etapa-nome-dialog',
  imports: [FecharModal, ReactiveFormsModule, MatDialogModule, MatButtonModule, MatFormFieldModule, MatInputModule],
  template: `
    <h2 mat-dialog-title>{{ dados.nome ? 'Renomear etapa' : 'Adicionar etapa' }} <app-fechar-modal /></h2>
    <p class="text-muted text-sm px-6 -mt-2 mb-4">Um grupo de tarefas com nome livre, ao lado dos serviços.</p>
    <mat-dialog-content>
      <form id="etapa-nome" [formGroup]="form" (ngSubmit)="confirmar()">
        <div class="campo">
          <mat-label class="font-semibold mb-2 block">Nome da etapa</mat-label>
          <mat-form-field appearance="outline" class="w-full">
            <input matInput aria-label="Nome da etapa" formControlName="nome" maxlength="200" placeholder="Ex.: Reta final" cdkFocusInitial />
            @if (form.controls.nome.hasError('repetido')) {
              <mat-error>Já existe uma etapa com este nome.</mat-error>
            } @else if (form.controls.nome.invalid) {
              <mat-error>Informe o nome da etapa.</mat-error>
            }
          </mat-form-field>
        </div>
      </form>
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button mat-stroked-button type="button" (click)="ref.close()">Cancelar</button>
      <button mat-flat-button type="submit" form="etapa-nome">{{ dados.nome ? 'Renomear' : 'Adicionar' }}</button>
    </mat-dialog-actions>
  `,
})
export class EtapaNomeDialog {
  protected readonly dados = inject<EtapaNomeDados>(MAT_DIALOG_DATA);
  protected readonly ref = inject(MatDialogRef<EtapaNomeDialog, string>);
  private readonly existentes = new Set(this.dados.existentes.map((nome) => normalizarTexto(nome)));
  protected readonly form = inject(FormBuilder).nonNullable.group({
    nome: [this.dados.nome ?? this.dados.sugestao ?? '', [Validators.required, Validators.pattern(/\S/), (controle: AbstractControl): ValidationErrors | null =>
      this.existentes.has(normalizarTexto(controle.value as string)) ? { repetido: true } : null]],
  });

  protected confirmar(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.ref.close(this.form.controls.nome.value.trim());
  }
}
