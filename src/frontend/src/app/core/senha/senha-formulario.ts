import { HttpErrorResponse } from '@angular/common/http';
import { AbstractControl, ValidationErrors, ValidatorFn } from '@angular/forms';
import { avaliarSenha } from './avaliar-senha';

/** Erro do campo quando a senha é fraca: o formulário não chama a API (SPEC-076 D2). */
export const ERRO_SENHA_FRACA = 'A senha ainda é fraca. Veja o que falta abaixo.';

/**
 * Validador do campo de senha nova: falha com `fraca` quando o servidor recusaria (mesma regra de `avaliarSenha`).
 * Campo vazio não é "fraca": o `required` cuida dele. `email` devolve o e-mail da conta, quando a tela o conhece.
 */
export function senhaNaoFraca(email: () => string | null | undefined): ValidatorFn {
  return (controle: AbstractControl): ValidationErrors | null => {
    const senha = (controle.value as string | null) ?? '';
    return senha.length > 0 && avaliarSenha(senha, email()).nivel === 'fraca' ? { fraca: true } : null;
  };
}

/**
 * Mensagem do servidor quando ele recusa a senha nova (400 com `motivo`: `curta`, `comum` ou `regras`).
 * Devolve `null` para qualquer outro erro, que segue no toast como antes.
 */
export function mensagemDeSenhaRecusada(erro: unknown): string | null {
  if (!(erro instanceof HttpErrorResponse) || erro.status !== 400) {
    return null;
  }
  const corpo = erro.error as { message?: unknown; motivo?: unknown } | null;
  const motivoDeSenha = corpo?.motivo === 'curta' || corpo?.motivo === 'comum' || corpo?.motivo === 'regras';
  return motivoDeSenha && typeof corpo?.message === 'string' && corpo.message.trim() ? corpo.message : null;
}
