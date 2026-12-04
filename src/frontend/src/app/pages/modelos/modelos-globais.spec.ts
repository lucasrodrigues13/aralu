import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { of, throwError } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AuthService } from '../../core/auth.service';
import { ModeloGlobalResumo, ModelosGlobaisClient } from '../../core/modelos-globais.client';
import { ToastService } from '../../core/toast.service';
import { ModelosGlobais } from './modelos-globais';

const modelo: ModeloGlobalResumo = { tipo: 'briefing', id: 'm1', nome: 'Briefing de casamento', descricao: 'Primeira conversa.', publicadoEm: '2026-12-01T10:00:00-03:00' };

describe('ModelosGlobais: acervo "Modelos Aralu" (SPEC-084)', () => {
  function montar(opcoes: { lista?: ModeloGlobalResumo[]; falha?: boolean; assistente?: boolean; pode?: boolean; vitrine?: boolean } = {}) {
    const cliente = {
      listar: vi.fn(() => (opcoes.falha ? throwError(() => new Error('fora')) : of(opcoes.lista ?? [modelo]))),
      clonar: vi.fn(() => of({ id: 'novo' })),
    };
    const toast = { sucesso: vi.fn(), erro: vi.fn() };
    TestBed.configureTestingModule({
      imports: [ModelosGlobais],
      providers: [
        provideNoopAnimations(),
        { provide: ModelosGlobaisClient, useValue: cliente },
        { provide: ToastService, useValue: toast },
        {
          provide: AuthService,
          useValue: {
            ehAdmin: () => !!opcoes.vitrine,
            contaSelecionada: () => (opcoes.vitrine ? { id: 'v', email: 'vitrine', vitrine: true } : null),
            ehAssistente: () => !!opcoes.assistente,
            pode: () => opcoes.pode ?? true,
          },
        },
      ],
    });
    const fixture = TestBed.createComponent(ModelosGlobais);
    fixture.componentRef.setInput('tipo', 'briefing');
    const clonado = vi.fn();
    fixture.componentInstance.clonado.subscribe(clonado);
    fixture.detectChanges();
    const raiz = fixture.nativeElement as HTMLElement;
    const botao = (rotulo: string) => Array.from(raiz.querySelectorAll('button')).find((item) => item.textContent?.includes(rotulo));
    return { fixture, raiz, cliente, toast, clonado, botao };
  }
  const texto = (raiz: HTMLElement) => (raiz.textContent ?? '').replace(/\s+/g, ' ');

  afterEach(() => TestBed.resetTestingModule());

  it('mostra os modelos publicados do tipo, com Ver e Usar este modelo', () => {
    const { raiz, cliente, botao } = montar();
    expect(cliente.listar).toHaveBeenCalledWith('briefing');
    expect(texto(raiz)).toContain('Modelos Aralu');
    expect(texto(raiz)).toContain('Briefing de casamento');
    expect(texto(raiz)).toContain('Primeira conversa.');
    expect(botao('Ver')).toBeTruthy();
    expect(botao('Usar este modelo')).toBeTruthy();
  });

  it('sem modelo publicado (ou com a lista fora do ar) a seção não aparece', () => {
    expect(texto(montar({ lista: [] }).raiz)).not.toContain('Modelos Aralu');
    TestBed.resetTestingModule();
    const { raiz, toast } = montar({ falha: true });
    expect(texto(raiz)).not.toContain('Modelos Aralu');
    expect(toast.erro).not.toHaveBeenCalled();
  });

  it('Usar este modelo copia para a conta, avisa e pede a recarga da lista', () => {
    const { cliente, toast, clonado, botao } = montar();
    botao('Usar este modelo')!.click();
    expect(cliente.clonar).toHaveBeenCalledWith('briefing', 'm1');
    expect(toast.sucesso).toHaveBeenCalledWith('Modelo copiado para a sua conta. Você pode editar à vontade.');
    expect(clonado).toHaveBeenCalledTimes(1);
  });

  it('quem não pode editar modelos vê o acervo, mas não copia', () => {
    const { raiz, botao } = montar({ assistente: true, pode: false });
    expect(texto(raiz)).toContain('Briefing de casamento');
    expect(botao('Ver')).toBeTruthy();
    expect(botao('Usar este modelo')).toBeUndefined();
  });

  it('Admin na conta vitrine vê o aviso de edição dos modelos globais, sem acervo', () => {
    const { raiz, cliente } = montar({ vitrine: true });
    expect(cliente.listar).not.toHaveBeenCalled();
    expect(texto(raiz)).toContain('Você está editando os modelos globais da plataforma.');
    expect(texto(raiz)).not.toContain('Modelos Aralu');
  });
});
