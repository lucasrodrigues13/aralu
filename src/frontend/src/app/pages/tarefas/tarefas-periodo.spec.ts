import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { provideNativeDateAdapter } from '@angular/material/core';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, Router } from '@angular/router';
import { of } from 'rxjs';
import { AssistentesClient } from '../../core/assistentes.client';
import { AuthService } from '../../core/auth.service';
import { HttpErrorResponse } from '@angular/common/http';
import { throwError } from 'rxjs';
import { NegocioClient, PagamentosFornecedoresAtrasados, Tarefa } from '../../core/negocio.client';
import { ToastService } from '../../core/toast.service';
import { formatarDiaCurto } from '../../shared/data';
import { periodoDaUrl, textoVazio, TarefasPage } from './tarefas.page';

const texto = (el: Element) => (el.textContent ?? '').replace(/\s+/g, ' ').trim();

describe('períodos da lista de tarefas (SPEC-074 §5.4)', () => {
  describe('periodoDaUrl', () => {
    it.each([
      ['hoje', null, 'hoje'],
      ['7-dias', null, '7-dias'],
      ['atrasadas', null, 'atrasadas'],
      ['HOJE', null, 'hoje'],
      [null, null, 'todas'],
    ])('?periodo=%s e ?filtro=%s abre em %s', (periodo, filtro, esperado) => {
      expect(periodoDaUrl(periodo, filtro)).toBe(esperado);
    });

    it('o endereço antigo ?filtro=atrasadas continua valendo e abre em Atrasadas (critério 8)', () => {
      expect(periodoDaUrl(null, 'atrasadas')).toBe('atrasadas');
    });

    it('valor desconhecido abre em Todas, sem erro', () => {
      expect(periodoDaUrl('semana', null)).toBe('todas');
      expect(periodoDaUrl('', null)).toBe('todas');
    });

    it('o período novo vence o endereço antigo', () => {
      expect(periodoDaUrl('hoje', 'atrasadas')).toBe('hoje');
    });
  });

  describe('textoVazio', () => {
    it('sem tarefa no período, o texto diz o período', () => {
      expect(textoVazio('atrasadas', true, 'sáb., 05/12')).toEqual({ titulo: 'Nenhuma tarefa neste período', texto: 'Nenhuma tarefa atrasada nos eventos em andamento.' });
      expect(textoVazio('hoje', true, 'sáb., 05/12').texto).toBe('Nada vence hoje nos eventos em andamento.');
      expect(textoVazio('7-dias', true, 'sáb., 05/12').texto).toBe('Nada vence até sáb., 05/12 nos eventos em andamento.');
    });

    it('em Todas sem nenhuma tarefa: "Nenhuma tarefa ainda"', () => {
      expect(textoVazio('todas', true, 'sáb., 05/12')).toEqual({ titulo: 'Nenhuma tarefa ainda' });
    });

    it('com tarefas mas nada depois dos filtros: "Nada encontrado"', () => {
      expect(textoVazio('hoje', false, 'sáb., 05/12')).toEqual({ titulo: 'Nada encontrado', texto: 'Mude a busca ou os filtros.' });
    });
  });

  it('formata o dia curto da marca ("sáb., 05/12")', () => {
    expect(formatarDiaCurto('2026-12-05')).toBe('sáb., 05/12');
    expect(formatarDiaCurto('2026-12-01')).toBe('ter., 01/12');
    expect(formatarDiaCurto(null)).toBe('');
  });
});

describe('TarefasPage: atalhos de período e quadro por dia (SPEC-074)', () => {
  const tarefa = (parcial: Partial<Tarefa> & Pick<Tarefa, 'id' | 'titulo'>) =>
    ({
      eventoId: 'e1', evento: 'Casamento Ana e Bia', descricao: null, prazoRelativo: null, prazo: '2026-11-28', situacao: 'Pendente',
      responsaveis: [], checklist: [], comentarios: [], anexos: [], tags: [], atrasada: false, eventoEmAndamento: true, ...parcial,
    }) as unknown as Tarefa;

  const tarefasDaApi = vi.fn();
  const pagamentosDaApi = vi.fn();
  const erroDoToast = vi.fn();
  const navegar = vi.fn();

  function montar(consulta: Record<string, string>, lista: Tarefa[], pagamentos: unknown = of(null)) {
    tarefasDaApi.mockReset();
    tarefasDaApi.mockReturnValue(of(lista));
    pagamentosDaApi.mockReset();
    pagamentosDaApi.mockReturnValue(pagamentos);
    erroDoToast.mockReset();
    navegar.mockReset();
    navegar.mockResolvedValue(true);
    TestBed.configureTestingModule({
      imports: [TarefasPage],
      providers: [
        provideNoopAnimations(),
        provideNativeDateAdapter(),
        { provide: NegocioClient, useValue: { tarefas: tarefasDaApi, pagamentosFornecedoresAtrasados: pagamentosDaApi } },
        { provide: AssistentesClient, useValue: { nomes: () => of([]) } },
        { provide: AuthService, useValue: { ehAssistente: () => false } },
        { provide: MatDialog, useValue: { open: vi.fn() } },
        { provide: ToastService, useValue: { erro: erroDoToast, sucesso: vi.fn() } },
        { provide: Router, useValue: { navigate: navegar } },
        { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap(consulta) } } },
      ],
    });
    const fixture = TestBed.createComponent(TarefasPage);
    fixture.detectChanges();
    const c = fixture.componentInstance as unknown as { mudarPeriodo(valor: string): void; visao: { set(v: string): void } };
    return { fixture, raiz: fixture.nativeElement as HTMLElement, c };
  }

  const botoesPeriodo = (raiz: HTMLElement) => Array.from(raiz.querySelectorAll('mat-button-toggle-group[aria-label="Período"] mat-button-toggle'));

  it('os atalhos vêm na ordem Todas, Atrasadas, Hoje, Próximos 7 dias; sem ?periodo= abre em Todas e pede tudo', () => {
    const { raiz } = montar({}, []);

    expect(botoesPeriodo(raiz).map((b) => (b.getAttribute('value') ?? texto(b)))).toEqual(['todas', 'atrasadas', 'hoje', '7-dias']);
    expect(botoesPeriodo(raiz)[0].classList.contains('mat-button-toggle-checked')).toBe(true);
    expect(tarefasDaApi).toHaveBeenCalledWith(undefined);
    expect(texto(raiz)).not.toContain('Só tarefas não concluídas de eventos em andamento.');
  });

  it('?periodo=hoje abre com o atalho marcado, pede só aquele período ao servidor e explica a lista (critério 2)', () => {
    const { raiz } = montar({ periodo: 'hoje' }, [tarefa({ id: 't1', titulo: 'Confirmar buffet' })]);

    expect(botoesPeriodo(raiz)[2].classList.contains('mat-button-toggle-checked')).toBe(true);
    expect(tarefasDaApi).toHaveBeenCalledWith('hoje');
    expect(texto(raiz)).toContain('Só tarefas não concluídas de eventos em andamento.');
  });

  it('?filtro=atrasadas abre em Atrasadas, sem o aviso antigo com "Ver todas" (critério 8)', () => {
    const { raiz } = montar({ filtro: 'atrasadas' }, []);

    expect(botoesPeriodo(raiz)[1].classList.contains('mat-button-toggle-checked')).toBe(true);
    expect(tarefasDaApi).toHaveBeenCalledWith('atrasadas');
    expect(texto(raiz)).not.toContain('Mostrando só as tarefas atrasadas.');
    expect(Array.from(raiz.querySelectorAll('button')).some((b) => texto(b) === 'Ver todas')).toBe(false);
  });

  it('?periodo= desconhecido abre em Todas e nunca manda o valor à API', () => {
    const { raiz } = montar({ periodo: 'semana' }, []);

    expect(botoesPeriodo(raiz)[0].classList.contains('mat-button-toggle-checked')).toBe(true);
    expect(tarefasDaApi).toHaveBeenCalledWith(undefined);
  });

  it('trocar o atalho grava na URL sem empilhar histórico e recarrega a lista do servidor', () => {
    const { c } = montar({}, []);
    tarefasDaApi.mockClear();

    c.mudarPeriodo('7-dias');

    expect(navegar).toHaveBeenCalledWith([], expect.objectContaining({ queryParams: { periodo: '7-dias', filtro: null }, replaceUrl: true }));
    expect(tarefasDaApi).toHaveBeenCalledWith('7-dias');

    c.mudarPeriodo('todas');
    expect(navegar).toHaveBeenLastCalledWith([], expect.objectContaining({ queryParams: { periodo: null, filtro: null } }));
    expect(tarefasDaApi).toHaveBeenLastCalledWith(undefined);
  });

  it('período sem tarefa: o estado vazio diz o período', () => {
    const { raiz } = montar({ periodo: 'atrasadas' }, []);

    expect(texto(raiz)).toContain('Nenhuma tarefa neste período');
    expect(texto(raiz)).toContain('Nenhuma tarefa atrasada nos eventos em andamento.');
  });

  describe('bloco "Pagamentos a fornecedores atrasados" (SPEC-074 D11)', () => {
    const pagamentos: PagamentosFornecedoresAtrasados = {
      quantidade: 2,
      total: 7500,
      parcelas: [
        { eventoId: 'e1', evento: 'Casamento Beatriz e Gustavo', servico: 'Buffet', fornecedor: 'Buffet Sabor & Arte', parcela: 'Parcela 1 de 4', vencimento: '2026-11-20', valor: 5000 },
        { eventoId: 'e2', evento: 'Aniversário de 15 anos', servico: 'Decoração', fornecedor: 'Jardim Secreto', parcela: 'Entrada', vencimento: '2026-11-25', valor: 2500 },
      ],
    };
    const bloco = (raiz: HTMLElement) => raiz.querySelector('#pagamentos-atrasados');

    it('em Atrasadas aparece acima dos filtros, com título, subtítulo, as colunas do bloco da Hoje e o total', () => {
      const { raiz } = montar({ periodo: 'atrasadas' }, [], of(pagamentos));

      const b = bloco(raiz) as HTMLElement;
      expect(b).not.toBeNull();
      expect(texto(b.querySelector('h2')!)).toBe('Pagamentos a fornecedores atrasados');
      expect(texto(b)).toContain('Parcelas vencidas e não pagas. Marque como pago no Financeiro do evento.');
      expect(Array.from(b.querySelectorAll('th')).map((th) => texto(th))).toEqual(['Evento', 'Vencimento', 'Valor']);
      const linhas = Array.from(b.querySelectorAll('tbody tr')).map((tr) => texto(tr));
      expect(linhas).toHaveLength(3);
      expect(linhas[0]).toContain('Casamento Beatriz e Gustavo');
      expect(linhas[0]).toContain('Buffet Sabor & Arte · Buffet');
      expect(linhas[0]).toContain('sex., 20/11');
      expect(linhas[0]).toContain('Parcela 1 de 4');
      expect(linhas[0]).toMatch(/5[.,]000[.,]00/);
      expect(linhas[1]).toContain('Aniversário de 15 anos');
      expect(linhas[2]).toContain('Total · 2 parcelas');
      expect(linhas[2]).toMatch(/7[.,]500[.,]00/);
      // O bloco vem antes do formulário de filtros.
      const form = raiz.querySelector('form') as HTMLElement;
      expect(b.compareDocumentPosition(form) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    });

    it('o evento é um link (o destino é conferido no E2E), com o nome do evento como texto', () => {
      const { raiz } = montar({ periodo: 'atrasadas' }, [], of(pagamentos));

      const links = Array.from((bloco(raiz) as HTMLElement).querySelectorAll('a'));
      expect(links.map((a) => texto(a))).toEqual(['Casamento Beatriz e Gustavo', 'Aniversário de 15 anos']);
    });

    it('uma parcela só diz "1 parcela" (singular)', () => {
      const { raiz } = montar({ periodo: 'atrasadas' }, [], of({ quantidade: 1, total: 5000, parcelas: [pagamentos.parcelas[0]] }));

      expect(texto(bloco(raiz) as HTMLElement)).toContain('Total · 1 parcela');
      expect(texto(bloco(raiz) as HTMLElement)).not.toContain('Total · 1 parcelas');
    });

    it.each([['hoje'], ['7-dias'], [undefined]])('nos outros períodos (%s) o bloco não aparece e a API de pagamentos nem é chamada', (periodo) => {
      const { raiz } = montar(periodo ? { periodo } : {}, [], of(pagamentos));

      expect(bloco(raiz)).toBeNull();
      expect(texto(raiz)).not.toContain('Pagamentos a fornecedores atrasados');
      expect(pagamentosDaApi).not.toHaveBeenCalled();
    });

    it('o endereço antigo ?filtro=atrasadas também mostra o bloco', () => {
      const { raiz } = montar({ filtro: 'atrasadas' }, [], of(pagamentos));

      expect(bloco(raiz)).not.toBeNull();
    });

    it('null (quem não vê o financeiro) e lista vazia: nada aparece, nem estado vazio', () => {
      const semFinanceiro = montar({ periodo: 'atrasadas' }, [], of(null));
      expect(bloco(semFinanceiro.raiz)).toBeNull();
      expect(texto(semFinanceiro.raiz)).not.toContain('Pagamentos a fornecedores');
      TestBed.resetTestingModule();

      const vazia = montar({ periodo: 'atrasadas' }, [], of({ quantidade: 0, total: 0, parcelas: [] }));
      expect(bloco(vazia.raiz)).toBeNull();
      expect(texto(vazia.raiz)).not.toContain('Nenhum pagamento');
    });

    it('erro ao ler: o bloco não aparece, a lista de tarefas segue normal e não há toast', () => {
      const { raiz } = montar(
        { periodo: 'atrasadas' },
        [tarefa({ id: 't1', titulo: 'Confirmar buffet', atrasada: true })],
        throwError(() => new HttpErrorResponse({ status: 500 })),
      );

      expect(bloco(raiz)).toBeNull();
      expect(texto(raiz)).toContain('Confirmar buffet');
      expect(erroDoToast).not.toHaveBeenCalled();
    });

    it('aparece mesmo sem tarefa atrasada (a lista mostra o estado vazio) e nas outras visões', () => {
      const { fixture, raiz, c } = montar({ periodo: 'atrasadas' }, [], of(pagamentos));

      expect(texto(raiz)).toContain('Nenhuma tarefa neste período');
      expect(bloco(raiz)).not.toBeNull();
      c.visao.set('dia');
      fixture.detectChanges();
      expect(bloco(raiz)).not.toBeNull();
    });

    it('trocar o atalho: sai ao ir para Hoje e volta (com nova leitura) ao voltar para Atrasadas', () => {
      const { fixture, raiz, c } = montar({ periodo: 'atrasadas' }, [], of(pagamentos));
      expect(bloco(raiz)).not.toBeNull();

      c.mudarPeriodo('hoje');
      fixture.detectChanges();
      expect(bloco(raiz)).toBeNull();

      pagamentosDaApi.mockClear();
      c.mudarPeriodo('atrasadas');
      fixture.detectChanges();
      expect(pagamentosDaApi).toHaveBeenCalledTimes(1);
      expect(bloco(raiz)).not.toBeNull();
    });
  });

  it('o quadro por dia mostra o nome do evento e a etiqueta Atrasada só na atrasada (critério 7)', () => {
    const { fixture, raiz, c } = montar({}, [
      tarefa({ id: 't1', titulo: 'Confirmar buffet', atrasada: true, prazo: '2026-11-20', situacao: 'Atrasada' }),
      tarefa({ id: 't2', titulo: 'Enviar convite', atrasada: false }),
    ]);
    c.visao.set('dia');
    fixture.detectChanges();

    const cartoes = Array.from(raiz.querySelectorAll('button.cartao')).map((b) => texto(b));
    expect(cartoes).toHaveLength(2);
    expect(cartoes.find((t) => t.includes('Confirmar buffet'))).toContain('Casamento Ana e Bia');
    expect(cartoes.find((t) => t.includes('Confirmar buffet'))).toContain('Atrasada');
    expect(cartoes.find((t) => t.includes('Enviar convite'))).toContain('Casamento Ana e Bia');
    expect(cartoes.find((t) => t.includes('Enviar convite'))).not.toContain('Atrasada');
  });
});
