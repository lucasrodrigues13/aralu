import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { API_BASE_URL } from '../../core/api-base-url';
import { RedefinirSenhaPage } from './redefinir-senha.page';

const VERIFICAR = 'http://api.teste/api/v1/conta/redefinir-senha/verificar';
const REDEFINIR = 'http://api.teste/api/v1/conta/redefinir-senha';

const texto = (el: HTMLElement) => (el.textContent ?? '').replace(/\s+/g, ' ');

describe('RedefinirSenhaPage (SPEC-076)', () => {
  function montar(consulta: Record<string, string>) {
    TestBed.configureTestingModule({
      imports: [RedefinirSenhaPage],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        provideNoopAnimations(),
        { provide: API_BASE_URL, useValue: 'http://api.teste' },
        { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap(consulta) } } },
      ],
    });
    const fixture = TestBed.createComponent(RedefinirSenhaPage);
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

  it('ao abrir confere o link só com usuarioId e token, sem a senha, e mostra o e-mail (critério 8)', () => {
    const { fixture, http, raiz } = montar({ usuarioId: 'u1', token: 't1' });

    expect(texto(raiz)).toContain('Carregando…');
    const pedido = http.expectOne(VERIFICAR);
    expect(pedido.request.method).toBe('POST');
    expect(pedido.request.body).toEqual({ usuarioId: 'u1', token: 't1' });
    pedido.flush({ email: 'maria.souza@exemplo.com' });
    fixture.detectChanges();

    expect(texto(raiz)).toContain('Crie a nova senha da conta maria.souza@exemplo.com.');
    http.verify();
  });

  it('a senha igual à parte antes do @ do e-mail do link é fraca', () => {
    const { fixture, http, raiz } = montar({ usuarioId: 'u1', token: 't1' });
    http.expectOne(VERIFICAR).flush({ email: 'maria.souza@exemplo.com' });
    fixture.detectChanges();

    digitar(raiz, 'maria.souza');
    fixture.detectChanges();
    fixture.nativeElement.querySelector('form').dispatchEvent(new Event('submit'));
    fixture.detectChanges();

    expect(texto(raiz)).toContain('Falta: Diferente do seu e-mail');
    expect(texto(raiz)).toContain('Fraca: ainda não pode ser usada.');
    http.expectNone(REDEFINIR);
    http.verify();
  });

  it('link inválido ou vencido: avisa antes de digitar e oferece pedir um novo (critério 8)', () => {
    const { fixture, http, raiz } = montar({ usuarioId: 'u1', token: 'ruim' });
    http.expectOne(VERIFICAR).flush({ code: 'token', message: 'O link é inválido ou expirou.' }, { status: 400, statusText: 'Bad Request' });
    fixture.detectChanges();

    expect(texto(raiz)).toContain('Este link não vale mais');
    expect(texto(raiz)).toContain('O link é inválido ou expirou.');
    expect(raiz.querySelector('a[href="/esqueci-senha"]')?.textContent).toContain('Pedir novo link');
    expect(raiz.querySelector('form')).toBeNull();
    http.verify();
  });

  it('sem usuarioId ou token na URL: link inválido, sem chamar a API', () => {
    const { raiz, http } = montar({});

    expect(texto(raiz)).toContain('Este link não vale mais');
    http.expectNone(VERIFICAR);
    http.verify();
  });

  it('falha de rede ao verificar: o formulário abre sem o item do e-mail (o servidor confere no envio)', () => {
    const { fixture, http, raiz } = montar({ usuarioId: 'u1', token: 't1' });
    http.expectOne(VERIFICAR).error(new ProgressEvent('error'), { status: 0 });
    fixture.detectChanges();

    expect(raiz.querySelector('form')).not.toBeNull();
    expect(texto(raiz)).not.toContain('Diferente do seu e-mail');
    http.verify();
  });

  it('envia a senha boa só no formulário e volta para entrar; a senha nunca vai na URL', () => {
    const { fixture, http, raiz } = montar({ usuarioId: 'u1', token: 't1' });
    http.expectOne(VERIFICAR).flush({ email: 'maria.souza@exemplo.com' });
    fixture.detectChanges();
    const navegar = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);

    digitar(raiz, 'ceu-de-junho-42');
    fixture.detectChanges();
    fixture.nativeElement.querySelector('form').dispatchEvent(new Event('submit'));

    const pedido = http.expectOne(REDEFINIR);
    expect(pedido.request.url).not.toContain('ceu-de-junho');
    expect(pedido.request.body).toEqual({ usuarioId: 'u1', token: 't1', senha: 'ceu-de-junho-42', confirmacao: 'ceu-de-junho-42' });
    pedido.flush({ mensagem: 'Senha redefinida.' });

    expect(navegar).toHaveBeenCalledWith('/entrar');
    http.verify();
  });

  it('se o servidor recusar a senha, a mensagem dele aparece no campo', () => {
    const { fixture, http, raiz } = montar({ usuarioId: 'u1', token: 't1' });
    http.expectOne(VERIFICAR).flush({ email: 'maria.souza@exemplo.com' });
    fixture.detectChanges();

    digitar(raiz, 'ceu-de-junho-42');
    fixture.detectChanges();
    fixture.nativeElement.querySelector('form').dispatchEvent(new Event('submit'));
    http.expectOne(REDEFINIR).flush(
      { code: 'validacao', message: 'Use pelo menos uma letra minúscula.', motivo: 'regras' },
      { status: 400, statusText: 'Bad Request' },
    );
    fixture.detectChanges();

    expect(raiz.querySelector('mat-error')?.textContent).toContain('Use pelo menos uma letra minúscula.');
    http.verify();
  });
});
