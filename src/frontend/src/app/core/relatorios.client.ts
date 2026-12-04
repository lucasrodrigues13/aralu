import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { API_BASE_URL } from './api-base-url';

/** Para quem é o relatório de tarefas (SPEC-082 §12.3). */
export type PublicoRelatorio = 'Cliente' | 'Interno';

export interface TarefaDoRelatorio {
  id: string;
  eventoId: string;
  evento: string;
  titulo: string;
  descricao: string | null;
  prazo: string | null;
  situacao: 'Pendente' | 'EmAndamento' | 'Concluida' | 'Atrasada';
  atrasada: boolean;
  prioridade: 'Baixa' | 'Media' | 'Alta';
  servico: string | null;
  /** Etapa do evento (SPEC-083), quando a tarefa é de etapa e não de serviço. */
  etapa?: string | null;
  responsaveis: string[];
  checklistFeitos: number;
  checklistTotal: number;
  concluidaEm: string | null;
}

export interface ResumoRelatorioTarefas {
  /** Do evento inteiro (barra de progresso). */
  total: number;
  concluidas: number;
  /** Do período escolhido. */
  concluidasNoPeriodo: number;
  aFazerNoPeriodo: number;
  atrasadas: number;
  comCliente: number;
}

export interface EventoDoRelatorio {
  id: string;
  nome: string;
  data: string | null;
  local: string | null;
  diasQueFaltam: number | null;
}

/** Cliente do evento no modal de envio. O e-mail não vem: o servidor busca no cadastro. */
export interface ContatoDoRelatorio {
  clienteId: string;
  nome: string;
  temEmail: boolean;
  whatsApp: string | null;
}

export interface RelatorioTarefas {
  assessoria: string | null;
  evento: EventoDoRelatorio | null;
  publico: PublicoRelatorio;
  inicio: string | null;
  fim: string | null;
  proximoFim: string | null;
  emitidoEm: string;
  resumo: ResumoRelatorioTarefas;
  comCliente: TarefaDoRelatorio[];
  concluidas: TarefaDoRelatorio[];
  proximas: TarefaDoRelatorio[];
  atrasadas: TarefaDoRelatorio[];
  todas: TarefaDoRelatorio[];
  contatos: ContatoDoRelatorio[];
}

export interface PedidoRelatorioTarefas {
  eventoId: string | null;
  inicio: string | null;
  fim: string | null;
  publico: PublicoRelatorio;
}

export interface EnviarRelatorioTarefas {
  eventoId: string;
  inicio: string | null;
  fim: string | null;
  clientes: string[];
  incluirAtrasadas: boolean;
  incluirDescricao: boolean;
  incluirLista: boolean;
  recado: string | null;
}

function parametros(pedido: PedidoRelatorioTarefas): HttpParams {
  let params = new HttpParams().set('publico', pedido.publico === 'Interno' ? 'interno' : 'cliente');
  if (pedido.eventoId) params = params.set('eventoId', pedido.eventoId);
  if (pedido.inicio && pedido.fim) params = params.set('inicio', pedido.inicio).set('fim', pedido.fim);
  return params;
}

@Injectable({ providedIn: 'root' })
export class RelatoriosClient {
  private readonly http = inject(HttpClient);
  private readonly base = inject(API_BASE_URL);

  tarefas(pedido: PedidoRelatorioTarefas) {
    return this.http.get<RelatorioTarefas>(`${this.base}/api/v1/relatorios/tarefas`, { params: parametros(pedido) });
  }

  /** A lista completa em .xlsx, com a identidade do aralu. */
  planilhaTarefas(pedido: PedidoRelatorioTarefas) {
    return this.http.get(`${this.base}/api/v1/relatorios/tarefas/exportar`, { params: parametros(pedido), responseType: 'blob' });
  }

  enviarTarefas(pedido: EnviarRelatorioTarefas) {
    return this.http.post<{ enviados: number; falhas: number }>(`${this.base}/api/v1/relatorios/tarefas/enviar`, pedido);
  }
}
