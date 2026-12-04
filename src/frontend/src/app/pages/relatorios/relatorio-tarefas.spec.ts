import { describe, expect, it } from 'vitest';
import type { RelatorioTarefas, TarefaDoRelatorio } from '../../core/relatorios.client';
import { csvDaLista, deslocar, linkWhatsApp, mesDe, nomeDoArquivo, rotuloPeriodo, semanaDe, textoWhatsApp } from './relatorio-tarefas';

const tarefa = (extra: Partial<TarefaDoRelatorio>): TarefaDoRelatorio => ({
  id: crypto.randomUUID(),
  eventoId: 'e1',
  evento: 'Ana & Bia',
  titulo: 'Tarefa',
  descricao: null,
  prazo: null,
  situacao: 'Pendente',
  atrasada: false,
  prioridade: 'Media',
  servico: null,
  responsaveis: ['Equipe da assessoria'],
  checklistFeitos: 0,
  checklistTotal: 0,
  concluidaEm: null,
  ...extra,
});

const relatorio = (extra: Partial<RelatorioTarefas> = {}): RelatorioTarefas => ({
  assessoria: 'Marina Eventos',
  evento: { id: 'e1', nome: 'Ana & Bia', data: '2027-05-01', local: null, diasQueFaltam: 151 },
  publico: 'Cliente',
  inicio: '2026-11-30',
  fim: '2026-12-06',
  proximoFim: '2026-12-13',
  emitidoEm: '2026-12-01',
  resumo: { total: 10, concluidas: 4, concluidasNoPeriodo: 1, aFazerNoPeriodo: 2, atrasadas: 1, comCliente: 1 },
  comCliente: [tarefa({ titulo: 'Enviar documentos', prazo: '2026-12-04', responsaveis: ['Cliente'] })],
  concluidas: [tarefa({ titulo: 'Escolher o local', situacao: 'Concluida', concluidaEm: '2026-12-01T13:00:00Z' })],
  proximas: [tarefa({ titulo: 'Fechar o buffet', prazo: '2026-12-10', descricao: 'Três orçamentos' })],
  atrasadas: [tarefa({ titulo: 'Contratar a banda', prazo: '2026-11-28', atrasada: true })],
  todas: [],
  contatos: [],
  ...extra,
});

describe('relatório de tarefas: períodos (SPEC-082 §12.5)', () => {
  it('semana vai de segunda a domingo, inclusive quando hoje é domingo', () => {
    expect(semanaDe('2026-12-02')).toEqual({ inicio: '2026-11-30', fim: '2026-12-06' });
    expect(semanaDe('2026-12-06')).toEqual({ inicio: '2026-11-30', fim: '2026-12-06' });
    expect(semanaDe('2026-11-30')).toEqual({ inicio: '2026-11-30', fim: '2026-12-06' });
  });

  it('mês do primeiro ao último dia, e as setas andam uma semana ou um mês', () => {
    expect(mesDe('2027-02-15')).toEqual({ inicio: '2027-02-01', fim: '2027-02-28' });
    expect(deslocar('semana', semanaDe('2026-12-02'), 1)).toEqual({ inicio: '2026-12-07', fim: '2026-12-13' });
    expect(deslocar('mes', mesDe('2026-12-02'), 1)).toEqual({ inicio: '2027-01-01', fim: '2027-01-31' });
    expect(deslocar('mes', mesDe('2027-01-10'), -1)).toEqual({ inicio: '2026-12-01', fim: '2026-12-31' });
  });

  it('rótulo igual ao do servidor', () => {
    expect(rotuloPeriodo({ inicio: '2026-11-30', fim: '2026-12-06' })).toBe('Semana de 30/11 a 06/12/2026');
    expect(rotuloPeriodo({ inicio: '2026-12-01', fim: '2026-12-31' })).toBe('Dezembro de 2026');
    expect(rotuloPeriodo({ inicio: '2026-12-28', fim: '2027-01-03' })).toBe('Semana de 28/12/2026 a 03/01/2027');
    expect(rotuloPeriodo({ inicio: '2026-12-03', fim: '2026-12-10' })).toBe('De 03/12 a 10/12/2026');
    expect(rotuloPeriodo({ inicio: null, fim: null })).toBe('Evento inteiro');
  });
});

describe('relatório de tarefas: texto do WhatsApp (P8)', () => {
  it('blocos com tarefas, na ordem da tela, com o recado e a assinatura', () => {
    const texto = textoWhatsApp(relatorio(), { incluirAtrasadas: true, incluirDescricao: false, incluirLista: false }, 'Bom dia!');

    expect(texto.split('\n').slice(0, 5)).toEqual([
      '*Andamento do planejamento · Ana & Bia*',
      'Semana de 30/11 a 06/12/2026',
      '',
      'Bom dia!',
      '',
    ]);
    expect(texto).toContain('Progresso: 4 de 10 tarefas concluídas (40%) · faltam 151 dias');
    expect(texto.indexOf('*Precisamos de você (1)*')).toBeLessThan(texto.indexOf('*Feito no período (1)*'));
    expect(texto).toContain('• Enviar documentos · até 04/12');
    expect(texto).toContain('• Escolher o local\n');
    expect(texto).toContain('*Em atraso (1)*');
    expect(texto).not.toContain('Três orçamentos');
    expect(texto.endsWith('Marina Eventos')).toBe(true);
  });

  it('respeita as opções e pula bloco vazio', () => {
    const texto = textoWhatsApp(relatorio({ comCliente: [] }), { incluirAtrasadas: false, incluirDescricao: true, incluirLista: false });

    expect(texto).not.toContain('Precisamos de você');
    expect(texto).not.toContain('Em atraso');
    expect(texto).toContain('• Fechar o buffet · até 10/12\n  Três orçamentos');
  });

  it('link do wa.me só com dígitos e o texto codificado', () => {
    expect(linkWhatsApp('+55 (11) 98888-7777', 'Oi & tchau')).toBe('https://wa.me/5511988887777?text=Oi%20%26%20tchau');
  });
});

describe('relatório de tarefas: planilha e nome do arquivo', () => {
  it('CSV com ponto e vírgula, aspas onde precisa e a data da conclusão em Brasília', () => {
    const csv = csvDaLista(
      relatorio({
        todas: [
          tarefa({ titulo: 'Fechar; buffet', prazo: '2026-12-10', prioridade: 'Alta', checklistFeitos: 1, checklistTotal: 3 }),
          tarefa({ titulo: 'Local', situacao: 'Concluida', concluidaEm: '2026-12-02T01:30:00Z' }),
        ],
      }),
    ).split('\r\n');

    expect(csv[0]).toBe('Evento;Tarefa;Situação;Prazo;Responsáveis;Prioridade;Checklist;Serviço ou etapa;Concluída em;Descrição');
    expect(csv[1]).toBe('Ana & Bia;"Fechar; buffet";Pendente;10/12/2026;Equipe da assessoria;Alta;1/3;;;');
    expect(csv[2]).toBe('Ana & Bia;Local;Concluída;;Equipe da assessoria;Média;;;01/12/2026;');
  });

  it('nome do arquivo sem acento nem símbolo', () => {
    expect(nomeDoArquivo(relatorio())).toBe('relatorio-tarefas-ana-e-bia-2026-11-30');
    expect(nomeDoArquivo(relatorio({ evento: null, inicio: null }))).toBe('relatorio-tarefas-todos-os-eventos');
  });
});
