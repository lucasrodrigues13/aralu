import { Component, computed, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { PreviaAvisoMudanca } from '../../core/negocio.client';
import { FecharModal } from '../../shared/fechar-modal';

export interface AvisoMudancaDados {
  previa: PreviaAvisoMudanca;
  tipo: string;
}

/** enviar = salva e avisa; nao = salva sem avisar; undefined = volta para a edição sem salvar (card #83). */
export type AvisoMudancaEscolha = { enviar: true; recado: string | null } | { enviar: false };

export const RECADO_MAXIMO = 1000;

@Component({
  selector: 'app-aviso-mudanca',
  imports: [FecharModal, MatDialogModule, MatButtonModule, MatFormFieldModule, MatInputModule],
  template: `
    <h2 mat-dialog-title>Avisar {{ quem() }} sobre a mudança? <app-fechar-modal [manual]="true" (fechar)="ref.close(undefined)" /></h2>
    <mat-dialog-content>
      <p class="mb-3">O e-mail vai para {{ para() }}. Confira a mensagem antes de enviar.</p>
      <div class="aviso rounded-lg p-4 mb-4">
        <p class="text-sm text-muted mb-1">Assunto: {{ dados.previa.assunto }}</p>
        <p class="font-semibold mb-2">{{ dados.previa.titulo }}</p>
        @for (paragrafo of dados.previa.paragrafos; track $index) { <p class="mb-1">{{ paragrafo }}</p> }
        @if (recadoLimpo()) { <p class="mb-1 recado">{{ recadoLimpo() }}</p> }
        @if (dados.previa.nota) { <p class="text-sm text-muted mt-2">{{ dados.previa.nota }}</p> }
      </div>
      <mat-label class="font-semibold mb-2 block">Recado (opcional)</mat-label>
      <mat-form-field appearance="outline" class="w-full">
        <textarea matInput aria-label="Recado (opcional)" rows="3" [attr.maxlength]="maximo" [value]="recado()" (input)="recado.set($any($event.target).value)"></textarea>
        <mat-hint align="end">{{ recado().length }}/{{ maximo }}</mat-hint>
      </mat-form-field>
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button mat-stroked-button type="button" (click)="ref.close(undefined)">Voltar</button>
      <button mat-stroked-button type="button" (click)="ref.close({ enviar: false })">Salvar sem avisar</button>
      <button mat-flat-button type="button" (click)="ref.close({ enviar: true, recado: recadoLimpo() })">Salvar e avisar</button>
    </mat-dialog-actions>
  `,
  styles: `
    .aviso { background: var(--mat-sys-surface-container-low); border: 1px solid var(--mat-sys-outline-variant); }
    .recado { white-space: pre-line; }
  `,
})
export class AvisoMudancaDialog {
  protected readonly ref = inject(MatDialogRef<AvisoMudancaDialog, AvisoMudancaEscolha | undefined>);
  protected readonly dados = inject<AvisoMudancaDados>(MAT_DIALOG_DATA);
  protected readonly maximo = RECADO_MAXIMO;
  protected readonly recado = signal('');
  protected readonly recadoLimpo = computed(() => this.recado().trim() || null);
  protected readonly quem = computed(() => {
    if (this.dados.tipo === 'Casamento') {
      return 'o casal';
    }
    return this.dados.previa.destinatarios.length > 1 ? 'os clientes' : 'o cliente';
  });
  protected readonly para = computed(() =>
    this.dados.previa.destinatarios.map((destino) => `${destino.nome} (${destino.email})`).join(', '));
}
