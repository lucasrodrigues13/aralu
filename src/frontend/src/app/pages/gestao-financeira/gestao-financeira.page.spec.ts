import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, Router } from '@angular/router';
import { of } from 'rxjs';
import { ContratoFunil, NegocioClient } from '../../core/negocio.client';
import { ToastService } from '../../core/toast.service';
import { filtroDaUrl, GestaoFinanceiraPage, parcelasACobrar, parcelasAtrasadas, parcelasDoMes, situacaoFinanceira } from './gestao-financeira.page';

function comParcelas(nome: string, parcelas: { id: string; vencimento: string; saldo: number; situacao: string }[]): ContratoFunil {
  return { oportunidadeNome: nome, parcelas } as unknown as ContratoFunil;
}

describe('parcelas do mês e atrasadas (SPEC-044)', () => {
  const contratos = [
    comParcelas('Ana', [
      { id: 'a1', vencimento: '2026-11-25', saldo: 100, situacao: 'AReceber' },
      { id: 'a2', vencimento: '2026-12-05', saldo: 200, situacao: 'AReceber' },
      { id: 'a3', vencimento: '2026-11-10', saldo: 50, situacao: 'Atrasada' },
      { id: 'a4', vencimento: '2026-11-28', saldo: 0, situacao: 'Recebida' },
    ]),
    comParcelas('Bia', [{ id: 'b1', vencimento: '2026-09-01', saldo: 300, situacao: 'Atrasada' }]),
  ];

  it('do mês: só com saldo, no mês e ainda não atrasada', () => {
    expect(parcelasDoMes(contratos, '2026-11-21').map((item) => item.parcela.id)).toEqual(['a1']);
  });

  it('atrasadas: de qualquer mês, da mais antiga para a mais nova', () => {
    expect(parcelasAtrasadas(contratos).map((item) => item.parcela.id)).toEqual(['b1', 'a3']);
  });

  it('a cobrar: atrasadas e as que vencem em até 7 dias, com saldo, pela data', () => {
    expect(parcelasACobrar(contratos, '2026-11-21').map((item) => item.parcela.id)).toEqual(['b1', 'a3', 'a1']);
    // A semana atravessa o mês: 28/11 + 7 = 05/12.
    expect(parcelasACobrar(contratos, '2026-11-28').map((item) => item.parcela.id)).toEqual(['b1', 'a3', 'a1', 'a2']);
  });
});

describe('filtro da Gestão Financeira pela URL', () => {
  it('aceita o filtro sem diferenciar maiúsculas', () => {
    expect(filtroDaUrl('cobrancas')).toBe('Cobrancas');
    expect(filtroDaUrl('ATRASADOS')).toBe('Atrasados');
  });

  it('valor ausente ou desconhecido mostra todos', () => {
    expect(filtroDaUrl(null)).toBe('');
    expect(filtroDaUrl('qualquer')).toBe('');
  });
});

function contrato(parcelas: { situacao: string }[], saldo: number): ContratoFunil {
  return { parcelas, saldo } as unknown as ContratoFunil;
}

describe('situacaoFinanceira (SPEC-041)', () => {
  it('contrato sem parcelas', () => {
    expect(situacaoFinanceira(contrato([], 0))).toBe('SemParcelas');
  });

  it('parcela atrasada vence sobre o saldo em aberto', () => {
    expect(situacaoFinanceira(contrato([{ situacao: 'Recebida' }, { situacao: 'Atrasada' }], 500))).toBe('Atrasados');
  });

  it('com saldo e nada atrasado, está em aberto', () => {
    expect(situacaoFinanceira(contrato([{ situacao: 'Parcial' }, { situacao: 'AReceber' }], 500))).toBe('EmAberto');
  });

  it('sem saldo, está quitado', () => {
    expect(situacaoFinanceira(contrato([{ situacao: 'Recebida' }], 0))).toBe('Quitados');
  });
});

describe('GestaoFinanceiraPage: Nova cobrança (SPEC-071)', () => {
  const lancado = {
    id: 'k1', oportunidadeNome: 'Ana Souza', situacao: 'EmAndamento', criadoEm: '2026-11-28T10:00:00', parcelas: [], valorTotal: 10000, recebido: 0, saldo: 10000, lancado: true, assinadoEm: null,
  } as unknown as ContratoFunil;
  const doFunil = { ...lancado, id: 'k2', oportunidadeNome: 'Bia Lima', lancado: false } as unknown as ContratoFunil;

  function montar(consulta: Record<string, string>, contratos: ContratoFunil[]) {
    const abrir = vi.fn(() => ({ afterClosed: () => of(false) }));
    const navegar = vi.fn().mockResolvedValue(true);
    TestBed.configureTestingModule({
      imports: [GestaoFinanceiraPage],
      providers: [
        provideNoopAnimations(),
        { provide: NegocioClient, useValue: { contratosFunil: () => of(contratos) } },
        { provide: MatDialog, useValue: { open: abrir } },
        { provide: Router, useValue: { navigate: navegar } },
        { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap(consulta) } } },
        { provide: ToastService, useValue: { erro: vi.fn(), sucesso: vi.fn() } },
      ],
    });
    const fixture = TestBed.createComponent(GestaoFinanceiraPage);
    fixture.detectChanges();
    return { fixture, raiz: fixture.nativeElement as HTMLElement, abrir, navegar };
  }

  const texto = (el: HTMLElement) => (el.textContent ?? '').replace(/\s+/g, ' ');

  it('tem o botão Nova cobrança e o subtítulo que separa a Gestão Financeira do Financeiro do evento', () => {
    const { raiz } = montar({}, [doFunil]);

    expect(Array.from(raiz.querySelectorAll('button')).some((b) => texto(b).includes('Nova cobrança'))).toBe(true);
    expect(texto(raiz)).toContain('O que seus clientes pagam à assessoria. Pagamentos a fornecedores ficam na aba Financeiro de cada evento.');
  });

  it('o botão abre o diálogo com as cobranças da lista', () => {
    const { raiz, abrir } = montar({}, [doFunil]);

    (Array.from(raiz.querySelectorAll('button')).find((b) => texto(b).includes('Nova cobrança')) as HTMLButtonElement).click();

    expect(abrir).toHaveBeenCalledTimes(1);
    expect((abrir.mock.calls[0] as unknown[])[1]).toMatchObject({ data: { contratos: [doFunil], eventoId: null } });
  });

  it('?nova=1&evento=<id> abre o diálogo com o evento escolhido e limpa a URL (critério 10)', () => {
    const { abrir, navegar } = montar({ nova: '1', evento: 'e1' }, [doFunil]);

    expect(abrir).toHaveBeenCalledTimes(1);
    expect((abrir.mock.calls[0] as unknown[])[1]).toMatchObject({ data: { eventoId: 'e1' } });
    expect(navegar).toHaveBeenCalledWith([], expect.objectContaining({ queryParams: { nova: null, evento: null }, replaceUrl: true }));
  });

  it('sem ?nova=1 não abre nada sozinho', () => {
    const { abrir } = montar({ evento: 'e1' }, [doFunil]);

    expect(abrir).not.toHaveBeenCalled();
  });

  it('marca a cobrança lançada aqui, e só ela', () => {
    const { raiz } = montar({}, [lancado, doFunil]);
    const linhas = Array.from(raiz.querySelectorAll('tbody tr')).map((tr) => texto(tr as HTMLElement));

    expect(linhas.find((l) => l.includes('Ana Souza'))).toContain('Lançado aqui em');
    expect(linhas.find((l) => l.includes('Bia Lima'))).not.toContain('Lançado aqui');
  });

  it('sem nenhuma cobrança: o estado vazio leva ao botão', () => {
    const { raiz } = montar({}, []);

    expect(texto(raiz)).toContain('Nenhuma cobrança ainda');
    expect(texto(raiz)).toContain('Fechou um cliente fora do funil? Use Nova cobrança para lançar o valor e as parcelas.');
  });

  it('busca sem resultado: "Nada encontrado", não "Nenhuma cobrança ainda"', () => {
    const { fixture, raiz } = montar({}, [doFunil]);
    const busca = raiz.querySelector('input[aria-label="Buscar"]') as HTMLInputElement;

    busca.value = 'zzz';
    busca.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    expect(texto(raiz)).toContain('Nada encontrado');
    expect(texto(raiz)).not.toContain('Nenhuma cobrança ainda');
  });
});
