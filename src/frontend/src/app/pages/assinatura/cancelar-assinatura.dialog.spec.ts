import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { of, Subject, throwError } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AssinaturaClient, CancelarResposta, PreviaCancelamento } from '../../core/assinatura.client';
import { CancelarAssinaturaDialog } from './cancelar-assinatura.dialog';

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

const resposta: CancelarResposta = {
  mensagem: 'Assinatura cancelada. Pedimos o estorno de R$ 179,00.',
  caso: 'Estorno',
  estorno: { valor: 179, situacao: 'Concluido' },
  acessoAte: null,
  diagnostico: null,
};

describe('CancelarAssinaturaDialog (SPEC-070 D1)', () => {
  const ref = { close: vi.fn(), disableClose: false };
  const cliente = { cancelar: vi.fn() };

  function abrir(dados: PreviaCancelamento): ComponentFixture<CancelarAssinaturaDialog> {
    TestBed.configureTestingModule({
      providers: [
        provideNoopAnimations(),
        { provide: MAT_DIALOG_DATA, useValue: dados },
        { provide: MatDialogRef, useValue: ref },
        { provide: AssinaturaClient, useValue: cliente },
      ],
    });
    const fixture = TestBed.createComponent(CancelarAssinaturaDialog);
    fixture.detectChanges();
    return fixture;
  }

  const raiz = (f: ComponentFixture<unknown>) => f.nativeElement as HTMLElement;
  const texto = (f: ComponentFixture<unknown>) => (raiz(f).textContent ?? '').replace(/\s+/g, ' ');
  const botao = (f: ComponentFixture<unknown>, nome: string) =>
    Array.from(raiz(f).querySelectorAll('button')).find((b) => (b.textContent ?? '').includes(nome)) as HTMLButtonElement;
  const erro = (status: number, corpo: unknown) => new HttpErrorResponse({ status, error: corpo });

  afterEach(() => {
    TestBed.resetTestingModule();
    ref.close.mockReset();
    ref.disableClose = false;
    cliente.cancelar.mockReset();
  });

  it('mostra o dinheiro, o acesso e os dados antes de confirmar, com o botão vermelho', () => {
    const f = abrir(previa());

    expect(texto(f)).toContain('Cancelar assinatura');
    expect(texto(f)).toContain('Você está no prazo de arrependimento, até 17/12/2026.');
    expect(texto(f)).toContain('de volta no Pix');
    expect(texto(f)).toContain('Bloqueado ao confirmar, para você e toda a equipe');
    expect(texto(f)).toContain('Guardados. Os links dos clientes continuam funcionando.');
    expect(botao(f, 'Cancelar e receber estorno').classList.contains('botao-perigo')).toBe(true);
    expect(botao(f, 'Manter assinatura')).toBeTruthy();
    expect(raiz(f).querySelector('#cancelar-abertura')).not.toBeNull();
    expect(raiz(f).querySelector('#cancelar-itens')).not.toBeNull();
    expect(raiz(f).querySelector('dd mat-icon[aria-hidden="true"]')?.getAttribute('data-icone')).toBe('lock');
    expect(raiz(f).querySelector('[role="status"], [role="alert"]')).toBeNull();
  });

  it('confirma o caso que a pessoa viu e fecha com a resposta', () => {
    cliente.cancelar.mockReturnValue(of(resposta));
    const f = abrir(previa());

    botao(f, 'Cancelar e receber estorno').click();

    expect(cliente.cancelar).toHaveBeenCalledWith('Estorno');
    expect(ref.close).toHaveBeenCalledWith(resposta);
  });

  it('"Manter assinatura" fecha sem cancelar', () => {
    const f = abrir(previa());

    botao(f, 'Manter assinatura').click();

    expect(cliente.cancelar).not.toHaveBeenCalled();
    expect(ref.close).toHaveBeenCalledWith(undefined);
  });

  it('enquanto envia, os botões e o X ficam desabilitados e o diálogo não fecha', () => {
    cliente.cancelar.mockReturnValue(new Subject<CancelarResposta>());
    const f = abrir(previa());

    botao(f, 'Cancelar e receber estorno').click();
    f.detectChanges();

    expect(botao(f, 'Cancelar e receber estorno').disabled).toBe(true);
    expect(botao(f, 'Manter assinatura').disabled).toBe(true);
    expect((raiz(f).querySelector('button[aria-label="Fechar"]') as HTMLButtonElement).disabled).toBe(true);
    expect(ref.disableClose).toBe(true);
    botao(f, 'Manter assinatura').click();
    expect(ref.close).not.toHaveBeenCalled();
  });

  it('409: não fecha, troca pela prévia nova com o aviso e pede a confirmação de novo (critério 11)', () => {
    cliente.cancelar.mockReturnValueOnce(
      throwError(() =>
        erro(409, { code: 'cancelamento_mudou', message: 'O caso mudou.', caso: 'SemEstorno', valorEstorno: 0, formaPagamento: null, prazoEstornoAte: '2026-12-17', acessoAte: '2027-01-10', trialTerminaEm: null, cobrancasEstorno: [], vencidaEm: null }),
      ),
    );
    cliente.cancelar.mockReturnValueOnce(of({ ...resposta, caso: 'SemEstorno', estorno: null }));
    const f = abrir(previa());

    botao(f, 'Cancelar e receber estorno').click();
    f.detectChanges();

    expect(ref.close).not.toHaveBeenCalled();
    expect(raiz(f).querySelector('[role="status"]')?.textContent).toContain('As condições do cancelamento mudaram. Confira antes de confirmar.');
    expect(texto(f)).toContain('O prazo de 7 dias para estorno terminou em 17/12/2026.');
    expect(texto(f)).toContain('Nada é devolvido');
    expect(botao(f, 'Cancelar assinatura').disabled).toBe(false);
    expect(botao(f, 'Cancelar e receber estorno')).toBeUndefined();

    // A confirmação seguinte vale o caso novo.
    botao(f, 'Cancelar assinatura').click();
    expect(cliente.cancelar).toHaveBeenLastCalledWith('SemEstorno');
    expect(ref.close).toHaveBeenCalled();
  });

  it('502: o diálogo fica aberto com o aviso de que nada mudou, e os botões voltam a funcionar', () => {
    cliente.cancelar.mockReturnValue(throwError(() => erro(502, { code: 'asaas', message: 'O Asaas recusou.' })));
    const f = abrir(previa());

    botao(f, 'Cancelar e receber estorno').click();
    f.detectChanges();

    expect(ref.close).not.toHaveBeenCalled();
    expect(raiz(f).querySelector('[role="alert"]')?.textContent).toContain('Não conseguimos cancelar agora. Nada mudou na sua assinatura. Tente de novo em alguns minutos.');
    expect(botao(f, 'Cancelar e receber estorno').disabled).toBe(false);
    expect(ref.disableClose).toBe(false);
  });

  it('outro erro: mostra a mensagem do servidor', () => {
    cliente.cancelar.mockReturnValue(throwError(() => erro(400, { code: 'validacao', message: 'Não há assinatura ativa para cancelar.' })));
    const f = abrir(previa());

    botao(f, 'Cancelar e receber estorno').click();
    f.detectChanges();

    expect(raiz(f).querySelector('[role="alert"]')?.textContent).toContain('Não há assinatura ativa para cancelar.');
    expect(ref.close).not.toHaveBeenCalled();
  });
});
