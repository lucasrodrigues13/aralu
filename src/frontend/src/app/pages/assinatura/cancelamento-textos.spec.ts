import { describe, expect, it } from 'vitest';
import { PreviaCancelamento } from '../../core/assinatura.client';
import { brl, dataBr, situacaoDaFatura, textosDoCancelamento } from './cancelamento-textos';

const previa = (extra: Partial<PreviaCancelamento>): PreviaCancelamento => ({
  caso: 'Estorno',
  valorEstorno: 0,
  formaPagamento: null,
  prazoEstornoAte: null,
  acessoAte: null,
  trialTerminaEm: null,
  cobrancasEstorno: [],
  vencidaEm: null,
  ...extra,
});

/** `toLocaleString` usa espaço sem quebra depois do "R$": normaliza para comparar. */
const limpo = (texto: string | null) => (texto ?? '').replace(/\s/g, ' ');

describe('textos do diálogo de cancelamento (SPEC-070 D1)', () => {
  it('TesteSemCobranca: nada é cobrado e o teste segue', () => {
    const t = textosDoCancelamento(previa({ caso: 'TesteSemCobranca', trialTerminaEm: '2026-12-10', acessoAte: '2026-12-10' }));

    expect(t.abertura).toBe('Você está no teste grátis até 10/12/2026.');
    expect(t.itemRotulo).toBe('Cobrança');
    expect(t.itemTexto).toBe('Nada é cobrado');
    expect(t.acessoTexto).toBe('Liberado até 10/12/2026, fim do teste');
    expect(t.acessoBloqueia).toBe(false);
    expect(t.nota).toBeNull();
    expect(t.botao).toBe('Cancelar assinatura');
  });

  it('TesteComEstorno: devolve o valor, o teste segue e a nota avisa que não há novo teste', () => {
    const t = textosDoCancelamento(
      previa({ caso: 'TesteComEstorno', valorEstorno: 179, formaPagamento: 'Pix', trialTerminaEm: '2026-12-10', acessoAte: '2026-12-10', cobrancasEstorno: [{ origem: 'Mensal', valor: 179 }] }),
    );

    expect(t.abertura).toBe('Você está no teste grátis até 10/12/2026 e já pagou a 1ª mensalidade.');
    expect(t.itemRotulo).toBe('Estorno');
    expect(limpo(t.itemTexto)).toBe('R$ 179,00 de volta no Pix');
    expect(t.itemDetalhe).toBeNull();
    expect(t.acessoBloqueia).toBe(false);
    expect(t.nota).toContain('assine de novo, sem novo teste grátis');
    expect(t.botao).toBe('Cancelar e receber estorno');
  });

  it('Estorno: bloqueia na hora, para toda a equipe, e escreve "no cartão" quando foi cartão', () => {
    const t = textosDoCancelamento(previa({ caso: 'Estorno', valorEstorno: 149, formaPagamento: 'Cartao', prazoEstornoAte: '2026-12-17' }));

    expect(t.abertura).toBe('Você está no prazo de arrependimento, até 17/12/2026.');
    expect(limpo(t.itemTexto)).toBe('R$ 149,00 de volta no cartão');
    expect(t.acessoTexto).toBe('Bloqueado ao confirmar, para você e toda a equipe');
    expect(t.acessoBloqueia).toBe(true);
    expect(t.botao).toBe('Cancelar e receber estorno');
  });

  it('Estorno com upgrade: mostra a soma e a conta de cada cobrança', () => {
    const t = textosDoCancelamento(
      previa({ caso: 'Estorno', valorEstorno: 179, formaPagamento: 'Pix', cobrancasEstorno: [{ origem: 'Mensal', valor: 149 }, { origem: 'Upgrade', valor: 30 }] }),
    );

    expect(limpo(t.itemTexto)).toBe('R$ 179,00 de volta no Pix');
    expect(limpo(t.itemDetalhe)).toBe('Mensalidade R$ 149,00 + upgrade R$ 30,00');
  });

  it('Estorno sem forma de pagamento: não inventa o meio', () => {
    expect(limpo(textosDoCancelamento(previa({ caso: 'Estorno', valorEstorno: 10 })).itemTexto)).toBe('R$ 10,00 de volta');
  });

  it('SemEstorno: o prazo passou, a cobrança para e a conta segue até a data', () => {
    const t = textosDoCancelamento(previa({ caso: 'SemEstorno', prazoEstornoAte: '2026-12-17', acessoAte: '2027-01-10' }));

    expect(t.abertura).toBe('O prazo de 7 dias para estorno terminou em 17/12/2026.');
    expect(t.itemTexto).toBe('A cobrança mensal para. Nada é devolvido');
    expect(t.acessoTexto).toBe('Liberado até 10/01/2027. Depois, bloqueado');
    expect(t.acessoBloqueia).toBe(false);
    expect(t.botao).toBe('Cancelar assinatura');
  });

  it('SemEstorno sem prazo (renovação ou conta antiga): "Esta assinatura não tem estorno."', () => {
    expect(textosDoCancelamento(previa({ caso: 'SemEstorno', acessoAte: '2027-01-10' })).abertura).toBe('Esta assinatura não tem estorno.');
  });

  it('EmAtraso: cita a fatura vencida e bloqueia na hora', () => {
    const t = textosDoCancelamento(previa({ caso: 'EmAtraso', vencidaEm: '2026-11-20' }));

    expect(t.abertura).toBe('A fatura de 20/11/2026 está vencida.');
    expect(t.itemTexto).toBe('A fatura vencida é cancelada e não é cobrada');
    expect(t.acessoBloqueia).toBe(true);
    expect(textosDoCancelamento(previa({ caso: 'EmAtraso' })).abertura).toBe('Há uma fatura vencida.');
  });

  it('formata data sem mudar de dia por causa do fuso, e valor em reais', () => {
    expect(dataBr('2026-12-01')).toBe('01/12/2026');
    expect(dataBr('2026-12-01T23:59:00-03:00')).toBe('01/12/2026');
    expect(dataBr(null)).toBe('');
    expect(limpo(brl(1234.5))).toBe('R$ 1.234,50');
  });
});

describe('coluna Situação das faturas (SPEC-070 D3)', () => {
  it('estorno vence o status', () => {
    expect(situacaoDaFatura({ status: 'CONFIRMED', estorno: 'Concluido' })).toBe('Estornada');
    expect(situacaoDaFatura({ status: 'REFUNDED', estorno: null })).toBe('Estornada');
  });

  it('em andamento e pendente aparecem como um texto só, "Estorno em andamento"', () => {
    expect(situacaoDaFatura({ status: 'CONFIRMED', estorno: 'EmAndamento' })).toBe('Estorno em andamento');
    expect(situacaoDaFatura({ status: 'CONFIRMED', estorno: 'Pendente' })).toBe('Estorno em andamento');
    expect(situacaoDaFatura({ status: 'REFUND_IN_PROGRESS', estorno: null })).toBe('Estorno em andamento');
  });

  it('os demais seguem como antes', () => {
    expect(situacaoDaFatura({ status: 'PENDING' })).toBe('Aguardando pagamento');
    expect(situacaoDaFatura({ status: 'RECEIVED', estorno: null })).toBe('Paga');
    expect(situacaoDaFatura({ status: 'OVERDUE' })).toBe('Vencida');
    expect(situacaoDaFatura({ status: 'DELETED' })).toBe('Cancelada');
    expect(situacaoDaFatura({ status: 'OUTRO' })).toBe('OUTRO');
  });
});
