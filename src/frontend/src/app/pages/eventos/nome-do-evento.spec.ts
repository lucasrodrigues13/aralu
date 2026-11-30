import { FormControl } from '@angular/forms';
import { nomeObrigatorio, nomesDoPedido } from './nome-do-evento';

describe('nome do evento (card #86)', () => {
  it('vazio, nulo ou só espaços é inválido; com texto é válido', () => {
    expect(nomeObrigatorio(new FormControl(''))).toEqual({ required: true });
    expect(nomeObrigatorio(new FormControl(null))).toEqual({ required: true });
    expect(nomeObrigatorio(new FormControl('   '))).toEqual({ required: true });
    expect(nomeObrigatorio(new FormControl('Casamento Ana e Bia'))).toBeNull();
  });

  it('casamento envia nome, Nome 1 e Nome 2 separados, sem montar "A & B"', () => {
    expect(nomesDoPedido('Casamento', { nome: ' Casamento Ana e Bia ', primeiroNome: 'Ana', segundoNome: ' Bia ' })).toEqual({
      nome: 'Casamento Ana e Bia',
      primeiroNome: 'Ana',
      segundoNome: 'Bia',
    });
  });

  it('casamento com Nome 1 e Nome 2 vazios mantém o nome do evento', () => {
    expect(nomesDoPedido('Casamento', { nome: 'Ana & Bia', primeiroNome: '', segundoNome: '' })).toEqual({
      nome: 'Ana & Bia',
      primeiroNome: '',
      segundoNome: '',
    });
  });

  it('outros tipos enviam o nome também em primeiroNome', () => {
    expect(nomesDoPedido('Aniversario', { nome: 'Aniversário de 50 anos', primeiroNome: 'lixo', segundoNome: 'lixo' })).toEqual({
      nome: 'Aniversário de 50 anos',
      primeiroNome: 'Aniversário de 50 anos',
      segundoNome: '',
    });
  });
});
