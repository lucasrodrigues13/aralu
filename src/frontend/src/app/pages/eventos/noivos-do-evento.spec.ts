import { nomesDoCasal } from './noivos-do-evento';

describe('nomesDoCasal', () => {
  const evento = { primeiroNome: 'Ana & Bruno', segundoNome: null, nomeDoEvento: 'Ana & Bruno' };

  it('preenche Nome 1 e Nome 2 pelos clientes, na ordem da lista', () => {
    const clientes = [{ nome: 'Bruno Lima', papel: 'Noivo' }, { nome: 'Ana Souza', papel: 'Noiva' }];
    expect(nomesDoCasal(clientes, evento)).toEqual({ nome1: 'Bruno Lima', nome2: 'Ana Souza', deClientes: true });
  });

  it('casal do mesmo papel preenche os dois campos', () => {
    const clientes = [{ nome: 'Ana Souza', papel: 'Noiva' }, { nome: 'Bia Lima', papel: 'Noiva' }];
    expect(nomesDoCasal(clientes, evento)).toEqual({ nome1: 'Ana Souza', nome2: 'Bia Lima', deClientes: true });
  });

  it('um cliente só preenche só o Nome 1', () => {
    expect(nomesDoCasal([{ nome: 'Bruno Lima', papel: 'Noivo' }], evento)).toEqual({ nome1: 'Bruno Lima', nome2: '', deClientes: true });
  });

  it('ignora clientes de outros papéis e não usa o nome do evento', () => {
    expect(nomesDoCasal([{ nome: 'Marta', papel: 'Mae' }], evento)).toEqual({ nome1: '', nome2: '', deClientes: false });
  });

  it('o valor gravado vem antes do papel do cliente', () => {
    const gravados = { primeiroNome: 'Ana', segundoNome: null, nomeDoEvento: 'Ana & Bia' };
    const clientes = [{ nome: 'Ana Souza', papel: 'Noiva' }];
    expect(nomesDoCasal(clientes, gravados)).toEqual({ nome1: 'Ana', nome2: '', deClientes: false });
  });

  it('o cliente completa só o campo que ficou livre', () => {
    const gravados = { primeiroNome: 'Ana', segundoNome: null, nomeDoEvento: 'Casamento' };
    const clientes = [{ nome: 'Ana Souza', papel: 'Noiva' }, { nome: 'Bia Lima', papel: 'Noiva' }];
    expect(nomesDoCasal(clientes, gravados)).toEqual({ nome1: 'Ana', nome2: 'Bia Lima', deClientes: true });
  });

  it('mantém os nomes gravados quando não são o nome do evento', () => {
    const gravados = { primeiroNome: 'Ana', segundoNome: 'Bruno', nomeDoEvento: 'Ana & Bruno' };
    expect(nomesDoCasal([], gravados)).toEqual({ nome1: 'Ana', nome2: 'Bruno', deClientes: false });
  });

  it('não repete a mesma pessoa, com ou sem acento e maiúsculas', () => {
    const clientes = [{ nome: 'Ana Souza', papel: 'Noiva' }, { nome: 'ANA SOUZA', papel: 'Noiva' }, { nome: 'Bruno', papel: 'Noivo' }];
    expect(nomesDoCasal(clientes, evento)).toEqual({ nome1: 'Ana Souza', nome2: 'Bruno', deClientes: true });
  });
});
