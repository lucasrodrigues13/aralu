import { TestBed } from '@angular/core/testing';
import { provideNativeDateAdapter } from '@angular/material/core';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { afterEach, describe, expect, it } from 'vitest';
import { CatalogoRelatoriosFunil, NegocioClient } from '../../core/negocio.client';
import { RelatoriosFunilPage } from './relatorios-funil.page';

const catalogo: CatalogoRelatoriosFunil = {
  fechadosPerdidos: [{ chave: 'Fechados', quantidade: 2, valor: 5000 }],
  porFonte: [{ chave: 'Instagram', quantidade: 3, valor: 9000 }],
  porServicoProduto: [],
  porEstagio: [],
  porRegiao: [],
  porResponsavel: [],
  porDataPrevista: [],
  porMotivosDescarte: [],
  oportunidadesRsvp: { visualizacoes: 10, cliquesBotao: 4, contatados: 2, descartados: 1, geradas: 1, conversao: 10, conversoesAnteriores: 0 },
};

describe('RelatoriosFunilPage: abas no padrão das seções do evento', () => {
  function montar(relatorio: string | null): HTMLElement {
    const params = convertToParamMap(relatorio ? { relatorio } : {});
    TestBed.configureTestingModule({
      imports: [RelatoriosFunilPage],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        provideNativeDateAdapter(),
        { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: params }, queryParamMap: of(params) } },
        { provide: NegocioClient, useValue: { relatoriosFunil: () => of(catalogo) } },
      ],
    });
    const fixture = TestBed.createComponent(RelatoriosFunilPage);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }
  const abas = (raiz: HTMLElement) => Array.from(raiz.querySelectorAll('nav [role="tab"]'));
  const titulo = (raiz: HTMLElement) => raiz.querySelector('mat-card-title')?.textContent?.trim();

  afterEach(() => TestBed.resetTestingModule());

  it('barra de abas de navegação, sem numeração, com o primeiro relatório escolhido por padrão', () => {
    const raiz = montar(null);

    const rotulos = abas(raiz).map((aba) => aba.textContent?.trim());
    expect(rotulos[0]).toBe('Negócios fechados x perdidos');
    expect(rotulos).toHaveLength(9);
    expect(rotulos.some((r) => /^\d+\./.test(r ?? ''))).toBe(false);
    expect(raiz.querySelector('mat-tab-group')).toBeNull();
    expect(titulo(raiz)).toBe('Negócios fechados x perdidos');
    expect(abas(raiz)[0].getAttribute('aria-selected')).toBe('true');
  });

  it('abre o relatório do ?relatorio= da URL', () => {
    const raiz = montar('fonte');

    expect(titulo(raiz)).toBe('Por fonte');
    expect(raiz.querySelector('tbody')?.textContent).toContain('Instagram');
    expect(abas(raiz)[1].getAttribute('aria-selected')).toBe('true');
    expect(abas(raiz)[1].getAttribute('href')).toBe('/?relatorio=fonte');
  });

  it('Oportunidades de RSVP mostra os indicadores em cartões', () => {
    const raiz = montar('rsvp');

    expect(titulo(raiz)).toBe('Oportunidades de RSVP');
    expect(raiz.querySelector('table')).toBeNull();
    expect(raiz.textContent).toContain('Visualizações');
    expect(raiz.textContent).toContain('Conversões anteriores');
  });

  it('chave desconhecida na URL cai no primeiro relatório', () => {
    expect(titulo(montar('nao-existe'))).toBe('Negócios fechados x perdidos');
  });
});
