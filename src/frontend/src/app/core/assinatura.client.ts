import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { API_BASE_URL } from './api-base-url';

export interface SituacaoAssinatura {
  situacao: 'Trial' | 'Ativa' | 'EmAtraso' | 'Cancelada' | 'Expirada' | 'Bloqueada';
  liberada: boolean;
  diasRestantesTrial: number;
  trialTerminaEm: string;
  proximoVencimento: string | null;
  pagoAte: string | null;
  plano: string;
  valor: number;
  formaPagamento: 'Cartao' | 'Pix' | null;
  /** Já existe assinatura no Asaas (paga ou aguardando o primeiro pagamento). */
  assinada: boolean;
  /** Staging: a API devolve o passo a passo das chamadas ao Asaas para o console do navegador. */
  diagnosticoNoNavegador: boolean;
  /** SPEC-065: upgrade esperando pagamento ou downgrade agendado. */
  trocaPendente: TrocaPendente | null;
  /** SPEC-070 A2: a conta cancelou com estorno e ainda não assinou de novo (inclusive no teste). */
  canceladaComEstorno?: boolean;
}

/** Os cinco casos do cancelamento (SPEC-070 §5.3). O servidor decide; a tela só mostra e confirma. */
export type CasoCancelamento = 'TesteSemCobranca' | 'TesteComEstorno' | 'Estorno' | 'SemEstorno' | 'EmAtraso';

/** Uma cobrança que o cancelamento vai estornar, sem id (SPEC-070 A1). */
export interface CobrancaEstorno {
  origem: 'Mensal' | 'Upgrade';
  valor: number;
}

/** Prévia do cancelamento (SPEC-070 §7.1). Vem também no corpo do 409 `cancelamento_mudou`. */
export interface PreviaCancelamento {
  caso: CasoCancelamento;
  valorEstorno: number;
  formaPagamento: 'Cartao' | 'Pix' | null;
  prazoEstornoAte: string | null;
  acessoAte: string | null;
  trialTerminaEm: string | null;
  cobrancasEstorno: CobrancaEstorno[];
  /** SPEC-070 A4: vencimento da fatura vencida, no caso EmAtraso. */
  vencidaEm: string | null;
}

/** Situação do estorno que o Dono enxerga: nunca "NaoConcluido" (só o Admin vê). */
export type SituacaoEstornoDono = 'Concluido' | 'EmAndamento' | 'Pendente';

export interface CancelarResposta {
  mensagem: string;
  caso: CasoCancelamento;
  estorno: { valor: number; situacao: SituacaoEstornoDono } | null;
  acessoAte: string | null;
  diagnostico: PassoAsaas[] | null;
}

export interface TrocaPendente {
  tipo: 'Upgrade' | 'Downgrade';
  plano: string;
  valor: number | null;
  aplicaEm: string | null;
  linkPagamento: string | null;
}

/** Um plano para o qual a conta pode trocar, com o valor calculado pela API (SPEC-065). */
export interface TrocaPrevia {
  planoId: string;
  plano: string;
  descricao: string | null;
  valorMensal: number;
  tipo: 'Upgrade' | 'Downgrade';
  valorAgora: number;
  credito: number;
  diasRestantes: number;
  diasDoCiclo: number;
  pagoAte: string | null;
  aplicaEm: string | null;
  novaMensalidade: number;
  recursosQueSaem: string[];
  permitida: boolean;
  motivo: string | null;
}

export interface TrocaResposta {
  tipo: 'Upgrade' | 'Downgrade';
  plano: string;
  valorAgora: number;
  linkPagamento: string | null;
  aplicaEm: string | null;
  diagnostico: PassoAsaas[] | null;
}

/** Um passo da conversa da API com o Asaas (só no staging). A chave da API nunca vem. */
export interface PassoAsaas {
  passo: string;
  metodo: string;
  rota: string;
  status: number;
  enviado: unknown;
  resposta: unknown;
}

export interface AssinarResposta {
  linkPagamento: string | null;
  vencimento: string;
  valor: number;
  diagnostico: PassoAsaas[] | null;
}

export interface Fatura {
  vencimento: string;
  valor: number;
  status: string;
  formaPagamento: string | null;
  pagaEm: string | null;
  link: string | null;
  /** SPEC-070 §7.4: estorno desta fatura, se houve. */
  estorno?: SituacaoEstornoDono | null;
}

export interface EventoAsaas {
  tipo: string;
  recebidoEm: string;
  processadoEm: string | null;
  erro: string | null;
  payload: unknown;
}

/** Escreve no console do DevTools o passo a passo das chamadas ao Asaas (staging). */
export function registrarNoConsole(titulo: string, passos: PassoAsaas[] | null | undefined): void {
  if (!passos?.length) return;
  console.groupCollapsed(`[Asaas] ${titulo} — ${passos.length} chamada(s)`);
  for (const p of passos) {
    const estilo = p.status >= 400 ? 'color:#c0392b;font-weight:bold' : 'color:#12a150;font-weight:bold';
    console.groupCollapsed(`%c${p.status}%c ${p.metodo} ${p.rota} — ${p.passo}`, estilo, '');
    console.log('Enviado:', p.enviado);
    console.log('Resposta:', p.resposta);
    console.groupEnd();
  }
  console.groupEnd();
}

/** Assinatura da conta (SPEC-062 parte B). */
@Injectable({ providedIn: 'root' })
export class AssinaturaClient {
  private readonly http = inject(HttpClient);
  private readonly base = inject(API_BASE_URL);

  situacao() {
    return this.http.get<SituacaoAssinatura | null>(`${this.base}/api/v1/assinatura`);
  }

  assinar(pedido: { documento: string; nomeCobranca: string; formaPagamento: 'pix' | 'cartao'; planoId?: string | null }) {
    return this.http.post<AssinarResposta>(`${this.base}/api/v1/assinatura/assinar`, pedido);
  }

  /** Cancelou e ainda está no período pago: volta a recorrência sem cobrar agora. */
  reativar() {
    return this.http.post<AssinarResposta>(`${this.base}/api/v1/assinatura/reativar`, null);
  }

  /** SPEC-070 §7.1: o que acontece se cancelar agora (caso, valor, datas). Não muda nada. */
  cancelamento() {
    return this.http.get<PreviaCancelamento>(`${this.base}/api/v1/assinatura/cancelamento`);
  }

  /** SPEC-070 §7.2: confirma o caso que a pessoa viu. Se mudou, a API responde 409 `cancelamento_mudou` com a prévia nova. */
  cancelar(caso: CasoCancelamento) {
    return this.http.post<CancelarResposta>(`${this.base}/api/v1/assinatura/cancelar`, { caso });
  }

  /** SPEC-065: planos para trocar, com o valor do upgrade ou a data do downgrade. */
  trocas() {
    return this.http.get<TrocaPrevia[]>(`${this.base}/api/v1/assinatura/trocas`);
  }

  trocarPlano(planoId: string) {
    return this.http.post<TrocaResposta>(`${this.base}/api/v1/assinatura/trocar-plano`, { planoId });
  }

  /** Desiste do upgrade pendente ou mantém o plano atual no downgrade agendado. */
  desistirTroca() {
    return this.http.post<{ diagnostico: PassoAsaas[] | null }>(`${this.base}/api/v1/assinatura/desistir-troca`, null);
  }

  faturas() {
    return this.http.get<Fatura[]>(`${this.base}/api/v1/assinatura/faturas`);
  }

  /** Avisos do Asaas que chegaram para a conta (só no staging). */
  eventos() {
    return this.http.get<EventoAsaas[]>(`${this.base}/api/v1/assinatura/diagnostico`);
  }
}
