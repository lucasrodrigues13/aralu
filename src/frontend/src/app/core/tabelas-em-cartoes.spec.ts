import { describe, expect, it } from 'vitest';
import { prepararTabelas } from './tabelas-em-cartoes';

function montar(html: string): HTMLElement {
  const raiz = document.createElement('div');
  raiz.innerHTML = html;
  return raiz;
}

const LISTA = `
  <table>
    <thead><tr><th>Cliente</th><th>Contato</th><th>Eventos</th><th>Ações</th></tr></thead>
    <tbody>
      <tr><td>Beatriz Monteiro</td><td>beatriz@email.test</td><td>1 evento</td><td><button>Editar</button></td></tr>
      <tr><td colspan="4">Detalhe aberto</td></tr>
    </tbody>
  </table>`;

describe('tabelas em cartões no celular (card #139)', () => {
  it('cada célula ganha o nome da coluna e a tabela ganha a classe e os papéis', () => {
    const raiz = montar(LISTA);
    prepararTabelas(raiz);

    const tabela = raiz.querySelector('table')!;
    expect(tabela.classList.contains('tabela-cartoes')).toBe(true);
    expect(tabela.getAttribute('role')).toBe('table');
    const celulas = Array.from(raiz.querySelectorAll('tbody tr:first-child td'));
    expect(celulas.map((celula) => celula.getAttribute('data-rotulo'))).toEqual(['Cliente', 'Contato', 'Eventos', 'Ações']);
    expect(celulas.every((celula) => celula.getAttribute('role') === 'cell')).toBe(true);
    expect(raiz.querySelector('thead th')!.getAttribute('role')).toBe('columnheader');
    expect(raiz.querySelector('tbody tr')!.getAttribute('role')).toBe('row');
  });

  it('célula que ocupa várias colunas fica sem rótulo', () => {
    const raiz = montar(LISTA);
    prepararTabelas(raiz);
    expect(raiz.querySelector('td[colspan]')!.getAttribute('data-rotulo')).toBe('');
  });

  it('acompanha coluna que some: o rótulo segue a posição real da célula', () => {
    const raiz = montar(LISTA);
    prepararTabelas(raiz);
    raiz.querySelector('thead th:nth-child(2)')!.remove();
    raiz.querySelector('tbody tr:first-child td:nth-child(2)')!.remove();
    // Com 3 colunas a tabela continua valendo; os rótulos são recalculados.
    prepararTabelas(raiz);
    expect(Array.from(raiz.querySelectorAll('tbody tr:first-child td')).map((celula) => celula.getAttribute('data-rotulo'))).toEqual(['Cliente', 'Eventos', 'Ações']);
  });

  it.each([
    ['sem cabeçalho', '<table><tbody><tr><td>a</td><td>b</td><td>c</td></tr></tbody></table>'],
    ['com menos de 3 colunas', '<table><thead><tr><th>Nome</th><th>Ações</th></tr></thead><tbody><tr><td>a</td><td>b</td></tr></tbody></table>'],
    ['dentro da lista de tarefas', `<div class="lista-tarefas">${LISTA}</div>`],
    ['marcada com sem-cartoes', LISTA.replace('<table>', '<table class="sem-cartoes">')],
  ])('não mexe em tabela %s', (_caso, html) => {
    const raiz = montar(html);
    prepararTabelas(raiz);
    expect(raiz.querySelector('table')!.classList.contains('tabela-cartoes')).toBe(false);
    expect(raiz.querySelector('td')!.hasAttribute('data-rotulo')).toBe(false);
  });

  it('não troca o papel que a tela já escreveu', () => {
    const raiz = montar(LISTA.replace('<table>', '<table role="grid">'));
    prepararTabelas(raiz);
    expect(raiz.querySelector('table')!.getAttribute('role')).toBe('grid');
  });
});
