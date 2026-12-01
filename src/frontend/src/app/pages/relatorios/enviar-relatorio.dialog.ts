import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { mensagemDeErro } from '../../core/mensagem-erro';
import { RelatoriosClient, RelatorioTarefas } from '../../core/relatorios.client';
import { ToastService } from '../../core/toast.service';
import { FecharModal } from '../../shared/fechar-modal';
import { MatIconModule } from '../../shared/icones';
import { linkWhatsApp, OpcoesRelatorio, rotuloPeriodo, textoWhatsApp } from './relatorio-tarefas';

export interface DadosEnviarRelatorio {
  relatorio: RelatorioTarefas;
  opcoes: OpcoesRelatorio;
}

interface Escolha {
  clienteId: string;
  nome: string;
  temEmail: boolean;
  whatsApp: string | null;
  email: boolean;
  zap: boolean;
}

const MAXIMO_RECADO = 1000;

/**
 * Enviar para a cliente (SPEC-082 P2, §12.5): os contatos salvos dos clientes do evento, com e-mail e WhatsApp.
 * O e-mail sai pela API; o WhatsApp abre o `wa.me` com o texto pronto. O navegador só deixa abrir uma janela por
 * clique, então o primeiro WhatsApp abre na hora e os outros ficam como links no fim.
 */
@Component({
  selector: 'app-enviar-relatorio-dialog',
  imports: [FecharModal, FormsModule, MatButtonModule, MatCheckboxModule, MatDialogModule, MatFormFieldModule, MatIconModule, MatInputModule],
  template: `
    <h2 mat-dialog-title>Enviar para a cliente <app-fechar-modal /></h2>
    <p class="text-muted text-sm px-6 -mt-2 mb-4">{{ dados.relatorio.evento?.nome }} · {{ periodo }}. Só vão as tarefas que a cliente pode ver.</p>
    <mat-dialog-content>
      @if (pendentes().length === 0 && !concluido()) {
        @if (escolhas().length === 0) {
          <p>Nenhum cliente cadastrado neste evento. Vincule o cliente na tela do evento para enviar.</p>
        } @else {
          <table class="tabela w-full" aria-label="Contatos dos clientes do evento">
            <thead><tr><th scope="col">Cliente</th><th scope="col" class="text-center!">E-mail</th><th scope="col" class="text-center!">WhatsApp</th></tr></thead>
            <tbody>
              @for (escolha of escolhas(); track escolha.clienteId) {
                <tr>
                  <td>{{ escolha.nome }}</td>
                  <td class="text-center!">
                    @if (escolha.temEmail) {
                      <mat-checkbox [checked]="escolha.email" (change)="marcar(escolha, 'email', $event.checked)" [aria-label]="'E-mail para ' + escolha.nome" />
                    } @else { <span class="text-xs text-muted">sem e-mail</span> }
                  </td>
                  <td class="text-center!">
                    @if (escolha.whatsApp) {
                      <mat-checkbox [checked]="escolha.zap" (change)="marcar(escolha, 'zap', $event.checked)" [aria-label]="'WhatsApp para ' + escolha.nome" />
                    } @else { <span class="text-xs text-muted">sem celular</span> }
                  </td>
                </tr>
              }
            </tbody>
          </table>
          <mat-form-field appearance="outline" class="w-full mt-4">
            <mat-label>Recado (opcional)</mat-label>
            <textarea matInput rows="3" [maxlength]="maximoRecado" [(ngModel)]="recado" placeholder="Ex.: Oi! Segue o andamento desta semana."></textarea>
            <mat-hint align="end">{{ recado.length }} / {{ maximoRecado }}</mat-hint>
          </mat-form-field>
        }
      } @else {
        @if (resultadoEmail(); as resultado) { <p class="mb-3"><mat-icon class="align-middle">check_circle</mat-icon> {{ resultado }}</p> }
        @if (pendentes().length > 0) {
          <p class="mb-2">Abra o WhatsApp de cada contato para enviar:</p>
          <ul class="flex flex-col gap-2">
            @for (contato of pendentes(); track contato.clienteId) {
              <li><a mat-stroked-button [href]="link(contato)" target="_blank" rel="noopener" (click)="abriu(contato.clienteId)"><mat-icon>chat</mat-icon> WhatsApp de {{ contato.nome }}</a></li>
            }
          </ul>
        }
      }
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      @if (pendentes().length === 0 && !concluido()) {
        <button mat-stroked-button type="button" mat-dialog-close>Cancelar</button>
        <button mat-flat-button type="button" [disabled]="!podeEnviar() || enviando()" (click)="enviar()"><mat-icon>send</mat-icon> Enviar</button>
      } @else {
        <button mat-flat-button type="button" mat-dialog-close>Concluir</button>
      }
    </mat-dialog-actions>
  `,
})
export class EnviarRelatorioDialog {
  protected readonly dados = inject<DadosEnviarRelatorio>(MAT_DIALOG_DATA);
  private readonly cliente = inject(RelatoriosClient);
  private readonly toast = inject(ToastService);
  private readonly ref = inject(MatDialogRef<EnviarRelatorioDialog>);

  protected readonly maximoRecado = MAXIMO_RECADO;
  protected readonly periodo = rotuloPeriodo(this.dados.relatorio);
  protected recado = '';
  protected readonly escolhas = signal<Escolha[]>(
    this.dados.relatorio.contatos.map((contato) => ({ ...contato, email: contato.temEmail, zap: false })),
  );
  protected readonly enviando = signal(false);
  protected readonly concluido = signal(false);
  protected readonly resultadoEmail = signal('');
  protected readonly pendentes = signal<Escolha[]>([]);
  protected readonly podeEnviar = computed(() => this.escolhas().some((escolha) => escolha.email || escolha.zap));

  protected marcar(escolha: Escolha, canal: 'email' | 'zap', valor: boolean): void {
    this.escolhas.update((lista) => lista.map((item) => (item.clienteId === escolha.clienteId ? { ...item, [canal]: valor } : item)));
  }

  protected link(contato: Escolha): string {
    return linkWhatsApp(contato.whatsApp ?? '', textoWhatsApp(this.dados.relatorio, this.dados.opcoes, this.recado));
  }

  protected abriu(clienteId: string): void {
    this.pendentes.update((lista) => lista.filter((item) => item.clienteId !== clienteId));
  }

  protected enviar(): void {
    const escolhas = this.escolhas();
    const porZap = escolhas.filter((escolha) => escolha.zap && escolha.whatsApp);
    const porEmail = escolhas.filter((escolha) => escolha.email && escolha.temEmail);

    // O primeiro WhatsApp abre ainda dentro do clique (o bloqueador de pop-up deixa); os outros viram links.
    if (porZap.length > 0) window.open(this.link(porZap[0]), '_blank', 'noopener');
    this.pendentes.set(porZap.slice(1));

    if (porEmail.length === 0) {
      this.concluir();
      return;
    }

    this.enviando.set(true);
    const { relatorio, opcoes } = this.dados;
    this.cliente
      .enviarTarefas({
        eventoId: relatorio.evento!.id,
        inicio: relatorio.inicio,
        fim: relatorio.fim,
        clientes: porEmail.map((escolha) => escolha.clienteId),
        incluirAtrasadas: opcoes.incluirAtrasadas,
        incluirDescricao: opcoes.incluirDescricao,
        incluirLista: opcoes.incluirLista,
        recado: this.recado.trim() || null,
      })
      .subscribe({
        next: ({ enviados, falhas }) => {
          this.enviando.set(false);
          const texto = enviados === 1 ? 'E-mail enviado para 1 cliente.' : `E-mail enviado para ${enviados} clientes.`;
          this.resultadoEmail.set(falhas > 0 ? `${texto} ${falhas} não ${falhas === 1 ? 'foi entregue' : 'foram entregues'}: confira o e-mail no cadastro.` : texto);
          this.concluir();
        },
        error: (erro: unknown) => {
          this.enviando.set(false);
          this.toast.erro(mensagemDeErro(erro));
          if (this.pendentes().length > 0 || porZap.length > 0) this.concluido.set(true);
        },
      });
  }

  private concluir(): void {
    if (this.pendentes().length === 0) {
      this.toast.sucesso(this.resultadoEmail() || 'WhatsApp aberto com o relatório.');
      this.ref.close(true);
      return;
    }
    this.concluido.set(true);
  }
}
