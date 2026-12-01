import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { afterEach, describe, expect, it } from 'vitest';
import { ContaAssinatura, EstornoAdmin, PlanosClient } from '../../core/planos.client';
import { ContaAdminPage } from './conta-admin.page';

const conta = (extra: Partial<ContaAssinatura> = {}): ContaAssinatura => ({
  contaId: 'c1',
  situacao: 'Bloqueada',
  planoId: 'p1',
  plano: 'Pro',
  valorDoPlano: 149,
  valorCobrado: 149,
  valorPersonalizado: null,
  descontoPercentual: null,
  descontoValor: null,
  descontoAte: null,
  trialTerminaEm: '2026-12-10T00:00:00-03:00',
  proximoVencimento: null,
  assinada: false,
  historico: [],
  estornos: [],
  ...extra,
});

const estorno = (extra: Partial<EstornoAdmin>): EstornoAdmin => ({
  origem: 'Mensal',
  valor: 149,
  situacao: 'Concluido',
  solicitadoEm: '2026-12-01T13:00:00-03:00',
  concluidoEm: null,
  tentativas: 0,
  erro: null,
  cobrancaAsaasId: 'pay_123',
  ...extra,
});

describe('ContaAdminPage: bloco Estornos (SPEC-070 D5)', () => {
  function montar(dados: ContaAssinatura): HTMLElement {
    TestBed.configureTestingModule({
      imports: [ContaAdminPage],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: { get: () => 'c1' } } } },
        { provide: PlanosClient, useValue: { listar: () => of([]), conta: () => of(dados) } },
      ],
    });
    const fixture = TestBed.createComponent(ContaAdminPage);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }
  const texto = (raiz: HTMLElement) => (raiz.textContent ?? '').replace(/\s+/g, ' ');
  const titulos = (raiz: HTMLElement) => Array.from(raiz.querySelectorAll('h3')).map((h) => h.textContent?.trim());

  afterEach(() => TestBed.resetTestingModule());

  it('sem estornos o bloco não aparece', () => {
    expect(titulos(montar(conta()))).not.toContain('Estornos');
    TestBed.resetTestingModule();
    expect(titulos(montar(conta({ estornos: null })))).not.toContain('Estornos');
  });

  it('mostra pedido, cobrança com o id do Asaas, valor, situação, tentativas e erro, entre os ajustes e o histórico', () => {
    const raiz = montar(conta({ estornos: [estorno({ origem: 'Upgrade', valor: 30, situacao: 'Pendente', tentativas: 3, erro: 'Saldo insuficiente' })] }));

    expect(titulos(raiz)).toEqual(['Estornos', 'Histórico']);
    const linha = texto(raiz.querySelector('tbody tr') as HTMLElement);
    expect(linha).toContain('01/12/2026 13:00');
    expect(linha).toContain('Upgrade');
    expect(linha).toContain('pay_123');
    expect(linha).toMatch(/30[.,]00/);
    expect(linha).toContain('Tentando de novo');
    expect(linha).toContain('3 de 10');
    expect(linha).toContain('Saldo insuficiente');
    expect(raiz.querySelector('[role="status"]')).toBeNull();
  });

  it('as quatro situações têm etiqueta própria', () => {
    const raiz = montar(
      conta({
        estornos: [
          estorno({ situacao: 'Concluido', cobrancaAsaasId: 'a' }),
          estorno({ situacao: 'EmAndamento', cobrancaAsaasId: 'b' }),
          estorno({ situacao: 'Pendente', cobrancaAsaasId: 'c', tentativas: 1 }),
          estorno({ situacao: 'NaoConcluido', cobrancaAsaasId: 'd', tentativas: 10 }),
        ],
      }),
    );

    const etiquetas = Array.from(raiz.querySelectorAll('tbody tr td:nth-child(4) span')).map((s) => s.textContent?.trim());
    expect(etiquetas).toEqual(['Estornada', 'Em andamento no Asaas', 'Tentando de novo', 'Não concluído']);
    expect(raiz.querySelector('tbody tr:nth-child(4) td:nth-child(4) span')?.className).toContain('bg-light-error');
  });

  it('estorno não concluído: alerta com o caminho para o painel do Asaas', () => {
    const raiz = montar(conta({ estornos: [estorno({ situacao: 'NaoConcluido', tentativas: 10, erro: 'Sem saldo' })] }));

    expect(raiz.querySelector('[role="status"]')?.textContent).toContain('Estorno não concluído depois de 10 tentativas. Faça o estorno pelo painel do Asaas.');
    expect(texto(raiz)).toContain('10 de 10');
  });

  it('sem erro, a coluna mostra "—"', () => {
    const raiz = montar(conta({ estornos: [estorno({ erro: null })] }));

    expect(texto(raiz.querySelector('tbody tr td:last-child') as HTMLElement).trim()).toBe('—');
  });

  it('histórico: o registro "Estorno" mostra o valor estornado e o detalhe, não "valor anterior → valor novo"', () => {
    const raiz = montar(
      conta({
        historico: [
          { tipo: 'Estorno', planoAnterior: 'Pro', planoNovo: 'Pro', valorAnterior: null, valorNovo: 179, detalhe: '2 cobranças · prazo até 17/12/2026', motivo: 'Arrependimento (CDC art. 49)', feitoPor: 'dono@x.com', feitoEm: '2026-12-10T10:00:00-03:00' },
          { tipo: 'Valor', planoAnterior: 'Pro', planoNovo: 'Pro', valorAnterior: 149, valorNovo: 99, detalhe: null, motivo: 'Ajuste', feitoPor: 'admin', feitoEm: '2026-12-09T10:00:00-03:00' },
        ],
      }),
    );

    const itens = Array.from(raiz.querySelectorAll('li')).map((li) => texto(li));
    expect(itens[0]).toMatch(/179[.,]00 estornado/);
    expect(itens[0]).toContain('2 cobranças · prazo até 17/12/2026');
    expect(itens[0]).toContain('Motivo: Arrependimento (CDC art. 49)');
    expect(itens[0]).not.toContain('→');
    expect(itens[1]).toMatch(/149[.,]00 → R\$99[.,]00/);
  });
});
