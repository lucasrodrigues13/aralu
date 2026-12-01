import { beforeAll, describe, expect, it } from 'vitest';
import { GRUPOS_MANUAL, ehAncoraDaHistoria, grupoDaTela, rotaDaSecao, separarTelas } from './manual-conteudo';
import { SECOES_MANUAL, type SecaoManual } from './secoes-manual';

// O projeto não tem os tipos do Node: o fs e o path vêm por import dinâmico, como em secoes-manual.spec.ts.
let html = '';

beforeAll(async () => {
  const fs = await import(/* @vite-ignore */ 'node:' + 'fs');
  const path = await import(/* @vite-ignore */ 'node:' + 'path');
  const raiz = (globalThis as unknown as { process: { cwd(): string } }).process.cwd();
  html = fs.readFileSync(path.resolve(raiz, 'public/manual/index.html'), 'utf8');
});
const idsDeTela = (Object.keys(SECOES_MANUAL) as SecaoManual[]).filter((id) => id.startsWith('tela-'));

describe('Manual de Uso: áreas e páginas de tela', () => {
  it('as 9 áreas vêm da lista oficial e toda tela pertence a uma área', () => {
    expect(GRUPOS_MANUAL).toHaveLength(9);
    expect(GRUPOS_MANUAL.flatMap((grupo) => grupo.telas)).toEqual(idsDeTela);
    expect(GRUPOS_MANUAL.find((grupo) => grupo.id === 'guia-publicas')?.menu).toBe('O que o cliente vê');
    expect(grupoDaTela('tela-eventos')?.id).toBe('guia-gestao-eventos');
    expect(grupoDaTela('tela-que-nao-existe')).toBeUndefined();
  });

  it('o endereço de uma seção é /ajuda/<área> ou /ajuda/<área>/<tela>', () => {
    expect(rotaDaSecao('guia-funil')).toEqual(['/ajuda', 'guia-funil']);
    expect(rotaDaSecao('tela-oportunidades')).toEqual(['/ajuda', 'guia-funil', 'tela-oportunidades']);
  });

  it('cada tela do manual vira uma página com os quatro blocos do molde', () => {
    const telas = separarTelas(html);
    expect([...telas.keys()].sort()).toEqual([...idsDeTela].sort());
    for (const id of idsDeTela) {
      const tela = telas.get(id)!;
      expect(tela.titulo, id).toBe(SECOES_MANUAL[id]);
      expect(tela.resumo.length, id).toBeGreaterThan(10);
      expect(tela.html, id).toContain('O que é');
      expect(tela.html, id).toContain('Para que serve');
      expect(tela.html, id).toContain('Como usar · Exemplo prático');
      expect(tela.html, id).toContain('Como não usar');
    }
  });

  it('a página da tela não repete o título da seção e usa h2 nos subtítulos', () => {
    const tela = separarTelas(html).get('tela-eventos')!;
    expect(tela.html).not.toMatch(/<h2>Eventos<\/h2>/);
    expect(tela.html).toContain('<h2 class="sub">O que dá para fazer</h2>');
    expect(tela.html).not.toContain('<h3');
    expect(tela.resumo.startsWith('Reunir todos os eventos')).toBe(true);
  });

  it.each([
    ['cap-15', true],
    ['cap-15-2', true],
    ['comp-a-1', true],
    ['antes-personagens', true],
    ['sumario', true],
    ['tela-eventos', false],
    ['', false],
    ['cap-15"><img src=x>', false],
    ['javascript:alert(1)', false],
    [null, false],
  ])('âncora da história %s: aceita = %s', (valor, esperado) => {
    expect(ehAncoraDaHistoria(valor)).toBe(esperado);
  });
});
