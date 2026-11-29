import { AbstractControl, ValidationErrors } from '@angular/forms';

/** Limites do servidor (SPEC-073 §5.3): o campo já impede digitar além deles. */
export const NOME_DO_EVENTO_MAXIMO = 200;
export const NOME_DO_CASAL_MAXIMO = 120;

/** Nome do evento obrigatório: vazio ou só espaços não vale (o servidor responde 400 "Informe o nome do evento."). */
export function nomeObrigatorio(controle: AbstractControl<string | null>): ValidationErrors | null {
  return (controle.value ?? '').trim() ? null : { required: true };
}

/**
 * Nomes do pedido de edição. Casamento envia o nome do evento e, à parte, Nome 1 e Nome 2 (que não mudam o nome
 * do evento). Os outros tipos têm um campo só: o servidor grava `PrimeiroNome = nome` e `SegundoNome = nulo`.
 */
export function nomesDoPedido(tipo: string, valor: { nome: string | null; primeiroNome: string | null; segundoNome: string | null }) {
  const nome = (valor.nome ?? '').trim();
  if (tipo === 'Casamento') {
    return { nome, primeiroNome: (valor.primeiroNome ?? '').trim(), segundoNome: (valor.segundoNome ?? '').trim() };
  }
  return { nome, primeiroNome: nome, segundoNome: '' };
}
