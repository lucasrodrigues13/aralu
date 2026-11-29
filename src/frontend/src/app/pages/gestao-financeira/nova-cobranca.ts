import { PedidoCobranca } from '../../core/negocio.client';
import { deDataParaIso } from '../../shared/data';
import { somarDiasIsoAssessoria } from '../../shared/parcelas-assessoria';

/** Valor da opção "Criar novo cliente" no campo Cliente. */
export const NOVO_CLIENTE = '__novo__';

function normalizar(texto: string): string {
  return texto.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
}

/** Busca pelo nome, sem diferenciar maiúsculas nem acento. Sem texto, devolve os primeiros. */
export function filtrarPorNome<T extends { nome: string }>(itens: T[], busca: string, limite = 8): T[] {
  const termo = normalizar(busca);
  return (termo ? itens.filter((item) => normalizar(item.nome).includes(termo)) : itens).slice(0, limite);
}

/** Sugestão da 1ª parcela: 10 dias antes do evento. Sem data ou com a data já passada, não sugere (SPEC-071 D3). */
export function sugerirPrimeiraParcela(dataEvento: string | null | undefined, hoje: string): string | null {
  if (!dataEvento) return null;
  const sugerida = somarDiasIsoAssessoria(dataEvento, -10);
  return sugerida >= hoje ? sugerida : null;
}

export interface FormularioCobranca {
  clienteId: string | null;
  clienteNome: string;
  clienteWhatsApp: string;
  eventoId: string | null;
  valorTotal: number | null;
  quantidade: number | null;
  primeira: Date | null;
  comEntrada: boolean;
  baseEntrada: 'Valor' | 'Porcentagem';
  valorEntrada: number | null;
  dataEntrada: Date | null;
}

/** Pedido do `POST`: ou o cliente da conta ou o cliente novo (nunca os dois), como o servidor exige. */
export function montarPedidoCobranca(v: FormularioCobranca, clienteNovo: boolean): PedidoCobranca {
  return {
    clienteId: clienteNovo ? null : v.clienteId,
    clienteNovo: clienteNovo ? { nome: v.clienteNome.trim(), whatsApp: v.clienteWhatsApp } : null,
    eventoId: v.eventoId,
    valorTotal: v.valorTotal ?? 0,
    parcelamento: {
      quantidadeParcelas: v.quantidade ?? 0,
      primeiraParcela: deDataParaIso(v.primeira),
      comEntrada: v.comEntrada,
      baseEntrada: v.comEntrada ? v.baseEntrada : null,
      valorEntrada: v.comEntrada ? v.valorEntrada : null,
      dataEntrada: v.comEntrada ? deDataParaIso(v.dataEntrada) : null,
    },
  };
}
