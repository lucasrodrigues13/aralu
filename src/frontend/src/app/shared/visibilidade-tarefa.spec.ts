import { ajustarVisibilidade, clienteResponsavel } from './visibilidade-tarefa';

describe('visibilidade da tarefa com Cliente responsável (card #90)', () => {
  it('Cliente entre os responsáveis da tarefa conta', () => {
    expect(clienteResponsavel(['Cliente'], [])).toBe(true);
    expect(clienteResponsavel(['Organizer', 'Cliente'], [])).toBe(true);
  });

  it('Cliente como responsável de um item da checklist conta', () => {
    expect(clienteResponsavel(['Organizer'], ['', null, 'Cliente'])).toBe(true);
  });

  it('sem Cliente em lugar nenhum, não conta', () => {
    expect(clienteResponsavel(['Organizer', 'Assistente:a1'], ['Assistente:a1', '', undefined])).toBe(false);
  });

  it('"Só eu" com Cliente responsável troca para "Cliente"', () => {
    expect(ajustarVisibilidade('SoEu', true)).toEqual({ visibilidade: 'Cliente', trocou: true });
  });

  it('"Compartilhada" e "Cliente" ficam como estão', () => {
    expect(ajustarVisibilidade('Compartilhada', true)).toEqual({ visibilidade: 'Compartilhada', trocou: false });
    expect(ajustarVisibilidade('Cliente', true)).toEqual({ visibilidade: 'Cliente', trocou: false });
  });

  it('tirar a Cliente não volta para "Só eu" nem mexe em nada', () => {
    expect(ajustarVisibilidade('Cliente', false)).toEqual({ visibilidade: 'Cliente', trocou: false });
    expect(ajustarVisibilidade('SoEu', false)).toEqual({ visibilidade: 'SoEu', trocou: false });
  });
});
