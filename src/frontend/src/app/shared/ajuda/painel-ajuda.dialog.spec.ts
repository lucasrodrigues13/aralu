import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { MAT_DIALOG_DEFAULT_OPTIONS, MatDialog } from '@angular/material/dialog';
import { appConfig } from '../../app.config';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BotaoAjuda } from './botao-ajuda';
import { AjudaService } from './painel-ajuda.dialog';
import type { SecaoManual } from './secoes-manual';

@Component({ template: '' })
class Vazio {}

function botao(secao: SecaoManual, origem: 'tela' | 'modal' = 'tela'): ComponentFixture<BotaoAjuda> {
  TestBed.configureTestingModule({ providers: [provideRouter([{ path: 'ajuda/:grupo/:tela', component: Vazio }])] });
  const fixture = TestBed.createComponent(BotaoAjuda);
  fixture.componentRef.setInput('secao', secao);
  fixture.componentRef.setInput('origem', origem);
  fixture.detectChanges();
  return fixture;
}

const painel = () => document.querySelector<HTMLElement>('.painel-ajuda');
const quadro = () => painel()!.querySelector('iframe')!;
const titulo = () => painel()!.querySelector('h2')!.textContent;
const botoesDoRodape = () => Array.from(painel()!.querySelectorAll('mat-dialog-actions a, mat-dialog-actions button')).map((e) => e.textContent?.trim());

/** O jsdom não dispara o `load` do iframe sozinho: o teste o dispara, como o navegador faz depois de carregar o manual. */
function carregar(fixture: ComponentFixture<unknown>): void {
  quadro().dispatchEvent(new Event('load'));
  fixture.detectChanges();
}

describe('app-botao-ajuda e modal de ajuda (SPEC-081)', () => {
  afterEach(() => {
    TestBed.inject(MatDialog).closeAll();
    TestBed.resetTestingModule();
  });

  it('o (?) usa o mesmo texto no rótulo e no tooltip: "Ajuda desta tela" na tela e "Ajuda" no modal (ajuste A2)', () => {
    const naTela = (botao('tela-eventos').nativeElement as HTMLElement).querySelector('button')!;
    expect(naTela.getAttribute('aria-label')).toBe('Ajuda desta tela');
    expect(naTela.querySelector('mat-icon')?.getAttribute('data-icone')).toContain('help');
    TestBed.resetTestingModule();

    const noModal = (botao('tela-eventos', 'modal').nativeElement as HTMLElement).querySelector('button')!;
    expect(noModal.getAttribute('aria-label')).toBe('Ajuda');
  });

  it('clicar abre o modal com o título da seção e o iframe fixo do manual, sem script e sem navegar', () => {
    const fixture = botao('tela-eventos');
    (fixture.nativeElement as HTMLElement).querySelector('button')!.click();
    fixture.detectChanges();

    expect(painel()).toBeTruthy();
    expect(titulo()).toContain('Eventos');
    expect(quadro().getAttribute('src')).toBe('/manual/index.html');
    expect(quadro().getAttribute('title')).toBe('Manual de uso da Aralu');
    expect(quadro().getAttribute('sandbox')).toBe('allow-same-origin');
    expect(painel()!.textContent).toContain('Carregando');
  });

  it('depois do load aplica o hash da seção e some o "Carregando"', () => {
    const fixture = botao('tela-evento-cadastro');
    (fixture.nativeElement as HTMLElement).querySelector('button')!.click();
    fixture.detectChanges();
    carregar(fixture);

    expect(quadro().contentWindow!.location.hash).toBe('#tela-evento-cadastro');
    expect(painel()!.textContent).not.toContain('Carregando');
  });

  it('o rodapé da tela tem Abrir em nova aba (com hash, noopener), Ver no Manual de uso e Fechar', () => {
    const fixture = botao('tela-eventos');
    (fixture.nativeElement as HTMLElement).querySelector('button')!.click();
    fixture.detectChanges();

    const nova = painel()!.querySelector<HTMLAnchorElement>('mat-dialog-actions a')!;
    expect(nova.getAttribute('href')).toBe('/manual/index.html#tela-eventos');
    expect(nova.getAttribute('target')).toBe('_blank');
    expect(nova.getAttribute('rel')).toBe('noopener noreferrer');
    expect(botoesDoRodape().join('|')).toContain('Ver no Manual de uso');
    expect(botoesDoRodape().join('|')).toContain('Fechar');
  });

  it('com origem "modal" não mostra "Ver no Manual de uso" (não fecha o modal por navegação)', () => {
    const fixture = botao('tela-evento-cadastro', 'modal');
    (fixture.nativeElement as HTMLElement).querySelector('button')!.click();
    fixture.detectChanges();

    expect(botoesDoRodape().join('|')).not.toContain('Ver no Manual de uso');
    expect(botoesDoRodape().join('|')).toContain('Fechar');
  });

  it('"Ver no Manual de uso" fecha o modal e vai para a página da tela no manual (/ajuda/<área>/<tela>)', async () => {
    const fixture = botao('tela-eventos');
    (fixture.nativeElement as HTMLElement).querySelector('button')!.click();
    fixture.detectChanges();

    const ver = Array.from(painel()!.querySelectorAll<HTMLButtonElement>('mat-dialog-actions button')).find((b) => b.textContent?.includes('Ver no Manual'))!;
    ver.click();
    await fixture.whenStable();

    expect(TestBed.inject(Router).url).toBe('/ajuda/guia-gestao-eventos/tela-eventos');
    await vi.waitFor(() => expect(painel()).toBeNull());
  });

  it('(?) de novo com o modal aberto não abre um segundo: leva o aberto para a seção nova', () => {
    const fixture = botao('tela-eventos');
    (fixture.nativeElement as HTMLElement).querySelector('button')!.click();
    fixture.detectChanges();
    carregar(fixture);

    TestBed.inject(AjudaService).abrir('tela-agenda', 'modal');
    fixture.detectChanges();

    expect(document.querySelectorAll('.painel-ajuda').length).toBe(1);
    expect(titulo()).toContain('Minha Agenda');
    expect(quadro().contentWindow!.location.hash).toBe('#tela-agenda');
    expect(botoesDoRodape().join('|')).not.toContain('Ver no Manual de uso');
  });

  it('Fechar fecha o modal', async () => {
    const fixture = botao('tela-eventos');
    (fixture.nativeElement as HTMLElement).querySelector('button')!.click();
    fixture.detectChanges();

    const fechar = Array.from(painel()!.querySelectorAll<HTMLButtonElement>('mat-dialog-actions button')).find((b) => b.textContent?.includes('Fechar'))!;
    fechar.click();
    await vi.waitFor(() => expect(painel()).toBeNull());
  });

  it('Esc dentro do manual (foco no iframe) fecha o modal; outra tecla não (card #118)', async () => {
    const fixture = botao('tela-eventos');
    (fixture.nativeElement as HTMLElement).querySelector('button')!.click();
    fixture.detectChanges();
    carregar(fixture);

    const documento = quadro().contentDocument!;
    documento.dispatchEvent(new KeyboardEvent('keydown', { key: 'a', bubbles: true }));
    fixture.detectChanges();
    expect(painel()).toBeTruthy();

    documento.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await vi.waitFor(() => expect(painel()).toBeNull());
  });

  it('com os padrões de modal do app, o modal tem role="dialog" e devolve o foco ao fechar (card #119)', () => {
    const padrao = appConfig.providers.find(
      (item): item is { provide: unknown; useValue: Record<string, unknown> } => (item as { provide?: unknown }).provide === MAT_DIALOG_DEFAULT_OPTIONS,
    )!;
    expect(padrao.useValue['role']).toBe('dialog');
    expect(padrao.useValue['restoreFocus']).toBe(true);
    expect(padrao.useValue['closeOnNavigation']).toBe(false);
    expect(padrao.useValue['panelClass']).toBe('aralu-dialog');

    TestBed.configureTestingModule({ providers: [provideRouter([{ path: 'ajuda', component: Vazio }]), padrao] });
    const fixture = TestBed.createComponent(BotaoAjuda);
    fixture.componentRef.setInput('secao', 'tela-eventos');
    fixture.detectChanges();
    (fixture.nativeElement as HTMLElement).querySelector('button')!.click();
    fixture.detectChanges();

    expect(document.querySelector('mat-dialog-container')!.getAttribute('role')).toBe('dialog');
  });
});
