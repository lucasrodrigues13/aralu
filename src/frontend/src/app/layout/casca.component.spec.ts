import { BreakpointObserver } from '@angular/cdk/layout';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router, Routes } from '@angular/router';
import { MatDialog } from '@angular/material/dialog';
import { of } from 'rxjs';
import { Component, signal } from '@angular/core';
import { AssistentesClient } from '../core/assistentes.client';
import { AuthService } from '../core/auth.service';
import { ContaClient } from '../core/conta.client';
import { CascaComponent } from './casca.component';

@Component({ template: '' })
class Vazio {}

/** Rotas de teste com os mesmos padrões de `app.routes.ts` (a casca lê o padrão, não a URL). */
const ROTAS_DE_TESTE: Routes = [
  { path: 'eventos', component: Vazio },
  { path: 'eventos/:id/convidados', component: Vazio },
  { path: 'eventos/:id/fornecedores', component: Vazio },
  { path: 'sem-acesso', component: Vazio },
  { path: 'ajuda', component: Vazio },
  { path: 'admin/contas/:contaId', component: Vazio },
  { path: 'admin', component: Vazio },
  { path: 'admin/planos', component: Vazio },
  { path: 'admin/convites', component: Vazio },
];

function montar(estreita: boolean, assistente = false, financeiro = true): ComponentFixture<CascaComponent> {
  TestBed.configureTestingModule({
    providers: [
      provideRouter(ROTAS_DE_TESTE),
      {
        provide: AuthService,
        useValue: {
          email: () => 'pessoa@aralu.test',
          ehAdmin: () => false,
          ehAssistente: () => assistente,
          podeVerFinanceiro: () => financeiro,
          pode: (modulo: string) => (modulo === 'Financeiro' ? financeiro : true),
          permissoes: signal(null),
          sair: () => undefined,
        },
      },
      { provide: ContaClient, useValue: { sair: () => of(undefined), areaUsuario: () => of({ email: 'pessoa@aralu.test', papeis: [] }) } },
      { provide: AssistentesClient, useValue: { minhaConta: () => of({ empresa: 'Aralu Eventos' }) } },
      {
        provide: BreakpointObserver,
        useValue: { observe: () => of({ matches: estreita, breakpoints: {} }) },
      },
    ],
  });

  const fixture = TestBed.createComponent(CascaComponent);
  fixture.detectChanges();
  return fixture;
}

describe('CascaComponent', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('esconde da assistente Perfil, Contratos da conta, Grupos de acesso e o financeiro sem permissão (SPEC-032 §8)', () => {
    const texto = (montar(false, true, false).nativeElement as HTMLElement).textContent ?? '';
    expect(texto).toContain('Eventos');
    expect(texto).not.toContain('Perfil');
    expect(texto).not.toContain('Grupos de acesso');
    expect(texto).not.toContain('Gestão Financeira');
    expect(texto).toContain('Assistente de Aralu Eventos');
  });

  it('mostra Perfil, Assistentes, Grupos de acesso e Gestão Financeira para a dona, e esta no grupo Principal (SPEC-041)', () => {
    const texto = (montar(false).nativeElement as HTMLElement).textContent ?? '';
    expect(texto).toContain('Perfil');
    expect(texto).toContain('Assistentes');
    expect(texto).toContain('Grupos de acesso');
    expect(texto).toContain('Gestão Financeira');
    expect(texto).not.toContain('Pagamentos');
    expect(texto.indexOf('Principal')).toBeLessThan(texto.indexOf('Gestão Financeira'));
    expect(texto.indexOf('Gestão Financeira')).toBeLessThan(texto.indexOf('Gestão de Eventos'));
  });

  it('em tela estreita deixa o menu fechado e oferece abrir e fechar', () => {
    const fixture = montar(true);
    const raiz = fixture.nativeElement as HTMLElement;

    expect(raiz.querySelector('[aria-label="Abrir menu"]')).toBeTruthy();
    expect(raiz.querySelector('mat-sidenav')?.classList.contains('mat-drawer-opened')).toBe(false);

    (raiz.querySelector('[aria-label="Abrir menu"]') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(raiz.querySelector('[aria-label="Fechar menu"]')).toBeTruthy();
    expect(raiz.querySelector('mat-sidenav')?.classList.contains('mat-drawer-opened')).toBe(true);

    (raiz.querySelector('[aria-label="Fechar menu"]') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(raiz.querySelector('mat-sidenav')?.classList.contains('mat-drawer-opened')).toBe(false);
  });

  it('em tela larga mantém o menu aberto ao lado', () => {
    const raiz = montar(false).nativeElement as HTMLElement;

    expect(raiz.querySelector('[aria-label="Abrir menu"]')).toBeNull();
    expect(raiz.querySelector('[aria-label="Fechar menu"]')).toBeNull();
    expect(raiz.querySelector('mat-sidenav')?.classList.contains('mat-drawer-opened')).toBe(true);
  });

  it('ordena os grupos com Modelos e Configurações no fim e põe os modelos do funil em Modelos (SPEC-034)', () => {
    const raiz = montar(false).nativeElement as HTMLElement;
    const grupos = Array.from(raiz.querySelectorAll('.nav-caption .rotulo-grupo')).map((e) => e.textContent?.trim());
    expect(grupos).toEqual(['Principal', 'Gestão de Eventos', 'Agenda', 'Funil de Vendas', 'Relatórios', 'Modelos', 'Configurações', 'Manual de Uso']);

    const itensDe = (rotulo: string) => {
      const itens: string[] = [];
      let atual = Array.from(raiz.querySelectorAll('.nav-caption')).find((e) => e.querySelector('.rotulo-grupo')?.textContent?.trim() === rotulo)?.nextElementSibling;
      while (atual && !atual.classList.contains('nav-caption')) {
        itens.push(atual.textContent?.trim() ?? '');
        atual = atual.nextElementSibling;
      }
      return itens;
    };
    // Card #138: o grupo Modelos tem um item só, que abre a tela com os 9 tipos de modelo.
    expect(itensDe('Modelos')).toHaveLength(1);
    expect(itensDe('Modelos')[0]).toContain('Modelos');
    expect(itensDe('Manual de Uso')).toHaveLength(10);
    expect(itensDe('Manual de Uso')[0]).toContain('Comece por aqui');
    expect(itensDe('Funil de Vendas').some((t) => t.includes('Modelos de Serviços') || t.includes('Modelo de Orçamento'))).toBe(false);
    expect(itensDe('Funil de Vendas').some((t) => t.includes('Modelos de contrato'))).toBe(false);
    // SPEC-082 P1: Relatórios é um grupo próprio, e o relatório do funil saiu do grupo Funil de Vendas.
    expect(itensDe('Relatórios')).toEqual(['Relatório de tarefas', 'Relatório do funil']);
    expect(itensDe('Funil de Vendas').some((t) => t.includes('Relatório'))).toBe(false);
  });

  it('recolhe grupos e lembra o estado no localStorage ao montar de novo', () => {
    localStorage.removeItem('aralu.menu.gruposFechados');
    const fixture = montar(false);
    const raiz = fixture.nativeElement as HTMLElement;
    const botao = (rotulo: string) =>
      Array.from(raiz.querySelectorAll<HTMLButtonElement>('button.nav-caption')).find((b) => b.textContent?.includes(rotulo))!;

    expect(raiz.textContent).toContain('Minha Agenda');
    botao('Agenda').click();
    fixture.detectChanges();
    expect(raiz.textContent).not.toContain('Minha Agenda');
    expect(botao('Agenda').getAttribute('aria-expanded')).toBe('false');

    TestBed.resetTestingModule();
    const novo = montar(false).nativeElement as HTMLElement;
    expect(novo.textContent).not.toContain('Minha Agenda');
    expect(novo.textContent).toContain('Hoje');

    localStorage.removeItem('aralu.menu.gruposFechados');
  });

  describe('botão de ajuda (?) na topbar (SPEC-081)', () => {
    const botaoAjuda = (fixture: ComponentFixture<CascaComponent>) =>
      (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('.topbar [aria-label="Ajuda desta tela"]');
    const irPara = async (fixture: ComponentFixture<CascaComponent>, url: string) => {
      await TestBed.inject(Router).navigateByUrl(url);
      await fixture.whenStable();
      fixture.detectChanges();
    };

    afterEach(() => TestBed.inject(MatDialog).closeAll());

    it('em /eventos mostra o (?) à esquerda do botão de tema e abre a seção Eventos', async () => {
      const fixture = montar(false);
      await irPara(fixture, '/eventos');

      const ajuda = botaoAjuda(fixture)!;
      expect(ajuda).toBeTruthy();
      const topo = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('.topbar button')).map((b) => b.getAttribute('aria-label'));
      expect(topo.indexOf('Ajuda desta tela')).toBeLessThan(topo.indexOf('Usar modo escuro'));

      ajuda.click();
      fixture.detectChanges();
      expect(document.querySelector('.painel-ajuda h2')?.textContent).toContain('Eventos');
    });

    it('em /eventos/123/convidados abre tela-evento-convidados e o link não contém o id da URL', async () => {
      const fixture = montar(false);
      await irPara(fixture, '/eventos/123/convidados');

      botaoAjuda(fixture)!.click();
      fixture.detectChanges();

      const painel = document.querySelector('.painel-ajuda')!;
      expect(painel.querySelector('h2')?.textContent).toContain('Convidados do evento');
      const href = painel.querySelector('mat-dialog-actions a')!.getAttribute('href')!;
      expect(href).toBe('/manual/index.html#tela-evento-convidados');
      expect(href).not.toContain('123');
      expect(painel.querySelector('iframe')!.getAttribute('src')).not.toContain('123');
    });

    it('em /eventos/<id>/fornecedores o link não leva o id do evento (critério 10)', async () => {
      const fixture = montar(false);
      await irPara(fixture, '/eventos/9f1c2a7e-aaaa-bbbb-cccc-1234567890ab/fornecedores');

      botaoAjuda(fixture)!.click();
      fixture.detectChanges();

      const href = document.querySelector('.painel-ajuda mat-dialog-actions a')!.getAttribute('href')!;
      expect(href).toBe('/manual/index.html#tela-evento-fornecedores');
      expect(href).not.toContain('9f1c2a7e');
    });

    it.each(['/sem-acesso', '/ajuda', '/admin/contas/abc'])('em %s não mostra o (?)', async (url) => {
      const fixture = montar(false);
      await irPara(fixture, url);
      expect(botaoAjuda(fixture)).toBeNull();
    });

    it('troca ou tira o (?) ao navegar de uma tela para outra', async () => {
      const fixture = montar(false);
      await irPara(fixture, '/eventos');
      expect(botaoAjuda(fixture)).toBeTruthy();
      await irPara(fixture, '/sem-acesso');
      expect(botaoAjuda(fixture)).toBeNull();
      await irPara(fixture, '/eventos');
      expect(botaoAjuda(fixture)).toBeTruthy();
    });

    it('no celular a topbar mantém o menu, o (?), o tema e a conta', async () => {
      const fixture = montar(true);
      await irPara(fixture, '/eventos');
      const rotulos = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('.topbar button')).map((b) => b.getAttribute('aria-label'));
      expect(rotulos).toEqual(['Abrir menu', 'Busca geral (Ctrl+K)', 'Ajuda desta tela', 'Usar modo escuro', 'Menu da conta']);
    });
  });

  it('em tela larga não mostra Novo evento na barra superior', () => {
    const raiz = montar(false).nativeElement as HTMLElement;
    const topo = raiz.querySelector('.topbar');

    expect(topo?.textContent).not.toContain('Novo evento');
    expect(raiz.querySelector('.barra-inferior [aria-label="Novo evento"]')).toBeTruthy();
  });

  it('no menu do admin só o item da tela atual fica marcado; o detalhe da conta marca o Início Admin (card #125)', async () => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter(ROTAS_DE_TESTE),
        {
          provide: AuthService,
          useValue: {
            email: () => 'admin@aralu.test',
            ehAdmin: () => true,
            contaSelecionada: () => null,
            ehAssistente: () => false,
            podeVerFinanceiro: () => true,
            pode: () => true,
            permissoes: signal(null),
            sair: () => undefined,
          },
        },
        { provide: ContaClient, useValue: { sair: () => of(undefined), areaUsuario: () => of({ email: 'admin@aralu.test', papeis: [] }) } },
        { provide: AssistentesClient, useValue: { minhaConta: () => of({ empresa: 'Aralu' }) } },
        { provide: BreakpointObserver, useValue: { observe: () => of({ matches: false, breakpoints: {} }) } },
      ],
    });
    const fixture = TestBed.createComponent(CascaComponent);
    fixture.detectChanges();
    const marcados = () =>
      Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('a.menu-list-item.activeMenu .hide-menu')).map((item) => item.textContent?.trim());

    for (const [url, esperado] of [
      ['/admin', 'Início Admin'],
      ['/admin/planos', 'Planos'],
      ['/admin/convites', 'Convites'],
      ['/admin/contas/abc', 'Início Admin'],
    ]) {
      await TestBed.inject(Router).navigateByUrl(url);
      await fixture.whenStable();
      fixture.detectChanges();
      expect(marcados(), url).toEqual([esperado]);
    }
  });
});
