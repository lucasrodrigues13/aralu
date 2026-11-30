import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { MatDialog } from '@angular/material/dialog';
import { Router, provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CancelarResposta, Fatura, PreviaCancelamento, SituacaoAssinatura } from '../../core/assinatura.client';
import { AssinaturaClient } from '../../core/assinatura.client';
import { PlanosClient } from '../../core/planos.client';
import { ToastService } from '../../core/toast.service';
import { AssinaturaPage } from './assinatura.page';

const situacao = (extra: Partial<SituacaoAssinatura> = {}): SituacaoAssinatura => ({
  situacao: 'Ativa',
  liberada: true,
  diasRestantesTrial: 0,
  trialTerminaEm: '2026-12-10T00:00:00-03:00',
  proximoVencimento: '2027-01-10',
  pagoAte: '2027-01-10',
  plano: 'Pro',
  valor: 179,
  formaPagamento: 'Pix',
  assinada: true,
  diagnosticoNoNavegador: false,
  trocaPendente: null,
  ...extra,
});

const previa = (extra: Partial<PreviaCancelamento> = {}): PreviaCancelamento => ({
  caso: 'Estorno',
  valorEstorno: 179,
  formaPagamento: 'Pix',
  prazoEstornoAte: '2026-12-17',
  acessoAte: null,
  trialTerminaEm: null,
  cobrancasEstorno: [{ origem: 'Mensal', valor: 179 }],
  vencidaEm: null,
  ...extra,
});

describe('AssinaturaPage: cancelar com estorno (SPEC-070 D1 a D3)', () => {
  const toast = { sucesso: vi.fn(), erro: vi.fn() };
  const cliente = {
    situacao: vi.fn(),
    faturas: vi.fn(),
    trocas: vi.fn(),
    cancelamento: vi.fn(),
    cancelar: vi.fn(),
  };

  function abrir(): ComponentFixture<AssinaturaPage> {
    TestBed.configureTestingModule({
      imports: [AssinaturaPage],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        { provide: AssinaturaClient, useValue: cliente },
        { provide: PlanosClient, useValue: { paraAssinar: () => of([]) } },
        { provide: ToastService, useValue: toast },
      ],
    });
    const fixture = TestBed.createComponent(AssinaturaPage);
    fixture.detectChanges();
    return fixture;
  }

  const raiz = (f: ComponentFixture<unknown>) => f.nativeElement as HTMLElement;
  const texto = (el: Element | null) => (el?.textContent ?? '').replace(/\s+/g, ' ');
  const botaoDaPagina = (f: ComponentFixture<unknown>, nome: string) =>
    Array.from(raiz(f).querySelectorAll('button')).find((b) => (b.textContent ?? '').trim() === nome) as HTMLButtonElement | undefined;
  const botaoDoDialogo = (nome: string) =>
    Array.from(document.querySelectorAll('mat-dialog-container button')).find((b) => (b.textContent ?? '').includes(nome)) as HTMLButtonElement | undefined;

  /** O diálogo abre fora da árvore do componente: roda a detecção de mudanças para ele desenhar. */
  async function desenhar(f: ComponentFixture<unknown>) {
    f.detectChanges();
    await f.whenStable();
    TestBed.tick();
  }

  beforeEach(() => {
    cliente.situacao.mockReturnValue(of(situacao()));
    cliente.faturas.mockReturnValue(of([]));
    cliente.trocas.mockReturnValue(of([]));
    cliente.cancelamento.mockReturnValue(of(previa()));
  });
  afterEach(() => {
    TestBed.inject(MatDialog).closeAll();
    TestBed.resetTestingModule();
    for (const mock of [...Object.values(cliente), toast.sucesso, toast.erro]) mock.mockClear();
    document.querySelectorAll('.cdk-overlay-container > *').forEach((el) => el.remove());
  });

  it('pede a prévia antes de abrir o diálogo', async () => {
    const f = abrir();

    botaoDaPagina(f, 'Cancelar assinatura')!.click();
    await desenhar(f);

    expect(cliente.cancelamento).toHaveBeenCalledTimes(1);
    expect(texto(document.querySelector('mat-dialog-container'))).toContain('Você está no prazo de arrependimento, até 17/12/2026.');
    expect(cliente.cancelar).not.toHaveBeenCalled();
  });

  it('prévia que falha: não abre diálogo vazio, mostra o erro e recarrega a situação no 400', () => {
    cliente.cancelamento.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 400, error: { message: 'Não há assinatura ativa para cancelar.' } })));
    const f = abrir();
    cliente.situacao.mockClear();

    botaoDaPagina(f, 'Cancelar assinatura')!.click();
    f.detectChanges();

    expect(document.querySelector('mat-dialog-container')).toBeNull();
    expect(toast.erro).toHaveBeenCalledWith('Não há assinatura ativa para cancelar.');
    expect(cliente.situacao).toHaveBeenCalledTimes(1);
    expect(botaoDaPagina(f, 'Cancelar assinatura')!.disabled).toBe(false);
  });

  it('caso Estorno: mostra o toast do servidor e vai direto para a conta bloqueada', async () => {
    const resposta: CancelarResposta = { mensagem: 'Assinatura cancelada. Pedimos o estorno de R$ 179,00.', caso: 'Estorno', estorno: { valor: 179, situacao: 'Concluido' }, acessoAte: null, diagnostico: null };
    cliente.cancelar.mockReturnValue(of(resposta));
    const f = abrir();
    const navegar = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

    botaoDaPagina(f, 'Cancelar assinatura')!.click();
    await desenhar(f);
    botaoDoDialogo('Cancelar e receber estorno')!.click();
    await f.whenStable();

    expect(cliente.cancelar).toHaveBeenCalledWith('Estorno');
    expect(toast.sucesso).toHaveBeenCalledWith('Assinatura cancelada. Pedimos o estorno de R$ 179,00.');
    expect(navegar).toHaveBeenCalledWith(['/conta-bloqueada']);
  });

  it('caso SemEstorno: mostra o toast e recarrega a página, sem sair dela', async () => {
    cliente.cancelamento.mockReturnValue(of(previa({ caso: 'SemEstorno', valorEstorno: 0, formaPagamento: null, acessoAte: '2027-01-10', cobrancasEstorno: [] })));
    cliente.cancelar.mockReturnValue(of({ mensagem: 'Assinatura cancelada. A conta segue liberada até 10/01/2027.', caso: 'SemEstorno', estorno: null, acessoAte: '2027-01-10', diagnostico: null }));
    const f = abrir();
    const navegar = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    cliente.situacao.mockClear();

    botaoDaPagina(f, 'Cancelar assinatura')!.click();
    await desenhar(f);
    botaoDoDialogo('Cancelar assinatura')!.click();
    await f.whenStable();

    expect(toast.sucesso).toHaveBeenCalledWith('Assinatura cancelada. A conta segue liberada até 10/01/2027.');
    expect(navegar).not.toHaveBeenCalled();
    expect(cliente.situacao).toHaveBeenCalledTimes(1);
  });

  it('D2: depois de cancelar com estorno no teste, o aviso diz que o teste segue e o formulário de assinar volta', () => {
    cliente.situacao.mockReturnValue(of(situacao({ situacao: 'Trial', assinada: false, canceladaComEstorno: true, proximoVencimento: null, pagoAte: null, trialTerminaEm: '2026-12-10T12:00:00-03:00' })));
    const f = abrir();

    const aviso = raiz(f).querySelector('[role="status"]');
    expect(texto(aviso)).toContain('Você cancelou a assinatura e pedimos o estorno. O teste segue até 10/12/2026.');
    expect(raiz(f).querySelector('form')).not.toBeNull();
    expect(botaoDaPagina(f, 'Reativar assinatura')).toBeUndefined();
  });

  it('sem cancelamento com estorno não há aviso', () => {
    const f = abrir();

    expect(raiz(f).querySelector('[role="status"]')).toBeNull();
  });

  it('D3: a fatura estornada ou com estorno em andamento mostra o texto certo e a nota do prazo do banco', () => {
    const faturas: Fatura[] = [
      { vencimento: '2026-12-10', valor: 179, status: 'CONFIRMED', formaPagamento: 'Pix', pagaEm: null, link: null, estorno: 'Concluido' },
      { vencimento: '2026-11-10', valor: 30, status: 'CONFIRMED', formaPagamento: 'Pix', pagaEm: null, link: null, estorno: 'Pendente' },
    ];
    cliente.faturas.mockReturnValue(of(faturas));
    const f = abrir();

    const celulas = Array.from(raiz(f).querySelectorAll('tbody tr td:nth-child(3)')).map((td) => td.textContent?.trim());
    expect(celulas).toEqual(['Estornada', 'Estorno em andamento']);
    expect(texto(raiz(f))).toContain('O prazo para o estorno chegar depende do banco ou da operadora do cartão.');
  });

  it('D3: sem estorno em andamento a nota não aparece', () => {
    cliente.faturas.mockReturnValue(of([{ vencimento: '2026-12-10', valor: 179, status: 'CONFIRMED', formaPagamento: 'Pix', pagaEm: null, link: null, estorno: 'Concluido' }]));
    const f = abrir();

    expect(texto(raiz(f))).not.toContain('O prazo para o estorno chegar');
  });
});
