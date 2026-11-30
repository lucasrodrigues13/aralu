import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { API_BASE_URL } from '../../core/api-base-url';
import { ConviteAssistentePage } from './convite-assistente.page';

const VERIFICAR = 'http://api.teste/api/v1/conta/aceitar-convite/verificar';
const ACEITAR = 'http://api.teste/api/v1/conta/aceitar-convite';

const texto = (el: HTMLElement) => (el.textContent ?? '').replace(/\s+/g, ' ');

describe('ConviteAssistentePage (SPEC-076)', () => {
  function montar(consulta: Record<string, string>) {
    TestBed.configureTestingModule({
      imports: [ConviteAssistentePage],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        provideNoopAnimations(),
        { provide: API_BASE_URL, useValue: 'http://api.teste' },
        { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap(consulta) } } },
      ],
    });
    const fixture = TestBed.createComponent(ConviteAssistentePage);
    fixture.detectChanges();
    return { fixture, http: TestBed.inject(HttpTestingController), raiz: fixture.nativeElement as HTMLElement };
  }

  function digitar(raiz: HTMLElement, senha: string): void {
    const campos = raiz.querySelectorAll('input[type="password"]');
    (campos[0] as HTMLInputElement).value = senha;
    campos[0].dispatchEvent(new Event('input'));
    (campos[1] as HTMLInputElement).value = senha;
    campos[1].dispatchEvent(new Event('input'));
  }

  it('ao abrir confere o convite só com usuarioId e token e mostra o e-mail na legenda', () => {
    const { fixture, http, raiz } = montar({ usuarioId: 'u1', token: 't1' });

    const pedido = http.expectOne(VERIFICAR);
    expect(pedido.request.body).toEqual({ usuarioId: 'u1', token: 't1' });
    pedido.flush({ email: 'ana@exemplo.com' });
    fixture.detectChanges();

    expect(texto(raiz)).toContain('Crie sua senha para entrar com ana@exemplo.com.');
    digitar(raiz, 'ana');
    fixture.detectChanges();
    expect(texto(raiz)).toContain('Falta: Diferente do seu e-mail');
    http.verify();
  });

  it('convite inválido, vencido ou já aceito: avisa antes de digitar, sem formulário', () => {
    const { fixture, http, raiz } = montar({ usuarioId: 'u1', token: 'ruim' });
    http.expectOne(VERIFICAR).flush(
      { code: 'token', message: 'Este convite expirou. Peça um novo ao responsável pela conta.' },
      { status: 400, statusText: 'Bad Request' },
    );
    fixture.detectChanges();

    expect(texto(raiz)).toContain('Este convite não vale mais');
    expect(texto(raiz)).toContain('Este convite expirou. Peça um novo ao responsável pela conta.');
    expect(raiz.querySelector('form')).toBeNull();
    http.verify();
  });

  it('senha fraca não chama a API de aceitar', () => {
    const { fixture, http, raiz } = montar({ usuarioId: 'u1', token: 't1' });
    http.expectOne(VERIFICAR).flush({ email: 'ana@exemplo.com' });
    fixture.detectChanges();

    digitar(raiz, '12345678ab');
    fixture.detectChanges();
    raiz.querySelector('form')!.dispatchEvent(new Event('submit'));
    fixture.detectChanges();

    http.expectNone(ACEITAR);
    expect(texto(raiz)).toContain('A senha ainda é fraca. Veja o que falta abaixo.');
    http.verify();
  });

  it('senha boa cria a senha; a mensagem do servidor, se recusar, aparece no campo', () => {
    const { fixture, http, raiz } = montar({ usuarioId: 'u1', token: 't1' });
    http.expectOne(VERIFICAR).flush({ email: 'ana@exemplo.com' });
    fixture.detectChanges();

    digitar(raiz, 'ceu-de-junho-42');
    fixture.detectChanges();
    raiz.querySelector('form')!.dispatchEvent(new Event('submit'));
    http.expectOne(ACEITAR).flush(
      { code: 'validacao', message: 'Use letras, não só números e símbolos.', motivo: 'comum' },
      { status: 400, statusText: 'Bad Request' },
    );
    fixture.detectChanges();

    expect(raiz.querySelector('mat-error')?.textContent).toContain('Use letras, não só números e símbolos.');
    http.verify();
  });
});
