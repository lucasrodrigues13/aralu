import { Fatura, PreviaCancelamento } from '../../core/assinatura.client';

/** Textos do diálogo "Cancelar assinatura" por caso (SPEC-070, seção Design D1). Só texto: o servidor decide o caso. */
export interface TextosCancelamento {
  abertura: string;
  /** "Estorno" ou "Cobrança": o rótulo do primeiro item. */
  itemRotulo: 'Estorno' | 'Cobrança';
  itemTexto: string;
  /** "Mensalidade R$ 149,00 + upgrade R$ 30,00", só quando há mais de uma cobrança a estornar. */
  itemDetalhe: string | null;
  acessoTexto: string;
  /** O acesso é bloqueado na hora: mostra o ícone de cadeado. */
  acessoBloqueia: boolean;
  nota: string | null;
  botao: string;
}

export const TEXTO_DADOS = 'Guardados. Os links dos clientes continuam funcionando.';
export const AVISO_MUDOU = 'As condições do cancelamento mudaram. Confira antes de confirmar.';
export const AVISO_502 = 'Não conseguimos cancelar agora. Nada mudou na sua assinatura. Tente de novo em alguns minutos.';

const NOTA_ESTORNO =
  'O prazo para o valor voltar depende do banco ou da operadora do cartão. Para voltar a usar, assine de novo, sem novo teste grátis.';

/** Valor em reais no formato do app ("R$ 179,00"). */
export function brl(valor: number): string {
  return valor.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

/** "2026-12-17" → "17/12/2026", sem passar por fuso (a data da API é só dia). */
export function dataBr(data: string | null | undefined): string {
  const dia = (data ?? '').slice(0, 10);
  const [ano, mes, d] = dia.split('-');
  return ano && mes && d ? `${d}/${mes}/${ano}` : '';
}

function formaDoEstorno(forma: PreviaCancelamento['formaPagamento']): string {
  return forma === 'Pix' ? ' no Pix' : forma === 'Cartao' ? ' no cartão' : '';
}

function detalheDasCobrancas(previa: PreviaCancelamento): string | null {
  if (previa.cobrancasEstorno.length < 2) return null;
  return previa.cobrancasEstorno
    .map((cobranca, i) => {
      const rotulo = cobranca.origem === 'Upgrade' ? 'upgrade' : 'mensalidade';
      return `${i === 0 ? rotulo[0].toUpperCase() + rotulo.slice(1) : rotulo} ${brl(cobranca.valor)}`;
    })
    .join(' + ');
}

export function textosDoCancelamento(previa: PreviaCancelamento): TextosCancelamento {
  const trial = dataBr(previa.trialTerminaEm);
  const acesso = dataBr(previa.acessoAte);
  const prazo = dataBr(previa.prazoEstornoAte);
  const estorno = `${brl(previa.valorEstorno)} de volta${formaDoEstorno(previa.formaPagamento)}`;
  const detalhe = detalheDasCobrancas(previa);

  switch (previa.caso) {
    case 'TesteSemCobranca':
      return {
        abertura: trial ? `Você está no teste grátis até ${trial}.` : 'Você está no teste grátis.',
        itemRotulo: 'Cobrança',
        itemTexto: 'Nada é cobrado',
        itemDetalhe: null,
        acessoTexto: `Liberado até ${acesso || trial}, fim do teste`,
        acessoBloqueia: false,
        nota: null,
        botao: 'Cancelar assinatura',
      };
    case 'TesteComEstorno':
      return {
        abertura: `${trial ? `Você está no teste grátis até ${trial}` : 'Você está no teste grátis'} e já pagou a 1ª mensalidade.`,
        itemRotulo: 'Estorno',
        itemTexto: estorno,
        itemDetalhe: detalhe,
        acessoTexto: `Liberado até ${acesso || trial}, fim do teste`,
        acessoBloqueia: false,
        nota: NOTA_ESTORNO,
        botao: 'Cancelar e receber estorno',
      };
    case 'Estorno':
      return {
        abertura: `Você está no prazo de arrependimento${prazo ? `, até ${prazo}` : ''}.`,
        itemRotulo: 'Estorno',
        itemTexto: estorno,
        itemDetalhe: detalhe,
        acessoTexto: 'Bloqueado ao confirmar, para você e toda a equipe',
        acessoBloqueia: true,
        nota: NOTA_ESTORNO,
        botao: 'Cancelar e receber estorno',
      };
    case 'SemEstorno':
      return {
        abertura: prazo ? `O prazo de 7 dias para estorno terminou em ${prazo}.` : 'Esta assinatura não tem estorno.',
        itemRotulo: 'Cobrança',
        itemTexto: 'A cobrança mensal para. Nada é devolvido',
        itemDetalhe: null,
        acessoTexto: `Liberado até ${acesso}. Depois, bloqueado`,
        acessoBloqueia: false,
        nota: null,
        botao: 'Cancelar assinatura',
      };
    case 'EmAtraso':
      return {
        abertura: previa.vencidaEm ? `A fatura de ${dataBr(previa.vencidaEm)} está vencida.` : 'Há uma fatura vencida.',
        itemRotulo: 'Cobrança',
        itemTexto: 'A fatura vencida é cancelada e não é cobrada',
        itemDetalhe: null,
        acessoTexto: 'Bloqueado ao confirmar, para você e toda a equipe',
        acessoBloqueia: true,
        nota: null,
        botao: 'Cancelar assinatura',
      };
  }
}

const STATUS_FATURA: Record<string, string> = {
  PENDING: 'Aguardando pagamento',
  CONFIRMED: 'Paga',
  RECEIVED: 'Paga',
  OVERDUE: 'Vencida',
  REFUNDED: 'Estornada',
  REFUND_IN_PROGRESS: 'Estorno em andamento',
  DELETED: 'Cancelada',
};

/** Coluna Situação das faturas (D3): o estorno vence o status; o Dono vê um texto só para "em andamento" e "pendente". */
export function situacaoDaFatura(fatura: Pick<Fatura, 'status' | 'estorno'>): string {
  if (fatura.estorno === 'Concluido' || fatura.status === 'REFUNDED') return 'Estornada';
  if (fatura.estorno === 'EmAndamento' || fatura.estorno === 'Pendente' || fatura.status === 'REFUND_IN_PROGRESS') return 'Estorno em andamento';
  return STATUS_FATURA[fatura.status] ?? fatura.status;
}
