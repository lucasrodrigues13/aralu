import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { PoliticaDePrivacidadePage } from './politica-de-privacidade.page';
import { TermosDeUsoPage } from './termos-de-uso.page';
import { empresa } from './legal.dados';

/** Card #98: todo contato dos textos legais passa a suporte@aralu.com.br, sem mudar a cláusula. */
describe('textos legais: contato só por suporte@aralu.com.br', () => {
  const texto = (raiz: HTMLElement) => (raiz.textContent ?? '').replace(/\s+/g, ' ');

  function montar<T>(pagina: new () => T) {
    TestBed.configureTestingModule({ imports: [pagina as never], providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(pagina);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('os dados da empresa têm só o e-mail de suporte', () => {
    expect(empresa.suporte).toBe('suporte@aralu.com.br');
    expect(Object.keys(empresa)).not.toContain('contato');
  });

  it('termos §9 e §14: o suporte é por e-mail, com link mailto', () => {
    const raiz = montar(TermosDeUsoPage);

    expect(texto(raiz)).toContain('O suporte é feito por e-mail, em suporte@aralu.com.br.');
    expect(texto(raiz)).toContain('Dúvidas sobre estes termos: suporte@aralu.com.br.');
    const links = Array.from(raiz.querySelectorAll('a[href^="mailto:"]')).map((a) => a.getAttribute('href'));
    expect(links).toEqual(['mailto:suporte@aralu.com.br', 'mailto:suporte@aralu.com.br']);
  });

  it('política: direitos do titular e encarregado usam o e-mail de suporte, com a cláusula de sempre', () => {
    const raiz = montar(PoliticaDePrivacidadePage);

    expect(texto(raiz)).toContain('Para exercer esses direitos, escreva para suporte@aralu.com.br. A resposta chega em até 15 dias.');
    expect(texto(raiz)).toContain('O contato do encarregado pelo tratamento de dados pessoais é suporte@aralu.com.br.');
    expect(raiz.querySelectorAll('a[href="mailto:suporte@aralu.com.br"]').length).toBe(2);
  });

  it('nenhum dos dois textos cita o endereço antigo', () => {
    const antigo = new RegExp(['contato', 'aralu'].join('@'), 'i');
    expect(texto(montar(TermosDeUsoPage))).not.toMatch(antigo);
    TestBed.resetTestingModule();
    expect(texto(montar(PoliticaDePrivacidadePage))).not.toMatch(antigo);
  });
});
