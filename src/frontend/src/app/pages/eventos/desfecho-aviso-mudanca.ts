import { HttpErrorResponse } from '@angular/common/http';
import { mensagemDeErro } from '../../core/mensagem-erro';

/** Aviso final que a tela mostra depois de salvar o evento; só um por vez (card #83). */
export interface DesfechoDoEvento {
  tipo: 'sucesso' | 'aviso' | 'erro';
  mensagem: string;
}

/** Resposta de POST /api/v1/eventos/{id}/aviso-mudanca: só contagens, sem nome nem e-mail. */
export interface ResultadoDoEnvio {
  enviados: number;
  falhas?: number;
}

export const DESFECHO_SALVO: DesfechoDoEvento = { tipo: 'sucesso', mensagem: 'Evento atualizado.' };

/**
 * 200 do envio: sem falhas é sucesso; com falhas, aviso (alguém não recebeu). Quando todos falham a API responde 400
 * (ver `desfechoDoErroDeEnvio`): o 200 sempre tem ao menos um envio.
 */
export function desfechoDoEnvio(resultado: ResultadoDoEnvio): DesfechoDoEvento {
  const falhas = resultado.falhas ?? 0;
  if (falhas > 0) {
    // Concordância: 1 cliente / 2 clientes; 1 não recebeu / 2 não receberam.
    const clientes = resultado.enviados === 1 ? '1 cliente' : `${resultado.enviados} clientes`;
    const naoRecebeu = falhas === 1 ? '1 não recebeu' : `${falhas} não receberam`;
    return { tipo: 'aviso', mensagem: `Evento atualizado. O aviso chegou a ${clientes}; ${naoRecebeu}. Confira os e-mails cadastrados.` };
  }
  return {
    tipo: 'sucesso',
    mensagem: resultado.enviados === 1
      ? 'Evento atualizado e aviso enviado.'
      : `Evento atualizado e aviso enviado para ${resultado.enviados} clientes.`,
  };
}

/** Texto de quando nenhum cliente recebeu o aviso. O evento já está salvo. */
const MENSAGEM_NENHUM_CLIENTE = 'Evento atualizado, mas o aviso não chegou a nenhum cliente. Confira os e-mails cadastrados.';

/**
 * Erro do envio: o evento já está salvo, e o erro aparece sozinho. O 400 é o caso de todos os envios falharem (ou de
 * nenhum cliente com e-mail): a mensagem diz isso sem repetir "aviso". Outros erros (rede, 5xx) levam a mensagem da API.
 */
export function desfechoDoErroDeEnvio(erro: unknown): DesfechoDoEvento {
  if (erro instanceof HttpErrorResponse && erro.status === 400) {
    return { tipo: 'erro', mensagem: MENSAGEM_NENHUM_CLIENTE };
  }
  return { tipo: 'erro', mensagem: `Evento atualizado, mas o aviso não foi enviado. ${mensagemDeErro(erro)}` };
}
