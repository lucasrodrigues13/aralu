import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { ICONES_PHOSPHOR, MatIconModule } from './icones';

@Component({
  imports: [MatIconModule],
  template: `<mat-icon>{{ nome() }}</mat-icon>`,
})
class Exemplo {
  readonly nome = signal('delete');
}

// O projeto não tem os tipos do Node: o fs e o path vêm por import dinâmico, como em secoes-manual.spec.ts.
let arquivos: { caminho: string; texto: string }[] = [];
let css = '';

beforeAll(async () => {
  const fs = await import(/* @vite-ignore */ 'node:' + 'fs');
  const path = await import(/* @vite-ignore */ 'node:' + 'path');
  const raiz = (globalThis as unknown as { process: { cwd(): string } }).process.cwd();
  css = fs.readFileSync(path.resolve(raiz, 'src/styles/phosphor-usados.css'), 'utf8');
  const percorrer = (pasta: string): void => {
    for (const item of fs.readdirSync(pasta, { withFileTypes: true })) {
      const caminho = path.join(pasta, item.name);
      if (item.isDirectory()) {
        percorrer(caminho);
      } else if (caminho.endsWith('.ts') && !caminho.endsWith('.spec.ts')) {
        arquivos.push({ caminho, texto: fs.readFileSync(caminho, 'utf8') });
      }
    }
  };
  arquivos = [];
  percorrer(path.resolve(raiz, 'src/app'));
});

describe('ícones Phosphor no <mat-icon>', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('troca o nome do Material pelo ícone do Phosphor e acompanha a mudança do nome', () => {
    const fixture = TestBed.createComponent(Exemplo);
    fixture.detectChanges();
    const icone = (fixture.nativeElement as HTMLElement).querySelector('mat-icon')!;
    expect(icone.classList.contains('ph')).toBe(true);
    expect(icone.classList.contains('ph-trash')).toBe(true);
    expect(icone.textContent).toBe('');
    expect(icone.getAttribute('data-icone')).toBe('delete');

    fixture.componentInstance.nome.set('edit');
    fixture.detectChanges();
    expect(icone.classList.contains('ph-pencil-simple')).toBe(true);
    expect(icone.classList.contains('ph-trash')).toBe(false);
    expect(icone.textContent).toBe('');
  });

  it('todo ícone do mapa está na folha gerada (tools/gerar-icones.cjs)', () => {
    const semGlifo = Object.entries(ICONES_PHOSPHOR).filter(([, phosphor]) => !css.includes(`.ph-${phosphor}:before`));
    expect(semGlifo).toEqual([]);
  });

  it('todo nome de ícone escrito nas telas está no mapa', () => {
    const usados = new Map<string, string>();
    const anotar = (nome: string, caminho: string) => {
      if (!usados.has(nome)) usados.set(nome, caminho);
    };
    for (const { caminho, texto } of arquivos) {
      // <mat-icon>nome</mat-icon> e <mat-icon>{{ a ? 'x' : 'y' }}</mat-icon>
      for (const achado of texto.matchAll(/<mat-icon[^>]*>([^<]*)<\/mat-icon>/g)) {
        const dentro = achado[1].trim();
        if (/^[a-z_0-9]+$/.test(dentro)) {
          anotar(dentro, caminho);
        } else {
          for (const literal of dentro.matchAll(/'([a-z_0-9]+)'/g)) anotar(literal[1], caminho);
        }
      }
      // icone: 'nome' em dados, icone="nome" e [icone]="... 'nome' ..." no app-estado
      for (const achado of texto.matchAll(/\bicone\w*\??: '([a-z_0-9]+)'/g)) anotar(achado[1], caminho);
      for (const achado of texto.matchAll(/\bicone="([a-z_0-9]+)"/g)) anotar(achado[1], caminho);
      for (const achado of texto.matchAll(/\[icone\]="([^"]+)"/g)) {
        for (const literal of achado[1].matchAll(/'([a-z_0-9]+)'/g)) anotar(literal[1], caminho);
      }
    }
    // Palavras que a busca pega e não são ícones: variável de template (let-icone="icone") e o tipo 'logo' da página de aceite.
    const naoSaoIcones = new Set(['icone', 'logo', 'nome']);
    const fora = [...usados].filter(([nome]) => !(nome in ICONES_PHOSPHOR) && !naoSaoIcones.has(nome)).map(([nome, caminho]) => `${nome} (${caminho})`);
    expect(fora).toEqual([]);
  });
});
