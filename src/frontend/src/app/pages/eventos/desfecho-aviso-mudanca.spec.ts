import { HttpErrorResponse } from '@angular/common/http';
import { desfechoDoEnvio, desfechoDoErroDeEnvio } from './desfecho-aviso-mudanca';

describe('desfecho do aviso de mudança (card #83)', () => {
  it('sem falhas: sucesso, como antes', () => {
    expect(desfechoDoEnvio({ enviados: 1, falhas: 0 })).toEqual({ tipo: 'sucesso', mensagem: 'Evento atualizado e aviso enviado.' });
    expect(desfechoDoEnvio({ enviados: 2, falhas: 0 })).toEqual({
      tipo: 'sucesso',
      mensagem: 'Evento atualizado e aviso enviado para 2 clientes.',
    });
  });

  it('resposta sem o campo falhas conta como sem falhas', () => {
    expect(desfechoDoEnvio({ enviados: 1 }).tipo).toBe('sucesso');
  });

  it('com falhas: aviso com as contagens, sem nome nem e-mail', () => {
    expect(desfechoDoEnvio({ enviados: 1, falhas: 2 })).toEqual({
      tipo: 'aviso',
      mensagem: 'Aviso enviado para 1 contato(s). 2 não receberam; confira os e-mails cadastrados.',
    });
  });

  it('erro do envio (400): mensagem do servidor, como erro', () => {
    const erro = new HttpErrorResponse({ status: 400, error: { code: 'erro', message: 'Não foi possível enviar o aviso.' } });

    expect(desfechoDoErroDeEnvio(erro)).toEqual({
      tipo: 'erro',
      mensagem: 'Evento atualizado, mas o aviso não foi enviado. Não foi possível enviar o aviso.',
    });
  });

  it('erro sem o contrato da API: mensagem genérica', () => {
    expect(desfechoDoErroDeEnvio(new HttpErrorResponse({ status: 500, error: 'falha' })).mensagem).toBe(
      'Evento atualizado, mas o aviso não foi enviado. Não foi possível concluir a ação.',
    );
  });
});
