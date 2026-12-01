import { TestBed } from '@angular/core/testing';
import { provideNativeDateAdapter } from '@angular/material/core';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { NegocioClient } from '../../core/negocio.client';
import { PedidoRelatorioTarefas, RelatoriosClient, RelatorioTarefas } from '../../core/relatorios.client';
import { ToastService } from '../../core/toast.service';
import { EnviarRelatorioDialog } from './enviar-relatorio.dialog';
import { RelatorioTarefasPage } from './relatorio-tarefas.page';

const relatorio = (extra: Partial<RelatorioTarefas> = {}): RelatorioTarefas => ({
  assessoria: 'Marina Eventos',
  evento: { id: 'e1', nome: 'Ana & Bia', data: '2027-05-01', local: 'Espaço Jardim', diasQueFaltam: 151 },
  publico: 'Cliente',
  inicio: '2026-11-30',
  fim: '2026-12-06',
  proximoFim: '2026-12-13',
  emitidoEm: '2026-12-01',
  resumo: { total: 2, concluidas: 1, concluidasNoPeriodo: 1, aFazerNoPeriodo: 1, atrasadas: 0, comCliente: 1 },
  comCliente: [
    {
      id: 't1', eventoId: 'e1', evento: 'Ana & Bia', titulo: 'Enviar documentos', descricao: null, prazo: '2026-12-04', situacao: 'Pendente',
      atrasada: false, prioridade: 'Alta', servico: null, responsaveis: ['Cliente'], checklistFeitos: 1, checklistTotal: 2, concluidaEm: null,
    },
  ],
  concluidas: [],
  proximas: [],
  atrasadas: [],
  todas: [],
  contatos: [
    { clienteId: 'c1', nome: 'Ana', temEmail: true, whatsApp: '5511988887777' },
    { clienteId: 'c2', nome: 'Bia', temEmail: false, whatsApp: null },
  ],
  ...extra,
});

describe('RelatorioTarefasPage (SPEC-082 §12.5)', () => {
  afterEach(() => TestBed.resetTestingModule());

  function montar(evento: string | null, dados = relatorio()) {
    const pedidos: PedidoRelatorioTarefas[] = [];
    TestBed.configureTestingModule({
      imports: [RelatorioTarefasPage],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        provideNativeDateAdapter(),
        { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap(evento ? { evento } : {}) } } },
        { provide: NegocioClient, useValue: { eventos: () => of([{ id: 'e1', nome: 'Ana & Bia', data: '2027-05-01' }]) } },
        { provide: RelatoriosClient, useValue: { tarefas: (pedido: PedidoRelatorioTarefas) => (pedidos.push(pedido), of(dados)) } },
      ],
    });
    const fixture = TestBed.createComponent(RelatorioTarefasPage);
    fixture.detectChanges();
    return { raiz: fixture.nativeElement as HTMLElement, pedidos };
  }

  it('sem evento pede para escolher e não chama a API', () => {
    const { raiz, pedidos } = montar(null);

    expect(raiz.textContent).toContain('Escolha um evento');
    expect(pedidos).toEqual([]);
  });

  it('com o evento da URL abre a semana atual para a cliente, com Precisamos de você em destaque', () => {
    const { raiz, pedidos } = montar('e1');

    expect(pedidos).toHaveLength(1);
    expect(pedidos[0]).toMatchObject({ eventoId: 'e1', publico: 'Cliente' });
    expect(pedidos[0].inicio).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    const folha = raiz.querySelector('.folha-relatorio')!;
    expect(folha.textContent).toContain('Andamento do planejamento');
    expect(folha.textContent).toContain('Marina Eventos');
    expect(folha.textContent).toContain('01/05/2027 · Espaço Jardim · faltam 151 dias');
    expect(folha.querySelector('.rel-destaque h3')?.textContent).toContain('Precisamos de você');
    expect(folha.textContent).toContain('até 04/12/2026 · Cliente · checklist 1 de 2 · prioridade alta');
    expect(raiz.textContent).toContain('Enviar para a cliente');
  });

  it('todos os eventos vai como uso interno e sem o botão de enviar', () => {
    const { raiz, pedidos } = montar('todos', relatorio({ evento: null, publico: 'Interno', contatos: [] }));

    expect(pedidos[0]).toMatchObject({ eventoId: null, publico: 'Interno' });
    expect(raiz.textContent).not.toContain('Enviar para a cliente');
    expect(raiz.querySelector('.folha-relatorio')?.textContent).toContain('Todos os eventos em andamento');
  });
});

describe('EnviarRelatorioDialog (SPEC-082 P2)', () => {
  afterEach(() => {
    TestBed.resetTestingModule();
    vi.restoreAllMocks();
  });

  it('marca o e-mail de quem tem, manda só os ids escolhidos e abre o WhatsApp marcado', () => {
    const enviarTarefas = vi.fn(() => of({ enviados: 1, falhas: 0 }));
    const abrir = vi.spyOn(window, 'open').mockReturnValue(null);
    const fechar = vi.fn();
    TestBed.configureTestingModule({
      imports: [EnviarRelatorioDialog],
      providers: [
        provideNoopAnimations(),
        { provide: MAT_DIALOG_DATA, useValue: { relatorio: relatorio(), opcoes: { incluirAtrasadas: true, incluirDescricao: false, incluirLista: false } } },
        { provide: MatDialogRef, useValue: { close: fechar } },
        { provide: RelatoriosClient, useValue: { enviarTarefas } },
        { provide: ToastService, useValue: { sucesso: vi.fn(), erro: vi.fn() } },
      ],
    });
    const fixture = TestBed.createComponent(EnviarRelatorioDialog);
    fixture.detectChanges();
    const raiz = fixture.nativeElement as HTMLElement;

    expect(raiz.textContent).toContain('sem e-mail');
    expect(raiz.textContent).toContain('sem celular');
    const zap = raiz.querySelector<HTMLInputElement>('input[aria-label="WhatsApp para Ana"]')!;
    zap.click();
    fixture.detectChanges();
    Array.from(raiz.querySelectorAll('button')).find((botao) => botao.textContent?.includes('Enviar'))!.click();

    expect(abrir).toHaveBeenCalledTimes(1);
    expect(String(abrir.mock.calls[0][0])).toMatch(/^https:\/\/wa\.me\/5511988887777\?text=/);
    expect(enviarTarefas).toHaveBeenCalledWith(expect.objectContaining({ eventoId: 'e1', clientes: ['c1'], inicio: '2026-11-30', incluirAtrasadas: true }));
    expect(fechar).toHaveBeenCalledWith(true);
  });
});
