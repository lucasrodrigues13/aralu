import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { API_BASE_URL } from './api-base-url';

export interface RecursoDoPlano {
  recurso: string;
  limite: number | null;
}

export interface Plano {
  id: string;
  codigo: string;
  nome: string;
  descricao: string | null;
  valorMensal: number;
  publico: boolean;
  padrao: boolean;
  ativo: boolean;
  ordem: number;
  contas: number;
  recursos: RecursoDoPlano[];
}

export type SalvarPlano = Omit<Plano, 'id' | 'contas'>;

export interface Alteracao {
  tipo: string;
  planoAnterior: string | null;
  planoNovo: string | null;
  valorAnterior: number | null;
  valorNovo: number | null;
  detalhe: string | null;
  motivo: string;
  feitoPor: string;
  feitoEm: string;
}

/** Estorno de uma cobrança, só para o Admin (SPEC-070 §7.5 e A5). `NaoConcluido`: 10 tentativas sem sucesso. */
export interface EstornoAdmin {
  origem: 'Mensal' | 'Upgrade';
  valor: number;
  situacao: 'Concluido' | 'EmAndamento' | 'Pendente' | 'NaoConcluido';
  solicitadoEm: string;
  concluidoEm: string | null;
  tentativas: number;
  erro: string | null;
  cobrancaAsaasId: string;
}

export interface ContaAssinatura {
  contaId: string;
  situacao: string;
  planoId: string;
  plano: string;
  valorDoPlano: number;
  valorCobrado: number;
  valorPersonalizado: number | null;
  descontoPercentual: number | null;
  descontoValor: number | null;
  descontoAte: string | null;
  trialTerminaEm: string;
  proximoVencimento: string | null;
  assinada: boolean;
  historico: Alteracao[];
  estornos?: EstornoAdmin[] | null;
}

export type TipoDesconto = 'percentual' | 'valor';

/**
 * Prévia do valor com desconto, igual à regra do servidor: % arredondado em centavos; R$ subtraído, nunca abaixo de zero.
 * Nulo quando o desconto não foi preenchido.
 */
export function valorComDesconto(valorDoPlano: number, tipo: TipoDesconto, quanto: number | string | null | undefined): number | null {
  if (quanto === null || quanto === undefined || `${quanto}`.trim() === '') return null;
  const n = Number(quanto);
  if (!Number.isFinite(n) || n <= 0) return null;
  const valor = tipo === 'valor' ? valorDoPlano - n : valorDoPlano * (1 - n / 100);
  return Math.max(Math.round(valor * 100) / 100, 0);
}

/** Recursos que um plano pode liberar (SPEC-062 §9). A lista é a do servidor. */
export const RECURSOS_PLANO: { recurso: string; rotulo: string }[] = [
  { recurso: 'LigacoesIa', rotulo: 'Ligações com IA (minutos/mês)' },
  { recurso: 'MensagensIa', rotulo: 'Mensagens com IA (por mês)' },
  { recurso: 'Integracoes', rotulo: 'Integrações' },
];

/** Planos (SPEC-062 parte D): catálogo do Admin e escolha do Dono ao assinar. */
@Injectable({ providedIn: 'root' })
export class PlanosClient {
  private readonly http = inject(HttpClient);
  private readonly base = inject(API_BASE_URL);

  listar() {
    return this.http.get<Plano[]>(`${this.base}/api/v1/admin/planos`);
  }

  criar(plano: SalvarPlano) {
    return this.http.post<Plano>(`${this.base}/api/v1/admin/planos`, plano);
  }

  atualizar(id: string, plano: SalvarPlano) {
    return this.http.put<Plano>(`${this.base}/api/v1/admin/planos/${id}`, plano);
  }

  conta(contaId: string) {
    return this.http.get<ContaAssinatura>(`${this.base}/api/v1/admin/contas/${contaId}/assinatura`);
  }

  ajustar(contaId: string, tipo: 'plano' | 'valor' | 'desconto' | 'trial', pedido: Record<string, unknown>) {
    return this.http.post<ContaAssinatura>(`${this.base}/api/v1/admin/contas/${contaId}/assinatura/${tipo}`, pedido);
  }

  /** Planos que o Dono pode assinar: os públicos, ou só o atribuído pelo Admin. */
  paraAssinar() {
    return this.http.get<Plano[]>(`${this.base}/api/v1/assinatura/planos`);
  }
}

export interface ContaDoConvite {
  contaId: string;
  email: string | null;
  cadastradaEm: string;
}

/** Link de cadastro com trial e desconto (Admin → Convites). `disponivel`: ativo, no prazo e com vaga. */
export interface ConvitePromocional {
  id: string;
  codigo: string;
  nome: string;
  planoId: string;
  plano: string;
  valorDoPlano: number;
  diasDeTrial: number;
  descontoPercentual: number | null;
  descontoValor: number | null;
  mesesDeDesconto: number | null;
  /** Mensalidade durante o desconto (sem desconto, igual ao valor do plano). */
  valorComDesconto: number;
  limiteDeUsos: number | null;
  usos: number;
  validoAte: string | null;
  ativo: boolean;
  disponivel: boolean;
  criadoEm: string;
  contas: ContaDoConvite[];
}

export interface SalvarConvite {
  codigo?: string | null;
  nome: string;
  planoId: string | null;
  diasDeTrial: number;
  descontoPercentual: number | null;
  descontoValor: number | null;
  mesesDeDesconto: number | null;
  limiteDeUsos: number | null;
  validoAte: string | null;
  ativo: boolean;
}

@Injectable({ providedIn: 'root' })
export class ConvitesClient {
  private readonly http = inject(HttpClient);
  private readonly base = inject(API_BASE_URL);

  listar() {
    return this.http.get<ConvitePromocional[]>(`${this.base}/api/v1/admin/convites`);
  }

  criar(convite: SalvarConvite) {
    return this.http.post<ConvitePromocional>(`${this.base}/api/v1/admin/convites`, convite);
  }

  atualizar(id: string, convite: SalvarConvite) {
    return this.http.put<ConvitePromocional>(`${this.base}/api/v1/admin/convites/${id}`, convite);
  }
}
