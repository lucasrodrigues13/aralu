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

/** 200 do envio: sem falhas é sucesso; com falhas, aviso (alguém não recebeu). */
export function desfechoDoEnvio(resultado: ResultadoDoEnvio): DesfechoDoEvento {
  const falhas = resultado.falhas ?? 0;
  if (falhas > 0) {
    return {
      tipo: 'aviso',
      mensagem: `Aviso enviado para ${resultado.enviados} contato(s). ${falhas} não receberam; confira os e-mails cadastrados.`,
    };
  }
  return {
    tipo: 'sucesso',
    mensagem: resultado.enviados === 1
      ? 'Evento atualizado e aviso enviado.'
      : `Evento atualizado e aviso enviado para ${resultado.enviados} clientes.`,
  };
}

/** Erro do envio (por exemplo 400 "Não foi possível enviar o aviso."): o evento já está salvo, e o erro aparece sozinho. */
export function desfechoDoErroDeEnvio(erro: unknown): DesfechoDoEvento {
  return { tipo: 'erro', mensagem: `Evento atualizado, mas o aviso não foi enviado. ${mensagemDeErro(erro)}` };
}
