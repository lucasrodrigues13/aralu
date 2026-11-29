import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter, Router } from '@angular/router';
import { API_BASE_URL } from '../../core/api-base-url';
import { CadastroPage } from './cadastro.page';

const texto = (el: HTMLElement) => (el.textContent ?? '').replace(/\s+/g, ' ');

describe('CadastroPage', () => {
  function preencher(raiz: HTMLElement, email: string, senha: string, confirmacao: string): void {
    const campoEmail = raiz.querySelector('input[type="email"]') as HTMLInputElement;
    const senhas = raiz.querySelectorAll('input[type="password"]');
    campoEmail.value = email;
    campoEmail.dispatchEvent(new Event('input'));
    (senhas[0] as HTMLInputElement).value = senha;
    senhas[0].dispatchEvent(new Event('input'));
    (senhas[1] as HTMLInputElement).value = confirmacao;
    senhas[1].dispatchEvent(new Event('input'));
    // Aceite dos termos (SPEC-062 §6 A1).
    (raiz.querySelector('input[type="checkbox"]') as HTMLInputElement).click();
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CadastroPage],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        provideNoopAnimations(),
        { provide: API_BASE_URL, useValue: 'http://api.teste' },
      ],
    }).compileComponents();
  });

  it('vai para o login depois de criar a conta', () => {
    const fixture = TestBed.createComponent(CadastroPage);
    fixture.detectChanges();
    const navegar = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);

    preencher(fixture.nativeElement, 'pessoa@aralu.test', 'ceu-de-junho-42', 'ceu-de-junho-42');
    fixture.detectChanges();
    fixture.nativeElement.querySelector('form').dispatchEvent(new Event('submit'));

    const http = TestBed.inject(HttpTestingController);
    const pedido = http.expectOne('http://api.teste/api/v1/conta/cadastro');
    pedido.flush({ mensagem: 'Conta criada. Enviamos um link para confirmar o e-mail.', confirmacaoEnviada: true });

    expect(navegar).toHaveBeenCalledWith('/entrar');
    http.verify();
  });

  it('liga as palavras do aceite aos termos de uso e à política de privacidade', () => {
    const fixture = TestBed.createComponent(CadastroPage);
    fixture.detectChanges();

    const links = Array.from(fixture.nativeElement.querySelectorAll('mat-checkbox a') as NodeListOf<HTMLAnchorElement>);
    expect(links.map((link) => [link.textContent?.trim(), link.getAttribute('href')])).toEqual([
      ['termos de uso', '/termos-de-uso'],
      ['política de privacidade', '/politica-de-privacidade'],
    ]);
  });

  it('permanece no cadastro quando a conta não é criada', () => {
    const fixture = TestBed.createComponent(CadastroPage);
    fixture.detectChanges();
    const navegar = vi.spyOn(TestBed.inject(Router), 'navigateByUrl');

    preencher(fixture.nativeElement, 'pessoa@aralu.test', 'ceu-de-junho-42', 'ceu-de-junho-42');
    fixture.detectChanges();
    fixture.nativeElement.querySelector('form').dispatchEvent(new Event('submit'));

    const http = TestBed.inject(HttpTestingController);
    const pedido = http.expectOne('http://api.teste/api/v1/conta/cadastro');
    pedido.flush({ codigo: 'duplicado', mensagem: 'Já existe conta para este e-mail.' }, { status: 409, statusText: 'Conflict' });

    expect(navegar).not.toHaveBeenCalled();
    http.verify();
  });

  describe('força da senha (SPEC-076)', () => {
    function enviar(fixture: { detectChanges(): void; nativeElement: HTMLElement }, email: string, senha: string): void {
      preencher(fixture.nativeElement, email, senha, senha);
      fixture.detectChanges();
      fixture.nativeElement.querySelector('form')!.dispatchEvent(new Event('submit'));
      fixture.detectChanges();
    }

    it('senha fraca não chama a API: o campo mostra o erro e a legenda diz o que falta (critérios 1 e 4)', () => {
      const fixture = TestBed.createComponent(CadastroPage);
      fixture.detectChanges();

      enviar(fixture, 'pessoa@aralu.test', 'Aralu2026!');

      const http = TestBed.inject(HttpTestingController);
      http.expectNone('http://api.teste/api/v1/conta/cadastro');
      const conteudo = texto(fixture.nativeElement);
      expect(conteudo).toContain('A senha ainda é fraca. Veja o que falta abaixo.');
      expect(conteudo).toContain('Fraca: ainda não pode ser usada.');
      expect(conteudo).toContain('Falta: Não ser fácil de adivinhar');
      http.verify();
    });

    it('mostra Média e Forte conforme digita (critério 2)', () => {
      const fixture = TestBed.createComponent(CadastroPage);
      fixture.detectChanges();

      preencher(fixture.nativeElement, 'pessoa@aralu.test', 'minhacasaazul', 'minhacasaazul');
      fixture.detectChanges();
      expect(texto(fixture.nativeElement)).toContain('Média: pode ser usada.');

      preencher(fixture.nativeElement, 'pessoa@aralu.test', 'ceu-de-junho-42', 'ceu-de-junho-42');
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain('Forte.');
    });

    it('senha igual à parte antes do @ do e-mail do formulário é fraca, e trocar o e-mail reavalia (critério 3)', () => {
      const fixture = TestBed.createComponent(CadastroPage);
      fixture.detectChanges();
      const raiz = fixture.nativeElement as HTMLElement;
      const campoEmail = raiz.querySelector('input[type="email"]') as HTMLInputElement;
      const campoSenha = raiz.querySelector('input[type="password"]') as HTMLInputElement;

      campoSenha.value = 'maria.souza';
      campoSenha.dispatchEvent(new Event('input'));
      campoEmail.value = 'maria.souza@exemplo.com';
      campoEmail.dispatchEvent(new Event('input'));
      fixture.detectChanges();

      expect(texto(raiz)).toContain('Falta: Diferente do seu e-mail');
      expect(texto(raiz)).toContain('Fraca: ainda não pode ser usada.');

      campoEmail.value = 'outra.pessoa@exemplo.com';
      campoEmail.dispatchEvent(new Event('input'));
      fixture.detectChanges();
      expect(texto(raiz)).not.toContain('Falta: Diferente do seu e-mail');
    });

    it('a senha não vai em nenhuma requisição antes do envio do formulário (critério 10)', () => {
      const fixture = TestBed.createComponent(CadastroPage);
      fixture.detectChanges();
      const http = TestBed.inject(HttpTestingController);

      preencher(fixture.nativeElement, 'pessoa@aralu.test', 'ceu-de-junho-42', 'ceu-de-junho-42');
      fixture.detectChanges();

      http.expectNone(() => true);
      http.verify();
    });

    it('se o servidor recusar, a mensagem dele com o motivo aparece no campo da senha', () => {
      const fixture = TestBed.createComponent(CadastroPage);
      fixture.detectChanges();
      const navegar = vi.spyOn(TestBed.inject(Router), 'navigateByUrl');

      enviar(fixture, 'pessoa@aralu.test', 'ceu-de-junho-42');

      const http = TestBed.inject(HttpTestingController);
      http.expectOne('http://api.teste/api/v1/conta/cadastro').flush(
        { code: 'validacao', message: 'Essa senha está entre as mais usadas. Junte três ou mais palavras.', motivo: 'comum' },
        { status: 400, statusText: 'Bad Request' },
      );
      fixture.detectChanges();

      expect(fixture.nativeElement.querySelector('mat-error')?.textContent).toContain('Essa senha está entre as mais usadas. Junte três ou mais palavras.');
      expect(navegar).not.toHaveBeenCalled();
      http.verify();
    });
  });
});
