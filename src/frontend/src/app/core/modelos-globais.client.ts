import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { API_BASE_URL } from './api-base-url';
import type { Modulo } from './auth.service';

/** Tipo do modelo global, como vai na rota da API (SPEC-084). */
export type TipoModeloGlobal =
  | 'evento'
  | 'contrato'
  | 'briefing'
  | 'roteiro'
  | 'cronograma'
  | 'inspiracao'
  | 'mensagem'
  | 'servico-funil'
  | 'orcamento-funil';

export interface TipoGlobal {
  tipo: TipoModeloGlobal;
  rotulo: string;
  /** Tela da conta onde os modelos desse tipo ficam. */
  rota: string;
  /** Módulo do grupo de acesso; modelo de contrato é só do Dono. */
  modulo: Modulo | null;
}

/** Os 9 tipos, na mesma ordem da tela Modelos. */
export const TIPOS_GLOBAIS: readonly TipoGlobal[] = [
  { tipo: 'evento', rotulo: 'Modelos de Evento', rota: '/modelos-evento', modulo: 'Modelos' },
  { tipo: 'contrato', rotulo: 'Modelos de Contrato', rota: '/contratos', modulo: null },
  { tipo: 'briefing', rotulo: 'Modelos de Briefing', rota: '/modelos-briefing', modulo: 'Modelos' },
  { tipo: 'roteiro', rotulo: 'Modelos de Roteiro', rota: '/modelos-roteiro', modulo: 'Modelos' },
  { tipo: 'cronograma', rotulo: 'Modelos de Cronograma', rota: '/modelos-cronograma', modulo: 'Modelos' },
  { tipo: 'inspiracao', rotulo: 'Modelos de Inspirações', rota: '/modelos-inspiracoes', modulo: 'Modelos' },
  { tipo: 'mensagem', rotulo: 'Modelos de Mensagens', rota: '/modelos-mensagens', modulo: 'Modelos' },
  { tipo: 'servico-funil', rotulo: 'Modelos de Serviços', rota: '/modelos-servicos-funil', modulo: 'Funil' },
  { tipo: 'orcamento-funil', rotulo: 'Modelo de Orçamento', rota: '/modelos-orcamento-funil', modulo: 'OrcamentosContratos' },
];

/** Nome que aparece para a conta do Admin enquanto ele edita os modelos globais. */
export const NOME_CONTA_VITRINE = 'Modelos globais da plataforma';

export interface ModeloGlobalResumo {
  tipo: TipoModeloGlobal;
  id: string;
  nome: string;
  descricao: string | null;
  publicadoEm: string;
}

export interface ModeloGlobalAdmin {
  tipo: TipoModeloGlobal;
  id: string;
  nome: string;
  publicado: boolean;
  descricao: string | null;
  publicadoEm: string | null;
}

export interface ModelosGlobaisAdmin {
  contaVitrineId: string;
  modelos: ModeloGlobalAdmin[];
}

/** Modelos globais (SPEC-084): a assinante lista, lê e copia; o Admin publica e despublica. */
@Injectable({ providedIn: 'root' })
export class ModelosGlobaisClient {
  private readonly http = inject(HttpClient);
  private readonly base = inject(API_BASE_URL);

  listar(tipo: TipoModeloGlobal) {
    return this.http.get<ModeloGlobalResumo[]>(`${this.base}/api/v1/modelos-globais`, { params: { tipo } });
  }

  /** O conteúdo do modelo, no mesmo formato do modelo da conta daquele tipo. */
  ler<T>(tipo: TipoModeloGlobal, id: string) {
    return this.http.get<T>(`${this.base}/api/v1/modelos-globais/${tipo}/${id}`);
  }

  arquivo(tipo: TipoModeloGlobal, id: string, arquivoId: string) {
    return this.http.get(`${this.base}/api/v1/modelos-globais/${tipo}/${id}/arquivos/${arquivoId}`, { responseType: 'blob' });
  }

  /** Copia o modelo para a conta de quem chama; o global não muda. */
  clonar(tipo: TipoModeloGlobal, id: string) {
    return this.http.post<{ id: string }>(`${this.base}/api/v1/modelos-globais/${tipo}/${id}/clonar`, {});
  }

  listarParaAdmin() {
    return this.http.get<ModelosGlobaisAdmin>(`${this.base}/api/v1/admin/modelos-globais`);
  }

  publicar(tipo: TipoModeloGlobal, id: string, descricao: string | null) {
    return this.http.put<ModeloGlobalAdmin>(`${this.base}/api/v1/admin/modelos-globais/${tipo}/${id}`, { descricao });
  }

  despublicar(tipo: TipoModeloGlobal, id: string) {
    return this.http.delete(`${this.base}/api/v1/admin/modelos-globais/${tipo}/${id}`);
  }
}
