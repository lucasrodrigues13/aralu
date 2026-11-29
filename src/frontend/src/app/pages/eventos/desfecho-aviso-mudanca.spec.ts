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

  it('falha parcial: aviso com as contagens, sem nome nem e-mail, e a concordância certa', () => {
    const texto = (enviados: number, falhas: number) => desfechoDoEnvio({ enviados, falhas });

    expect(texto(1, 2)).toEqual({
      tipo: 'aviso',
      mensagem: 'Evento atualizado. O aviso chegou a 1 cliente; 2 não receberam. Confira os e-mails cadastrados.',
    });
    expect(texto(1, 1).mensagem).toBe('Evento atualizado. O aviso chegou a 1 cliente; 1 não recebeu. Confira os e-mails cadastrados.');
    expect(texto(2, 1).mensagem).toBe('Evento atualizado. O aviso chegou a 2 clientes; 1 não recebeu. Confira os e-mails cadastrados.');
    expect(texto(3, 2).mensagem).toBe('Evento atualizado. O aviso chegou a 3 clientes; 2 não receberam. Confira os e-mails cadastrados.');
  });

  it('todos falharam: avisa que não chegou a nenhum cliente, sem repetir a ideia', () => {
    expect(desfechoDoEnvio({ enviados: 0, falhas: 1 })).toEqual({
      tipo: 'aviso',
      mensagem: 'Evento atualizado, mas o aviso não chegou a nenhum cliente. Confira os e-mails cadastrados.',
    });
    expect(desfechoDoEnvio({ enviados: 0, falhas: 3 }).mensagem).toBe(
      'Evento atualizado, mas o aviso não chegou a nenhum cliente. Confira os e-mails cadastrados.',
    );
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
