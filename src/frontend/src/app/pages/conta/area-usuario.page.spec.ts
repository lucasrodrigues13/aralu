import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { provideNativeDateAdapter } from '@angular/material/core';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { AssistentesClient } from '../../core/assistentes.client';
import { AuthService } from '../../core/auth.service';
import { ContaClient } from '../../core/conta.client';
import { AreaUsuarioPage } from './area-usuario.page';

const texto = (el: HTMLElement) => (el.textContent ?? '').replace(/\s+/g, ' ');

describe('AreaUsuarioPage: trocar senha (SPEC-076)', () => {
  const trocarSenha = vi.fn();

  function montar() {
    trocarSenha.mockReset();
    TestBed.configureTestingModule({
      imports: [AreaUsuarioPage],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        provideNativeDateAdapter(),
        { provide: AuthService, useValue: { ehAssistente: () => true, sair: vi.fn() } },
        { provide: ContaClient, useValue: {} },
        {
          provide: AssistentesClient,
          useValue: {
            minhaConta: () => of({ nome: 'Ana', email: 'ana@exemplo.com', empresa: 'Casa Norte', celular: null, nascimento: null }),
            trocarSenha,
          },
        },
      ],
    });
    const fixture = TestBed.createComponent(AreaUsuarioPage);
    fixture.detectChanges();
    const raiz = fixture.nativeElement as HTMLElement;
    const formulario = Array.from(raiz.querySelectorAll('form')).at(-1) as HTMLFormElement;
    const digitar = (rotulo: string, valor: string) => {
      const campo = raiz.querySelector(`input[aria-label="${rotulo}"]`) as HTMLInputElement;
      campo.value = valor;
      campo.dispatchEvent(new Event('input'));
    };
    return { fixture, raiz, formulario, digitar };
  }

  it('mostra a legenda na Nova senha e usa o e-mail da assistente (item "diferente do seu e-mail")', () => {
    const { fixture, raiz, digitar } = montar();

    digitar('Nova senha', 'ana');
    fixture.detectChanges();

    expect(texto(raiz)).toContain('Fraca: ainda não pode ser usada.');
    expect(texto(raiz)).toContain('Diferente do seu e-mail');
  });

  it('senha fraca não chama a API e o campo mostra o erro', () => {
    const { fixture, raiz, formulario, digitar } = montar();

    digitar('Senha atual', 'SenhaAntiga-2026!');
    digitar('Nova senha', 'Aralu2026!');
    fixture.detectChanges();
    formulario.dispatchEvent(new Event('submit'));
    fixture.detectChanges();

    expect(trocarSenha).not.toHaveBeenCalled();
    expect(texto(raiz)).toContain('A senha ainda é fraca. Veja o que falta abaixo.');
  });

  it('senha boa chama a API; se o servidor recusar, a mensagem dele aparece no campo', () => {
    const { fixture, raiz, formulario, digitar } = montar();
    trocarSenha.mockReturnValue(
      throwError(() => new HttpErrorResponse({ status: 400, error: { code: 'validacao', message: 'Essa senha está entre as mais usadas. Junte três ou mais palavras.', motivo: 'comum' } })),
    );

    digitar('Senha atual', 'SenhaAntiga-2026!');
    digitar('Nova senha', 'ceu-de-junho-42');
    fixture.detectChanges();
    formulario.dispatchEvent(new Event('submit'));
    fixture.detectChanges();

    expect(trocarSenha).toHaveBeenCalledWith('SenhaAntiga-2026!', 'ceu-de-junho-42');
    expect(texto(raiz)).toContain('Essa senha está entre as mais usadas. Junte três ou mais palavras.');
  });
});
