import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { afterEach, describe, expect, it } from 'vitest';
import { AssinaturaClient } from '../../core/assinatura.client';
import { AuthService } from '../../core/auth.service';
import { ContaBloqueadaPage } from './conta-bloqueada.page';

describe('ContaBloqueadaPage depois do cancelamento com estorno (SPEC-070 D4)', () => {
  function montar(assistente: boolean, situacao: Record<string, unknown>) {
    TestBed.configureTestingModule({
      imports: [ContaBloqueadaPage],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        { provide: AuthService, useValue: { ehAssistente: () => assistente } },
        { provide: AssinaturaClient, useValue: { situacao: () => of({ liberada: false, situacao: 'Bloqueada', ...situacao }) } },
      ],
    });
    const fixture = TestBed.createComponent(ContaBloqueadaPage);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }
  const texto = (raiz: HTMLElement) => (raiz.textContent ?? '').replace(/\s+/g, ' ');

  afterEach(() => TestBed.resetTestingModule());

  it('o Dono vê "Assinatura cancelada", o texto do estorno, "Assinar de novo" e a linha de suporte do #98', () => {
    const raiz = montar(false, { canceladaComEstorno: true });

    expect(texto(raiz)).toContain('Assinatura cancelada');
    expect(texto(raiz)).toContain('Você cancelou a assinatura e pedimos o estorno. Seus dados estão guardados e os links dos seus clientes continuam funcionando. Acompanhe o estorno em Assinatura.');
    expect(raiz.querySelector('a[href="/configuracoes/assinatura"]')?.textContent?.trim()).toBe('Assinar de novo');
    expect(raiz.querySelector('a[href="mailto:suporte@aralu.com.br"]')?.textContent).toBe('suporte@aralu.com.br');
    expect(texto(raiz)).not.toContain('Sua conta está bloqueada');
  });

  it('o Membro vê que a assinatura foi cancelada e que deve falar com o responsável, sem botão nem suporte', () => {
    const raiz = montar(true, { canceladaComEstorno: true });

    expect(texto(raiz)).toContain('Assinatura cancelada');
    expect(texto(raiz)).toContain('A assinatura da assessoria foi cancelada. Fale com o responsável pela conta.');
    expect(raiz.querySelector('a')).toBeNull();
  });

  it('sem estorno, os textos de hoje ficam como estão', () => {
    const dono = montar(false, { situacao: 'Expirada' });

    expect(texto(dono)).toContain('Seu teste acabou');
    expect(dono.querySelector('a[href="/configuracoes/assinatura"]')?.textContent?.trim()).toBe('Assinar');
    TestBed.resetTestingModule();

    const membro = montar(true, {});
    expect(texto(membro)).toContain('Sua conta está bloqueada');
    expect(texto(membro)).toContain('A conta da assessoria está bloqueada. Fale com o responsável pela conta.');
  });
});
