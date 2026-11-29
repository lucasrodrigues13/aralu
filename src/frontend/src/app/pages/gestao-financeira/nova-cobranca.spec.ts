import { filtrarPorNome, FormularioCobranca, montarPedidoCobranca, sugerirPrimeiraParcela } from './nova-cobranca';

describe('nova cobrança: auxiliares (SPEC-071)', () => {
  const base: FormularioCobranca = {
    clienteId: 'c1',
    clienteNome: '',
    clienteWhatsApp: '',
    eventoId: null,
    valorTotal: 10000,
    quantidade: 1,
    primeira: new Date(2027, 2, 10),
    comEntrada: false,
    baseEntrada: 'Valor',
    valorEntrada: null,
    dataEntrada: null,
  };

  it('cliente da conta: manda só o clienteId, nunca o cliente novo', () => {
    const pedido = montarPedidoCobranca({ ...base, clienteNome: 'Digitado antes', clienteWhatsApp: '(11) 98888-7777' }, false);

    expect(pedido.clienteId).toBe('c1');
    expect(pedido.clienteNovo).toBeNull();
  });

  it('cliente novo: manda nome e WhatsApp, nunca o clienteId', () => {
    const pedido = montarPedidoCobranca({ ...base, clienteNome: '  Ana Souza  ', clienteWhatsApp: '(11) 98888-7777' }, true);

    expect(pedido.clienteId).toBeNull();
    expect(pedido.clienteNovo).toEqual({ nome: 'Ana Souza', whatsApp: '(11) 98888-7777' });
  });

  it('à vista: parcelamento sem entrada (campos de entrada nulos mesmo se preenchidos antes)', () => {
    const pedido = montarPedidoCobranca({ ...base, valorEntrada: 30, dataEntrada: new Date(2026, 10, 28) }, false);

    expect(pedido.valorTotal).toBe(10000);
    expect(pedido.parcelamento).toEqual({
      quantidadeParcelas: 1,
      primeiraParcela: '2027-03-10',
      comEntrada: false,
      baseEntrada: null,
      valorEntrada: null,
      dataEntrada: null,
    });
  });

  it('exemplo do card: entrada de 30% hoje e o saldo em uma parcela', () => {
    const pedido = montarPedidoCobranca(
      { ...base, eventoId: 'e1', comEntrada: true, baseEntrada: 'Porcentagem', valorEntrada: 30, dataEntrada: new Date(2026, 10, 28) },
      false,
    );

    expect(pedido.eventoId).toBe('e1');
    expect(pedido.parcelamento).toMatchObject({ comEntrada: true, baseEntrada: 'Porcentagem', valorEntrada: 30, dataEntrada: '2026-11-28' });
  });

  it('busca por nome sem diferenciar maiúsculas nem acento, com limite', () => {
    const itens = [{ nome: 'Ana Souza' }, { nome: 'Álvaro Lima' }, { nome: 'Bruno' }];

    expect(filtrarPorNome(itens, 'alvaro')).toEqual([{ nome: 'Álvaro Lima' }]);
    expect(filtrarPorNome(itens, 'ANA')).toEqual([{ nome: 'Ana Souza' }]);
    expect(filtrarPorNome(itens, '', 2)).toHaveLength(2);
    expect(filtrarPorNome(itens, 'zzz')).toEqual([]);
  });

  it('sugere a 1ª parcela 10 dias antes do evento; data já passada ou sem data não sugere', () => {
    expect(sugerirPrimeiraParcela('2027-03-20', '2026-11-29')).toBe('2027-03-10');
    expect(sugerirPrimeiraParcela('2027-03-05', '2026-11-29')).toBe('2027-02-23');
    expect(sugerirPrimeiraParcela('2026-12-05', '2026-11-29')).toBeNull();
    expect(sugerirPrimeiraParcela(null, '2026-11-29')).toBeNull();
  });
});
