import { hojeEmBrasilia, somarDiasIso } from './data';
import { atalhoDoPrazo, dataDoAtalho, tipoDoAtalho } from './prazo-atalho';

describe('hoje em Brasília (SPEC-075 critério 10)', () => {
  it('às 22h30 de 28/11 em Brasília, ainda é 28/11 (01h30 de 29/11 em UTC)', () => {
    const agora = new Date('2026-11-29T01:30:00Z');
    expect(hojeEmBrasilia(agora)).toBe('2026-11-28');
    expect(dataDoAtalho('hoje', hojeEmBrasilia(agora))).toBe('2026-11-28');
    expect(dataDoAtalho('amanha', hojeEmBrasilia(agora))).toBe('2026-11-29');
  });

  it('passou da meia-noite em Brasília: vira o dia', () => {
    expect(hojeEmBrasilia(new Date('2026-11-29T03:00:00Z'))).toBe('2026-11-29');
    expect(hojeEmBrasilia(new Date('2026-11-29T02:59:59Z'))).toBe('2026-11-28');
  });

  it('soma dias na virada de mês e de ano', () => {
    expect(somarDiasIso('2026-11-30', 1)).toBe('2026-12-01');
    expect(somarDiasIso('2026-12-31', 1)).toBe('2027-01-01');
    expect(somarDiasIso('2028-02-28', 1)).toBe('2028-02-29');
  });
});

describe('atalhos do prazo', () => {
  const hoje = '2026-11-28';

  it('marca o atalho certo ao abrir uma tarefa', () => {
    expect(atalhoDoPrazo('semPrazo', null, hoje)).toBe('semPrazo');
    expect(atalhoDoPrazo('relativo', null, hoje)).toBe('relativo');
    expect(atalhoDoPrazo('dataExata', '2026-11-28', hoje)).toBe('hoje');
    expect(atalhoDoPrazo('dataExata', '2026-11-29T00:00:00', hoje)).toBe('amanha');
    expect(atalhoDoPrazo('dataExata', '2026-12-10', hoje)).toBe('outraData');
  });

  it('cada atalho usa o tipo de prazo do formulário; Hoje e Amanhã são data exata', () => {
    expect(tipoDoAtalho('hoje')).toBe('dataExata');
    expect(tipoDoAtalho('amanha')).toBe('dataExata');
    expect(tipoDoAtalho('outraData')).toBe('dataExata');
    expect(tipoDoAtalho('relativo')).toBe('relativo');
    expect(tipoDoAtalho('semPrazo')).toBe('semPrazo');
    expect(dataDoAtalho('outraData', hoje)).toBeNull();
  });
});
