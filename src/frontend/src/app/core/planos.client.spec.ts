import { valorComDesconto } from './planos.client';

/** Prévia do desconto no Admin: tem de bater com a regra do servidor (Assinatura.ValorCobrado). */
describe('valorComDesconto', () => {
  it('desconto em R$ subtrai do valor do plano', () => {
    expect(valorComDesconto(179, 'valor', 79)).toBe(100);
    expect(valorComDesconto(179, 'valor', '79.5')).toBe(99.5);
  });

  it('desconto em % arredonda em centavos', () => {
    expect(valorComDesconto(179, 'percentual', 30)).toBe(125.3);
    expect(valorComDesconto(179, 'percentual', 100)).toBe(0);
  });

  it('nunca fica negativo', () => {
    expect(valorComDesconto(179, 'valor', 250)).toBe(0);
  });

  it('sem desconto preenchido não mostra prévia', () => {
    expect(valorComDesconto(179, 'valor', null)).toBeNull();
    expect(valorComDesconto(179, 'valor', '')).toBeNull();
    expect(valorComDesconto(179, 'percentual', 0)).toBeNull();
  });
});
