import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { AssinaturaClient, CancelarResposta, PreviaCancelamento, registrarNoConsole } from '../../core/assinatura.client';
import { mensagemDeErro } from '../../core/mensagem-erro';
import { FecharModal } from '../../shared/fechar-modal';
import { AVISO_502, AVISO_MUDOU, TEXTO_DADOS, textosDoCancelamento } from './cancelamento-textos';

/** O que o diálogo mostra no topo depois de um 409 ou de um erro (SPEC-070 D1). */
interface AlertaDoDialogo {
  tipo: 'mudou' | 'erro';
  texto: string;
}

/** Id do corpo do diálogo que o leitor de tela lê antes dos botões (D8): a frase de abertura e a lista. */
export const DESCRICAO_CANCELAR = 'cancelar-abertura cancelar-itens';

/** Tira do corpo do 409 só a prévia (o resto é `code` e `message`). */
function previaDoCorpo(corpo: Partial<PreviaCancelamento>): PreviaCancelamento {
  return {
    caso: corpo.caso!,
    valorEstorno: corpo.valorEstorno ?? 0,
    formaPagamento: corpo.formaPagamento ?? null,
    prazoEstornoAte: corpo.prazoEstornoAte ?? null,
    acessoAte: corpo.acessoAte ?? null,
    trialTerminaEm: corpo.trialTerminaEm ?? null,
    cobrancasEstorno: corpo.cobrancasEstorno ?? [],
    vencidaEm: corpo.vencidaEm ?? null,
  };
}

/**
 * "Cancelar assinatura" (SPEC-070 D1): diz, antes de confirmar, se haverá estorno, de quanto e o que acontece com o
 * acesso. O servidor decide o caso; este diálogo confirma o caso que a pessoa viu. Se ele mudou (409), mostra a prévia
 * nova e pede a confirmação de novo. Fecha com a resposta do cancelamento; fechar sem confirmar devolve `undefined`.
 */
@Component({
  selector: 'app-cancelar-assinatura-dialog',
  imports: [MatDialogModule, MatButtonModule, MatIconModule, FecharModal],
  template: `
    <h2 mat-dialog-title>Cancelar assinatura <app-fechar-modal [manual]="true" [desabilitado]="enviando()" (fechar)="fechar()" /></h2>
    <mat-dialog-content>
      @if (alerta(); as a) {
        @if (a.tipo === 'mudou') {
          <div class="flex items-center gap-3 rounded p-4 mb-4 bg-light-warning text-warning" role="status">
            <mat-icon aria-hidden="true">info</mat-icon>
            <span>{{ a.texto }}</span>
          </div>
        } @else {
          <div class="flex items-center gap-3 rounded p-4 mb-4 bg-light-error text-error" role="alert">
            <mat-icon aria-hidden="true">error</mat-icon>
            <span>{{ a.texto }}</span>
          </div>
        }
      }
      <p id="cancelar-abertura" class="m-0 mb-4">{{ t().abertura }}</p>
      <dl id="cancelar-itens" class="grid grid-cols-1 gap-y-3 m-0 [&_dt]:text-xs [&_dt]:font-semibold [&_dt]:text-muted [&_dt]:uppercase [&_dd]:m-0 [&_dd]:mt-0.5">
        <div>
          <dt>{{ t().itemRotulo }}</dt>
          <dd class="font-semibold">{{ t().itemTexto }}</dd>
          @if (t().itemDetalhe; as detalhe) {
            <dd class="text-xs text-muted">{{ detalhe }}</dd>
          }
        </div>
        <div>
          <dt>Acesso</dt>
          <dd class="flex items-center gap-2">
            @if (t().acessoBloqueia) {
              <mat-icon aria-hidden="true">lock</mat-icon>
            }
            <span>{{ t().acessoTexto }}</span>
          </dd>
        </div>
        <div>
          <dt>Seus dados</dt>
          <dd>{{ dados }}</dd>
        </div>
      </dl>
      @if (t().nota; as nota) {
        <p class="text-sm text-muted mt-4 mb-0">{{ nota }}</p>
      }
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button mat-stroked-button type="button" [disabled]="enviando()" (click)="fechar()">Manter assinatura</button>
      <button mat-flat-button type="button" class="botao-perigo" [disabled]="enviando()" (click)="confirmar()">{{ t().botao }}</button>
    </mat-dialog-actions>
  `,
})
export class CancelarAssinaturaDialog {
  private readonly cliente = inject(AssinaturaClient);
  private readonly ref = inject(MatDialogRef<CancelarAssinaturaDialog, CancelarResposta | undefined>);
  protected readonly previa = signal<PreviaCancelamento>(inject<PreviaCancelamento>(MAT_DIALOG_DATA));
  protected readonly t = computed(() => textosDoCancelamento(this.previa()));
  protected readonly alerta = signal<AlertaDoDialogo | null>(null);
  protected readonly enviando = signal(false);
  protected readonly dados = TEXTO_DADOS;

  protected fechar(): void {
    if (!this.enviando()) this.ref.close(undefined);
  }

  protected confirmar(): void {
    this.enviando.set(true);
    this.ref.disableClose = true;
    this.alerta.set(null);
    this.cliente.cancelar(this.previa().caso).subscribe({
      next: (resposta) => this.ref.close(resposta),
      error: (erro: unknown) => {
        this.enviando.set(false);
        this.ref.disableClose = false;
        if (erro instanceof HttpErrorResponse) {
          registrarNoConsole('Cancelar (falhou)', erro.error?.diagnostico);
          // O caso mudou entre a prévia e a confirmação: nada foi feito. Mostra a prévia nova e pede a confirmação de novo.
          if (erro.status === 409 && erro.error?.code === 'cancelamento_mudou' && erro.error?.caso) {
            this.previa.set(previaDoCorpo(erro.error));
            this.alerta.set({ tipo: 'mudou', texto: AVISO_MUDOU });
            return;
          }
          if (erro.status === 502) {
            this.alerta.set({ tipo: 'erro', texto: AVISO_502 });
            return;
          }
        }
        this.alerta.set({ tipo: 'erro', texto: mensagemDeErro(erro) });
      },
    });
  }
}
