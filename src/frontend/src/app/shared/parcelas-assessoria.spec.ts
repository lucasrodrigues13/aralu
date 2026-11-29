import { calcularParcelas, parcelasDepoisDoEvento, somarDiasIsoAssessoria, somarMesesIso } from './parcelas-assessoria';

describe('prévia das parcelas da cobrança (SPEC-071 §5.1)', () => {
  const base = { quantidade: 1, primeiraParcela: '2027-03-10', comEntrada: false, baseEntrada: 'Valor' as const, valorEntrada: null, dataEntrada: null };

  it('exemplo do card: R$ 10.000,00, entrada de 30% hoje e 1 parcela de R$ 7.000,00 em 10 dias antes do evento', () => {
    const parcelas = calcularParcelas(10000, { ...base, comEntrada: true, baseEntrada: 'Porcentagem', valorEntrada: 30, dataEntrada: '2026-11-28' });

    expect(parcelas).toEqual([
      { numero: 0, vencimento: '2026-11-28', valor: 3000, entrada: true },
      { numero: 1, vencimento: '2027-03-10', valor: 7000, entrada: false },
    ]);
  });

  it('à vista: uma parcela com o valor todo (critério 1)', () => {
    expect(calcularParcelas(10000, base)).toEqual([{ numero: 1, vencimento: '2027-03-10', valor: 10000, entrada: false }]);
  });

  it('entrada em valor', () => {
    const parcelas = calcularParcelas(1000, { ...base, quantidade: 2, comEntrada: true, valorEntrada: 400, dataEntrada: '2026-12-01' });
    expect(parcelas!.map((p) => p.valor)).toEqual([400, 300, 300]);
  });

  it('a sobra dos centavos vai para a última parcela', () => {
    const parcelas = calcularParcelas(100, { ...base, quantidade: 3 });
    expect(parcelas!.map((p) => p.valor)).toEqual([33.33, 33.33, 33.34]);
    expect(parcelas!.reduce((soma, p) => soma + Math.round(p.valor * 100), 0)).toBe(10000);
  });

  it('porcentagem arredonda a entrada em centavos, meio para longe do zero', () => {
    // 10,01 × 50% = 5,005 → 5,01 (e o resto, 5,00).
    const parcelas = calcularParcelas(10.01, { ...base, comEntrada: true, baseEntrada: 'Porcentagem', valorEntrada: 50, dataEntrada: '2026-11-28' });
    expect(parcelas!.map((p) => p.valor)).toEqual([5.01, 5]);
  });

  it('vencimentos mensais a partir da primeira, presos ao fim do mês', () => {
    const parcelas = calcularParcelas(300, { ...base, quantidade: 3, primeiraParcela: '2027-01-31' });
    expect(parcelas!.map((p) => p.vencimento)).toEqual(['2027-01-31', '2027-02-28', '2027-03-31']);
  });

  it.each([
    ['sem valor', null, base],
    ['valor zero', 0, base],
    ['0 parcelas', 100, { ...base, quantidade: 0 }],
    ['121 parcelas', 100, { ...base, quantidade: 121 }],
    ['sem primeira parcela', 100, { ...base, primeiraParcela: '' }],
    ['entrada sem data', 100, { ...base, comEntrada: true, valorEntrada: 10, dataEntrada: null }],
    ['entrada zero', 100, { ...base, comEntrada: true, valorEntrada: 0, dataEntrada: '2026-11-28' }],
    ['entrada igual ao total', 100, { ...base, comEntrada: true, valorEntrada: 100, dataEntrada: '2026-11-28' }],
    ['entrada maior que o total', 100, { ...base, comEntrada: true, valorEntrada: 150, dataEntrada: '2026-11-28' }],
    ['100% de entrada', 100, { ...base, comEntrada: true, baseEntrada: 'Porcentagem' as const, valorEntrada: 100, dataEntrada: '2026-11-28' }],
  ])('não fecha (%s): sem prévia, como o servidor recusa', (_nome, total, pedido) => {
    expect(calcularParcelas(total as number | null, pedido)).toBeNull();
  });

  it('conta as parcelas que vencem depois do evento (a entrada não conta)', () => {
    const parcelas = calcularParcelas(300, { ...base, quantidade: 3, primeiraParcela: '2027-01-10', comEntrada: true, valorEntrada: 30, dataEntrada: '2028-01-01' })!;
    expect(parcelasDepoisDoEvento(parcelas, '2027-02-15')).toBe(1);
    expect(parcelasDepoisDoEvento(parcelas, null)).toBe(0);
  });

  it('soma meses e dias de calendário', () => {
    expect(somarMesesIso('2026-12-15', 2)).toBe('2027-02-15');
    expect(somarDiasIsoAssessoria('2027-03-01', -10)).toBe('2027-02-19');
    expect(somarDiasIsoAssessoria('2027-01-05', -10)).toBe('2026-12-26');
  });
});
