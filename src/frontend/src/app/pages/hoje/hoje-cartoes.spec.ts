import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { API_BASE_URL } from '../../core/api-base-url';
import { AssistentesClient } from '../../core/assistentes.client';
import { AuthService } from '../../core/auth.service';
import { NegocioClient } from '../../core/negocio.client';
import { ToastService } from '../../core/toast.service';
import { Hoje, HojePage } from './hoje.page';

describe('HojePage: cartões que abrem a lista filtrada (SPEC-074)', () => {
  const base = {
    hoje: '2026-11-28',
    tarefasHoje: 1,
    tarefasAtrasadas: 2,
    tarefasSemana: 2,
    cobrancas: [],
    respostasConvidados: { pendentes: 42, sim: 10, nao: 3 },
    pagamentosSemana: 2,
    valorPagamentosSemana: 3500,
    ateSeteDias: '2026-12-05',
    pagamentosFornecedores: {
      de: '2026-11-28',
      ate: '2026-12-05',
      quantidade: 2,
      total: 3500,
      parcelas: [
        { eventoId: 'e1', evento: 'Casamento Ana e Bia', servico: 'Buffet', fornecedor: 'Buffet X', parcela: 'Parcela 2', vencimento: '2026-12-01', valor: 2000 },
        { eventoId: 'e2', evento: 'Debut Carol', servico: 'Decoração', fornecedor: 'Flores Y', parcela: 'Parcela 1', vencimento: '2026-12-05', valor: 1500 },
      ],
    },
    proximoEvento: null,
    carteira: [],
    funil: [],
    configuracao: { temPerfil: true, temPix: true, temContrato: true },
    retornosFunil: [],
  } as unknown as Hoje;

  function montar(dados: Hoje, financeiro = true) {
    TestBed.configureTestingModule({
      imports: [HojePage],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        provideNoopAnimations(),
        { provide: API_BASE_URL, useValue: 'http://api.teste' },
        { provide: AuthService, useValue: { podeVerFinanceiro: () => financeiro } },
        { provide: AssistentesClient, useValue: { nomes: () => of([]) } },
        { provide: NegocioClient, useValue: {} },
        { provide: ToastService, useValue: { erro: vi.fn(), sucesso: vi.fn() } },
        { provide: ActivatedRoute, useValue: { snapshot: { fragment: null, queryParamMap: convertToParamMap({}) } } },
      ],
    });
    const fixture = TestBed.createComponent(HojePage);
    fixture.detectChanges();
    TestBed.inject(HttpTestingController).expectOne('http://api.teste/api/v1/hoje').flush(dados);
    fixture.detectChanges();
    return { fixture, raiz: fixture.nativeElement as HTMLElement };
  }

  const texto = (el: Element) => (el.textContent ?? '').replace(/\s+/g, ' ').trim();
  const cartao = (raiz: HTMLElement, titulo: string) =>
    Array.from(raiz.querySelectorAll('a')).find((a) => texto(a).includes(titulo)) as HTMLAnchorElement;

  it('cada cartão de tarefa leva ao período certo da lista (critério 2)', () => {
    const { raiz } = montar(base);

    expect(cartao(raiz, 'Tarefas para hoje').getAttribute('href')).toBe('/tarefas?periodo=hoje');
    expect(cartao(raiz, 'Tarefas atrasadas').getAttribute('href')).toBe('/tarefas?periodo=atrasadas');
    expect(cartao(raiz, 'Tarefas dos próximos 7 dias').getAttribute('href')).toBe('/tarefas?periodo=7-dias');
  });

  it('o cartão de 7 dias mostra a janela por escrito, com a data vinda da API, e nada fala em "semana" (critério 6)', () => {
    const { raiz } = montar(base);

    expect(texto(cartao(raiz, 'Tarefas dos próximos 7 dias'))).toContain('até sáb., 05/12');
    expect(texto(raiz)).not.toMatch(/semana/i);
  });

  it('o cartão de respostas abre a lista de eventos em andamento com convidados sem resposta (critério 9)', () => {
    const { raiz } = montar(base);

    expect(cartao(raiz, 'Respostas de convidados').getAttribute('href')).toBe('/eventos?situacao=EmAndamento&respostas=pendentes');
    expect(texto(cartao(raiz, 'Respostas de convidados'))).toContain('42');
  });

  it('o cartão de pagamentos mostra o valor e a janela; o número bate com as linhas do bloco (critério 10)', () => {
    const { raiz } = montar(base);

    const cartaoPagar = cartao(raiz, 'Pagar a fornecedores');
    expect(texto(cartaoPagar)).toContain('2');
    expect(texto(cartaoPagar)).toContain('3.500,00 até sáb., 05/12');
    expect(cartaoPagar.getAttribute('href')).toBe('/hoje#pagar-fornecedores');

    const bloco = raiz.querySelector('#pagar-fornecedores') as HTMLElement;
    const linhas = Array.from(bloco.querySelectorAll('tbody tr')).map((tr) => texto(tr));
    expect(linhas).toHaveLength(base.pagamentosFornecedores!.parcelas.length + 1);
    expect(linhas[0]).toContain('Casamento Ana e Bia');
    expect(linhas[0]).toContain('Buffet X · Buffet');
    expect(linhas[0]).toContain('ter., 01/12');
    expect(linhas[0]).toContain('Parcela 2');
    expect(linhas.at(-1)).toContain('Total · 2 parcelas');
    expect(linhas.at(-1)).toContain('3.500,00');
    expect(bloco.querySelector('a[href="/eventos/e1/dinheiro"]')).not.toBeNull();
  });

  it('sem financeiro a API manda null: some o cartão e o bloco, sem lista vazia', () => {
    const { raiz } = montar({ ...base, pagamentosFornecedores: null }, false);

    expect(texto(raiz)).not.toContain('Pagar a fornecedores');
    expect(raiz.querySelector('#pagar-fornecedores')).toBeNull();
  });

  it('sem pagamento nos 7 dias: o bloco existe e diz que não há, com a janela', () => {
    const vazio = { ...base.pagamentosFornecedores!, quantidade: 0, total: 0, parcelas: [] };
    const { raiz } = montar({ ...base, pagamentosSemana: 0, valorPagamentosSemana: 0, pagamentosFornecedores: vazio });

    const bloco = raiz.querySelector('#pagar-fornecedores')!;
    expect(texto(bloco)).toContain('Nenhum pagamento a fornecedor');
    expect(texto(bloco)).toContain('Considera de hoje até sáb., 05/12.');
  });

  it('o cartão de pagamentos rola até o bloco e põe o foco no título dele', () => {
    const { raiz } = montar(base);
    const bloco = raiz.querySelector('#pagar-fornecedores') as HTMLElement;
    const rolar = vi.fn();
    bloco.scrollIntoView = rolar;

    cartao(raiz, 'Pagar a fornecedores').click();

    expect(rolar).toHaveBeenCalledTimes(1);
    expect(document.activeElement).toBe(bloco.querySelector('mat-card-title'));
    expect(bloco.querySelector('mat-card-title')?.getAttribute('tabindex')).toBe('-1');
  });
});
