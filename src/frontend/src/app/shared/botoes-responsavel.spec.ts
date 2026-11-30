import { botaoDasChaves, chavesDoBotao } from './responsaveis';

describe('botões de responsável da tarefa (SPEC-075)', () => {
  const dona = { assistente: false, membroId: null, modelo: false };
  const assistente = { assistente: true, membroId: 'm1', modelo: false };
  const modelo = { assistente: false, membroId: null, modelo: true };

  it('dona: Eu grava Organizer; Eu e cliente grava Organizer + Cliente', () => {
    expect(chavesDoBotao('eu', dona)).toEqual(['Organizer']);
    expect(chavesDoBotao('cliente', dona)).toEqual(['Cliente']);
    expect(chavesDoBotao('euECliente', dona)).toEqual(['Organizer', 'Cliente']);
    expect(chavesDoBotao('assistentes', dona)).toEqual(['Assistente']);
  });

  it('assistente: Eu grava ela mesma e Dona grava Organizer (critério 12)', () => {
    expect(chavesDoBotao('eu', assistente)).toEqual(['Assistente:m1']);
    expect(chavesDoBotao('dona', assistente)).toEqual(['Organizer']);
    expect(chavesDoBotao('euECliente', assistente)).toEqual(['Assistente:m1', 'Cliente']);
  });

  it('nenhum botão grava o papel Equipe (critério 13)', () => {
    for (const botao of ['eu', 'dona', 'cliente', 'euECliente', 'assistentes', 'escolher'] as const) {
      for (const contexto of [dona, assistente, modelo]) {
        expect(chavesDoBotao(botao, contexto)).not.toContain('Equipe');
      }
    }
  });

  it('ida e volta: cada botão reconhece o que gravou', () => {
    for (const botao of ['eu', 'cliente', 'euECliente', 'assistentes'] as const) {
      expect(botaoDasChaves(chavesDoBotao(botao, dona), dona)).toBe(botao);
    }
    for (const botao of ['eu', 'dona', 'cliente', 'euECliente', 'assistentes'] as const) {
      expect(botaoDasChaves(chavesDoBotao(botao, assistente), assistente)).toBe(botao);
    }
  });

  it('a ordem das chaves não importa', () => {
    expect(botaoDasChaves(['Cliente', 'Organizer'], dona)).toBe('euECliente');
  });

  it('duas assistentes pelo nome abrem em Escolher, sem perder ninguém (critério 11)', () => {
    expect(botaoDasChaves(['Assistente:a1', 'Assistente:b2'], dona)).toBe('escolher');
    expect(botaoDasChaves(['Organizer', 'Assistente:a1'], dona)).toBe('escolher');
  });

  it('Dona só é botão para a assistente: para a dona, Organizer é "Eu"', () => {
    expect(botaoDasChaves(['Organizer'], dona)).toBe('eu');
    expect(botaoDasChaves(['Organizer'], assistente)).toBe('dona');
  });

  it('modelo: Organizador, Cliente, Organizador e cliente e Assistentes; combinação fora disso abre em Escolher', () => {
    expect(chavesDoBotao('eu', modelo)).toEqual(['Organizer']);
    expect(botaoDasChaves(['Organizer', 'Cliente'], modelo)).toBe('euECliente');
    expect(botaoDasChaves(['Assistente'], modelo)).toBe('assistentes');
    expect(botaoDasChaves(['Organizer', 'Assistente'], modelo)).toBe('escolher');
  });
});
