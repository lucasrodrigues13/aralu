import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { MAT_DIALOG_DATA } from '@angular/material/dialog';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { afterEach, describe, expect, it } from 'vitest';
import { AjudaAceiteDialog } from '../pages/modelos-funil/pagina-aceite';
import { ManualPage } from '../pages/ajuda/manual.page';
import { ContaBloqueadaPage } from '../pages/conta-bloqueada/conta-bloqueada.page';
import { AssinaturaClient } from './assinatura.client';
import { AuthService } from './auth.service';

/**
 * Card #98, ajuste de design: o link de suporte@aralu.com.br só se distinguia do texto pela cor (contraste abaixo de 3:1).
 * Em todo lugar onde ele aparece no app, ele é sublinhado. A medida do estilo calculado fica no E2E (suporte-no-app).
 */
describe('link de suporte sublinhado', () => {
  afterEach(() => TestBed.resetTestingModule());

  const links = (raiz: HTMLElement) => Array.from(raiz.querySelectorAll<HTMLAnchorElement>('a[href="mailto:suporte@aralu.com.br"]'));

  it('Manual de uso', () => {
    TestBed.configureTestingModule({ imports: [ManualPage], providers: [provideRouter([]), provideNoopAnimations()] });
    const fixture = TestBed.createComponent(ManualPage);
    fixture.detectChanges();

    const achados = links(fixture.nativeElement);
    expect(achados).toHaveLength(1);
    expect(achados[0].classList.contains('underline')).toBe(true);
  });

  it('Conta bloqueada (Dono)', () => {
    TestBed.configureTestingModule({
      imports: [ContaBloqueadaPage],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        { provide: AuthService, useValue: { ehAssistente: () => false } },
        { provide: AssinaturaClient, useValue: { situacao: () => of({ liberada: false, situacao: 'Expirada' }) } },
      ],
    });
    const fixture = TestBed.createComponent(ContaBloqueadaPage);
    fixture.detectChanges();

    const achados = links(fixture.nativeElement);
    expect(achados).toHaveLength(1);
    expect(achados[0].classList.contains('underline')).toBe(true);
  });

  it('ajuda da página de aceite', () => {
    TestBed.configureTestingModule({
      imports: [AjudaAceiteDialog],
      providers: [provideNoopAnimations(), { provide: MAT_DIALOG_DATA, useValue: 'pagina' }],
    });
    const fixture = TestBed.createComponent(AjudaAceiteDialog);
    fixture.detectChanges();

    const achados = links(fixture.nativeElement);
    expect(achados).toHaveLength(1);
    expect(achados[0].classList.contains('underline')).toBe(true);
  });
});
