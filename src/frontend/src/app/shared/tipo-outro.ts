import { AbstractControl, ValidationErrors } from '@angular/forms';
import { TIPO_OUTRO_MAXIMO } from '../core/negocio.client';

/** Caractere de controle (quebra de linha, tab...): o nome livre tem uma linha só (SPEC-072 §5.2.3). */
const CARACTERE_DE_CONTROLE = /[\u0000-\u001f\u007f-\u009f]/;

export const MENSAGEM_TIPO_VAZIO = 'Informe o tipo do evento.';
export const MENSAGEM_TIPO_LONGO = `O tipo do evento pode ter até ${TIPO_OUTRO_MAXIMO} caracteres.`;
export const MENSAGEM_TIPO_CONTROLE = 'Use só letras, números e pontuação no tipo do evento.';

/**
 * Valida o nome livre do tipo "Outro", com as mesmas regras do servidor: de 1 a 40 caracteres depois de tirar os
 * espaços das pontas, em uma linha. Devolve a mensagem ou `null` quando vale.
 */
export function validarTipoOutro(texto: string | null | undefined): string | null {
  const limpo = (texto ?? '').trim();
  if (!limpo) return MENSAGEM_TIPO_VAZIO;
  if (CARACTERE_DE_CONTROLE.test(limpo)) return MENSAGEM_TIPO_CONTROLE;
  if (limpo.length > TIPO_OUTRO_MAXIMO) return MENSAGEM_TIPO_LONGO;
  return null;
}

/** Validador de campo reativo: o erro leva a mensagem pronta em `tipoOutro`. */
export function tipoOutroValido(controle: AbstractControl<string | null>): ValidationErrors | null {
  const mensagem = validarTipoOutro(controle.value);
  return mensagem ? { tipoOutro: mensagem } : null;
}
