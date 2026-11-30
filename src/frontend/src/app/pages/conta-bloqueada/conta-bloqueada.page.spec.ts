import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { AssinaturaClient } from '../../core/assinatura.client';
import { AuthService } from '../../core/auth.service';
import { ContaBloqueadaPage } from './conta-bloqueada.page';

describe('ContaBloqueadaPage: suporte por e-mail (card #98)', () => {
  function montar(assistente: boolean) {
    TestBed.configureTestingModule({
      imports: [ContaBloqueadaPage],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        { provide: AuthService, useValue: { ehAssistente: () => assistente } },
        { provide: AssinaturaClient, useValue: { situacao: () => of({ liberada: false, situacao: 'Expirada' }) } },
      ],
    });
    const fixture = TestBed.createComponent(ContaBloqueadaPage);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('a dona vê a linha com o e-mail de suporte, em mailto, e o botão de assinar', () => {
    const raiz = montar(false);

    expect(raiz.textContent).toContain('Dúvidas sobre a cobrança? Escreva para suporte@aralu.com.br.');
    expect(raiz.querySelector('a[href="mailto:suporte@aralu.com.br"]')?.textContent).toBe('suporte@aralu.com.br');
    expect(raiz.querySelector('a[href="/configuracoes/assinatura"]')?.textContent).toContain('Assinar');
  });

  it('a assistente segue sem a linha de cobrança: quem resolve é o responsável pela conta', () => {
    const raiz = montar(true);

    expect(raiz.textContent).toContain('Fale com o responsável pela conta.');
    expect(raiz.textContent).not.toContain('suporte@aralu.com.br');
  });
});
