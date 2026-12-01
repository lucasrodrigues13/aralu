import { beforeAll, describe, expect, it } from 'vitest';
import { SECOES_MANUAL } from './secoes-manual';

/**
 * O manual é um arquivo estático (SPEC-080 §5.1): o teste o lê como texto e confere as âncoras (§5.6, item 6).
 * O projeto não tem os tipos do Node, então o fs e o path vêm por import dinâmico (o runner dos testes roda no Node).
 */
let html = '';
let ids: string[] = [];
let idsDeSecao: string[] = [];
let lerArquivo: (caminho: string) => string;
let existe: (caminho: string) => boolean;

beforeAll(async () => {
  const fs = await import(/* @vite-ignore */ 'node:' + 'fs');
  const path = await import(/* @vite-ignore */ 'node:' + 'path');
  const raiz = (globalThis as unknown as { process: { cwd(): string } }).process.cwd();
  const resolver = (...partes: string[]) => path.resolve(raiz, ...partes);
  lerArquivo = (caminho) => fs.readFileSync(resolver(caminho), 'utf8');
  existe = (caminho) => fs.existsSync(resolver(caminho));
  html = lerArquivo('public/manual/index.html');
  ids = [...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
  idsDeSecao = ids.filter((id) => id.startsWith('tela-') || id.startsWith('guia-'));
});

describe('âncoras do manual (SPEC-080)', () => {
  it('todo id de SECOES_MANUAL existe no HTML', () => {
    const faltando = Object.keys(SECOES_MANUAL).filter((id) => !ids.includes(id));
    expect(faltando).toEqual([]);
  });

  it('todo id "tela-..." ou "guia-..." do HTML está em SECOES_MANUAL', () => {
    const fora = idsDeSecao.filter((id) => !(id in SECOES_MANUAL));
    expect(fora).toEqual([]);
  });

  it('nenhum id se repete', () => {
    const repetidos = ids.filter((id, i) => ids.indexOf(id) !== i);
    expect(repetidos).toEqual([]);
  });

  it('todo href="#..." aponta para um id que existe', () => {
    const links = [...html.matchAll(/href="#([^"]+)"/g)].map((m) => m[1]);
    const quebrados = links.filter((id) => !ids.includes(id));
    expect(quebrados).toEqual([]);
    expect(links.length).toBeGreaterThan(80);
  });

  it('a história e o Sumário têm os ids fixos da §5.5', () => {
    const esperados = [
      'sumario', 'antes-apresentacao', 'antes-organizacao', 'antes-personagens', 'antes-como-usar', 'checklist-final',
      'cap-01', 'cap-15', 'cap-23', 'cap-15-2', 'cap-04-1', 'cap-23-4', 'comp-a', 'comp-b', 'comp-c', 'comp-d', 'comp-a-1', 'comp-d-3',
    ];
    expect(esperados.filter((id) => !ids.includes(id))).toEqual([]);
    for (let n = 1; n <= 23; n++) expect(ids).toContain(`cap-${String(n).padStart(2, '0')}`);
  });

  it('o Guia tem 9 grupos e cada tela traz os blocos do molde (§5.3)', () => {
    expect(Object.keys(SECOES_MANUAL).filter((id) => id.startsWith('guia-'))).toHaveLength(9);
    for (const id of Object.keys(SECOES_MANUAL).filter((i) => i.startsWith('tela-'))) {
      const secao = html.slice(html.indexOf(`<section class="tela" id="${id}">`), html.indexOf('</section>', html.indexOf(`id="${id}"`)));
      expect(secao, id).toContain('Para que serve');
      expect(secao, id).toContain('Exemplo prático');
      if (!id.includes('-cadastro') && !/aplicar-modelo|link-cliente|equipe-apoio|editor/.test(id)) {
        expect(secao, `${id}: Onde e Quem vê`).toMatch(/<p class="onde">/);
      }
    }
  });

  it('o manual continua sem script, sem evento em elemento e sem nenhum recurso externo, nem fontes (critério 10, card #120)', () => {
    expect(html).not.toMatch(/<script/i);
    expect(html).not.toMatch(/\son[a-z]+\s*=/i);
    const externos = [...html.matchAll(/(?:src|href)="(https?:\/\/[^"]+)"/g)].map((m) => m[1]);
    expect(externos).toEqual([]);
    expect(html).not.toMatch(/url\(\s*['"]?https?:/i);
    const fontes = [...html.matchAll(/url\((fontes\/[^)]+)\)/g)].map((m) => m[1]);
    expect(fontes.length).toBe(3);
    expect(fontes.filter((a) => !existe('public/manual/' + a))).toEqual([]);
  });

  it('todo print dos capítulos usa loading="lazy", tem texto alternativo e aponta para um arquivo que existe', () => {
    const imgs = [...html.matchAll(/<img\b[^>]*>/g)].map((m) => m[0]).filter((t) => t.includes('shots/'));
    expect(imgs.length).toBeGreaterThan(40);
    expect(imgs.filter((t) => !t.includes('loading="lazy"'))).toEqual([]);
    expect(imgs.filter((t) => !/\salt="[^"]+"/.test(t))).toEqual([]);
    const arquivos = imgs.map((t) => /src="(shots\/[^"]+)"/.exec(t)![1]);
    const faltando = arquivos.filter((a) => !existe('public/manual/' + a));
    expect(faltando).toEqual([]);
  });

  it('só há e-mail de domínio .test, mais o suporte da Aralu; nada do CPF antigo', () => {
    const emails = [...html.matchAll(/[A-Za-z0-9._-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+/g)].map((m) => m[0].replace(/\.$/, ''));
    const fora = emails.filter((e) => !e.endsWith('.test') && e !== 'suporte@aralu.com.br');
    expect(fora).toEqual([]);
    expect(html).not.toContain('contato@aralu.com.br');
    expect(html).not.toContain('529.982.247-25');
    expect(html).not.toContain('Honorários');
  });
});
