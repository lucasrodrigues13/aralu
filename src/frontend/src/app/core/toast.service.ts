import { Injectable, inject } from '@angular/core';
import { MatSnackBar } from '@angular/material/snack-bar';
import { ToastAviso } from './toast-aviso';

@Injectable({ providedIn: 'root' })
export class ToastService {
  private readonly snack = inject(MatSnackBar);

  sucesso(mensagem: string): void {
    this.abrir(mensagem, 'toast-sucesso', 4000);
  }

  erro(mensagem: string): void {
    this.abrir(mensagem, 'toast-erro', 6000);
  }

  /** Deu certo, mas com ressalva (por exemplo, parte dos e-mails não saiu). */
  aviso(mensagem: string): void {
    this.abrir(mensagem, 'toast-aviso', 8000);
  }

  /**
   * Aviso de algo que já foi feito, com "Desfazer" por 5 s (docs/marca/regras-de-design.md, 8). Nunca para erro.
   * `aoDesfazer` só roda se a pessoa tocar em Desfazer antes de o aviso sumir.
   */
  desfazer(mensagem: string, aoDesfazer: () => void): void {
    const texto = mensagem.trim();
    if (!texto) {
      return;
    }

    this.snack
      .openFromComponent(ToastAviso, {
        data: { mensagem: texto, erro: false, aviso: false, acao: 'Desfazer' },
        duration: 5000,
        horizontalPosition: 'end',
        verticalPosition: 'top',
        panelClass: ['aralu-toast', 'toast-sucesso'],
      })
      .onAction()
      .subscribe(() => aoDesfazer());
  }

  private abrir(mensagem: string, estilo: string, duration: number): void {
    const texto = mensagem.trim();
    if (!texto) {
      return;
    }

    this.snack.openFromComponent(ToastAviso, {
      data: { mensagem: texto, erro: estilo === 'toast-erro', aviso: estilo === 'toast-aviso' },
      duration,
      horizontalPosition: 'end',
      verticalPosition: 'top',
      panelClass: ['aralu-toast', estilo],
    });
  }
}
