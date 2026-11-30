import { BreakpointObserver } from '@angular/cdk/layout';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { AssistentesClient } from '../core/assistentes.client';
import { AuthService } from '../core/auth.service';
import { ContaClient } from '../core/conta.client';
import { NegocioClient } from '../core/negocio.client';
import { CascaComponent } from './casca.component';
import { CHAVE_MENU_RECOLHIDO, gravarPreferenciaMenu, lerPreferenciaMenu, menuRecolhido } from './menu-recolhido';

const texto = (el: Element) => (el.textContent ?? '').replace(/\s+/g, ' ').trim();

describe('menuRecolhido: a tabela da SPEC-077 §5.3', () => {
  it.each([
    // [estreito, abaixoDe1280, preferencia, recolhido]
    [false, false, null, false], // 1280 px ou mais, sem preferência: expandido
    [false, true, null, true], // 960 a 1279 px, sem preferência: recolhido
    [false, false, 'sim', true], // preferência vence em 1440 px
    [false, true, 'nao', false], // preferência vence em 1100 px
    [true, true, null, false], // até 959 px: sobreposto, nunca recolhido
    [true, true, 'sim', false], // até 959 px a preferência é ignorada
  ] as const)('estreito=%s, abaixo de 1280=%s, preferência=%s → recolhido=%s', (estreito, abaixoDe1280, preferencia, esperado) => {
    expect(menuRecolhido({ estreito, abaixoDe1280, preferencia })).toBe(esperado);
  });
});

describe('preferência do menu no navegador (critério 6)', () => {
  afterEach(() => localStorage.removeItem(CHAVE_MENU_RECOLHIDO));

  it('guarda só "sim" ou "nao", na chave aralu.menu.recolhido', () => {
    gravarPreferenciaMenu(true);
    expect(localStorage.getItem('aralu.menu.recolhido')).toBe('sim');
    gravarPreferenciaMenu(false);
    expect(localStorage.getItem('aralu.menu.recolhido')).toBe('nao');
    expect(lerPreferenciaMenu()).toBe('nao');
  });

  it('valor estranho ou ausente conta como sem preferência', () => {
    expect(lerPreferenciaMenu()).toBeNull();
    localStorage.setItem(CHAVE_MENU_RECOLHIDO, 'talvez');
    expect(lerPreferenciaMenu()).toBeNull();
    localStorage.setItem(CHAVE_MENU_RECOLHIDO, JSON.stringify({ nome: 'x' }));
    expect(lerPreferenciaMenu()).toBeNull();
  });

  it('sem armazenamento: lê como sem preferência e grava devolvendo false, sem erro', () => {
    const original = Storage.prototype.getItem;
    const gravar = Storage.prototype.setItem;
    Storage.prototype.getItem = () => { throw new Error('indisponível'); };
    Storage.prototype.setItem = () => { throw new Error('indisponível'); };
    try {
      expect(lerPreferenciaMenu()).toBeNull();
      expect(gravarPreferenciaMenu(true)).toBe(false);
    } finally {
      Storage.prototype.getItem = original;
      Storage.prototype.setItem = gravar;
    }
  });
});

describe('CascaComponent: menu recolhível (SPEC-077)', () => {
  /** `largura`: o que cada consulta de largura responde; o resto do mock é o da casca. */
  function montar(largura: { estreito: boolean; abaixoDe1280: boolean }): ComponentFixture<CascaComponent> {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        {
          provide: AuthService,
          useValue: {
            email: () => 'pessoa.com.um.email.bem.longo@assessoria-de-casamentos-e-eventos.com.br',
            ehAdmin: () => false,
            ehAssistente: () => false,
            podeVerFinanceiro: () => true,
            pode: () => true,
            permissoes: signal(null),
            sair: () => undefined,
          },
        },
        { provide: ContaClient, useValue: { sair: () => of(undefined), areaUsuario: () => of({ email: 'x', papeis: [] }) } },
        { provide: AssistentesClient, useValue: { minhaConta: () => of({ empresa: 'Aralu Eventos', nome: 'Ana' }) } },
        { provide: NegocioClient, useValue: { perfil: () => of({ responsavel: 'Marina Souza', nomeEmpresa: 'Casa Norte', fotoId: null }) } },
        {
          provide: BreakpointObserver,
          useValue: {
            observe: (consulta: string) => of({ matches: consulta.includes('959') ? largura.estreito : largura.abaixoDe1280, breakpoints: {} }),
          },
        },
      ],
    });
    const fixture = TestBed.createComponent(CascaComponent);
    fixture.detectChanges();
    return fixture;
  }

  const raizDe = (fixture: ComponentFixture<CascaComponent>) => fixture.nativeElement as HTMLElement;
  const botaoRecolher = (raiz: HTMLElement) => raiz.querySelector('button.botao-recolher') as HTMLButtonElement | null;
  const itens = (raiz: HTMLElement) => Array.from(raiz.querySelectorAll('.sidebar-list .menu-list-item'));

  beforeEach(() => {
    localStorage.removeItem(CHAVE_MENU_RECOLHIDO);
    localStorage.removeItem('aralu.menu.gruposFechados');
  });
  afterEach(() => {
    TestBed.resetTestingModule();
    localStorage.removeItem(CHAVE_MENU_RECOLHIDO);
    localStorage.removeItem('aralu.menu.gruposFechados');
  });

  it('a partir de 1280 px, sem preferência, abre expandido, com o botão "Recolher menu" (critério 1)', () => {
    const raiz = raizDe(montar({ estreito: false, abaixoDe1280: false }));

    expect(raiz.querySelector('mat-sidenav')?.classList.contains('recolhido')).toBe(false);
    const botao = botaoRecolher(raiz)!;
    expect(botao.getAttribute('aria-label')).toBe('Recolher menu');
    expect(botao.getAttribute('aria-expanded')).toBe('true');
    expect(botao.getAttribute('aria-controls')).toBe('menu-principal');
    expect(raiz.querySelector('#menu-principal')).not.toBeNull();
    expect(raiz.querySelectorAll('.nav-caption').length).toBeGreaterThan(0);
  });

  it('o rodapé expandido corta o e-mail com reticências e põe o texto inteiro no title (critério 1)', () => {
    const raiz = raizDe(montar({ estreito: false, abaixoDe1280: false }));
    const nome = raiz.querySelector('.sidebarNav .truncate[title]') as HTMLElement;

    expect(nome).not.toBeNull();
    expect(nome.getAttribute('title')).toBeTruthy();
  });

  it('o rótulo do item expandido vai inteiro no title, para o caso de ser cortado (critério 2)', () => {
    const raiz = raizDe(montar({ estreito: false, abaixoDe1280: false }));
    const item = itens(raiz).find((i) => texto(i).includes('Serviços e Fornecedores'))!;

    expect(item.getAttribute('title')).toBe('Serviços e Fornecedores');
    expect(item.querySelector('.hide-menu')?.textContent?.trim()).toBe('Serviços e Fornecedores');
  });

  it('de 960 a 1279 px, sem preferência, abre recolhido: só ícones, divisores no lugar dos grupos (critério 3)', () => {
    const raiz = raizDe(montar({ estreito: false, abaixoDe1280: true }));

    expect(raiz.querySelector('mat-sidenav')?.classList.contains('recolhido')).toBe(true);
    expect(botaoRecolher(raiz)!.getAttribute('aria-label')).toBe('Expandir menu');
    expect(botaoRecolher(raiz)!.getAttribute('aria-expanded')).toBe('false');
    expect(raiz.querySelectorAll('.nav-caption')).toHaveLength(0);
    const separadores = raiz.querySelectorAll('.sidebar-list [role="separator"]');
    expect(separadores.length).toBeGreaterThan(0);
    for (const separador of Array.from(separadores)) expect(separador.textContent?.trim()).toBe('');
  });

  it('no trilho cada item mantém o rótulo como nome acessível (sr-only) e nenhum item some (critério 4)', () => {
    const expandido = raizDe(montar({ estreito: false, abaixoDe1280: false }));
    const rotulosExpandido = itens(expandido).map((i) => i.querySelector('.hide-menu')?.textContent?.trim());
    TestBed.resetTestingModule();

    const trilho = raizDe(montar({ estreito: false, abaixoDe1280: true }));
    const rotulosTrilho = itens(trilho).map((i) => i.querySelector('.hide-menu')?.textContent?.trim());

    expect(rotulosTrilho).toEqual(rotulosExpandido);
    expect(rotulosTrilho.length).toBeGreaterThan(10);
    for (const item of itens(trilho)) {
      expect(item.querySelector('.hide-menu')?.classList.contains('sr-only')).toBe(true);
      expect(item.getAttribute('title')).toBeNull();
    }
  });

  it('no trilho aparecem todos os itens, mesmo de grupo fechado, e o estado dos grupos volta ao expandir (critério 7)', () => {
    localStorage.setItem('aralu.menu.gruposFechados', JSON.stringify(['Agenda']));
    const fixture = montar({ estreito: false, abaixoDe1280: true });
    const raiz = raizDe(fixture);

    expect(itens(raiz).some((i) => texto(i).includes('Minha Agenda'))).toBe(true);

    botaoRecolher(raiz)!.click();
    fixture.detectChanges();

    expect(raiz.querySelector('mat-sidenav')?.classList.contains('recolhido')).toBe(false);
    expect(itens(raiz).some((i) => texto(i).includes('Minha Agenda'))).toBe(false);
    const agenda = Array.from(raiz.querySelectorAll('button.nav-caption')).find((b) => texto(b).includes('Agenda')) as HTMLElement;
    expect(agenda.getAttribute('aria-expanded')).toBe('false');
    expect(JSON.parse(localStorage.getItem('aralu.menu.gruposFechados') ?? '[]')).toEqual(['Agenda']);
  });

  it('Recolher e Expandir gravam a escolha, e ela vence a largura da janela depois de recarregar (critério 5)', () => {
    const fixture = montar({ estreito: false, abaixoDe1280: false });
    const raiz = raizDe(fixture);

    botaoRecolher(raiz)!.click();
    fixture.detectChanges();
    expect(raiz.querySelector('mat-sidenav')?.classList.contains('recolhido')).toBe(true);
    expect(localStorage.getItem('aralu.menu.recolhido')).toBe('sim');

    TestBed.resetTestingModule();
    const recarregada = raizDe(montar({ estreito: false, abaixoDe1280: false }));
    expect(recarregada.querySelector('mat-sidenav')?.classList.contains('recolhido')).toBe(true);

    TestBed.resetTestingModule();
    const emJanelaPequena = montar({ estreito: false, abaixoDe1280: true });
    const raizPequena = raizDe(emJanelaPequena);
    expect(raizPequena.querySelector('mat-sidenav')?.classList.contains('recolhido')).toBe(true);
    botaoRecolher(raizPequena)!.click();
    emJanelaPequena.detectChanges();
    expect(localStorage.getItem('aralu.menu.recolhido')).toBe('nao');

    TestBed.resetTestingModule();
    expect(raizDe(montar({ estreito: false, abaixoDe1280: true })).querySelector('mat-sidenav')?.classList.contains('recolhido')).toBe(false);
  });

  it('o botão é o mesmo nos dois modos: o foco fica nele depois do clique', () => {
    const fixture = montar({ estreito: false, abaixoDe1280: false });
    const raiz = raizDe(fixture);
    document.body.appendChild(raiz);
    const antes = botaoRecolher(raiz)!;
    antes.focus();

    antes.click();
    fixture.detectChanges();

    expect(botaoRecolher(raiz)).toBe(antes);
    expect(document.activeElement).toBe(antes);
    raiz.remove();
  });

  it('o símbolo (ícone) aparece no trilho e a assinatura, expandido', () => {
    const trilho = raizDe(montar({ estreito: false, abaixoDe1280: true }));
    expect(trilho.querySelector('.branding img[src$="aralu-icone.svg"]')).not.toBeNull();
    expect(trilho.querySelector('.branding a')?.getAttribute('aria-label')).toBe('aralu, ir para Hoje');
    TestBed.resetTestingModule();

    const expandido = raizDe(montar({ estreito: false, abaixoDe1280: false }));
    expect(expandido.querySelector('.branding img.logo-petroleo')).not.toBeNull();
    expect(expandido.querySelector('.branding img[src$="aralu-icone.svg"]')).toBeNull();
  });

  it('o rodapé recolhido mostra só as iniciais, sem o texto e sem o botão de sair', () => {
    const raiz = raizDe(montar({ estreito: false, abaixoDe1280: true }));
    const sidenav = raiz.querySelector('mat-sidenav') as HTMLElement;

    expect(texto(sidenav)).not.toContain('Conectado como');
    expect(sidenav.querySelector('[aria-label="Sair de todos os dispositivos"]')).toBeNull();
    expect(sidenav.querySelector('div[aria-hidden="true"] span.rounded-full')).not.toBeNull();
  });

  it('até 959 px o menu é sobreposto e o botão Recolher não aparece; a preferência é ignorada (critério 8)', () => {
    localStorage.setItem(CHAVE_MENU_RECOLHIDO, 'sim');
    const raiz = raizDe(montar({ estreito: true, abaixoDe1280: true }));

    expect(botaoRecolher(raiz)).toBeNull();
    expect(raiz.querySelector('[aria-label="Abrir menu"]')).toBeTruthy();
    expect(raiz.querySelector('mat-sidenav')?.classList.contains('recolhido')).toBe(false);
  });
});
