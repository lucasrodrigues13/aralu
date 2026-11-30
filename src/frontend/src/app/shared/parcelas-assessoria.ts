/**
 * Prévia das parcelas de uma cobrança (SPEC-071 §5.1, item 4): a mesma conta do servidor
 * (`ParcelasDaAssessoria.Calcular`). O servidor recalcula e é quem vale; isto só mostra antes de salvar.
 * Tudo em centavos inteiros, para não acumular erro de ponto flutuante.
 */

export interface ParcelaPrevia {
  /** 0 = entrada; 1, 2... = parcelas. */
  numero: number;
  /** `yyyy-MM-dd`. */
  vencimento: string;
  valor: number;
  entrada: boolean;
}

export interface PedidoPrevia {
  quantidade: number;
  /** `yyyy-MM-dd`. */
  primeiraParcela: string;
  comEntrada: boolean;
  baseEntrada: 'Valor' | 'Porcentagem';
  /** Valor em reais ou porcentagem, conforme `baseEntrada`. */
  valorEntrada: number | null;
  /** `yyyy-MM-dd`. */
  dataEntrada: string | null;
}

/** Arredonda para centavos, meio para longe do zero (como o `MidpointRounding.AwayFromZero` do servidor). */
function emCentavos(reais: number): number {
  return Math.round(reais * 100 + 1e-9);
}

/** Soma meses a uma data `yyyy-MM-dd` a partir da própria data, preso ao fim do mês (como o `AddMonths` do C#). */
export function somarMesesIso(iso: string, meses: number): string {
  const [ano, mes, dia] = iso.slice(0, 10).split('-').map(Number);
  const primeiroDoMes = new Date(Date.UTC(ano, mes - 1 + meses, 1));
  const ultimoDia = new Date(Date.UTC(primeiroDoMes.getUTCFullYear(), primeiroDoMes.getUTCMonth() + 1, 0)).getUTCDate();
  const diaFinal = Math.min(dia, ultimoDia);
  return `${primeiroDoMes.getUTCFullYear()}-${String(primeiroDoMes.getUTCMonth() + 1).padStart(2, '0')}-${String(diaFinal).padStart(2, '0')}`;
}

/** Subtrai dias de uma data `yyyy-MM-dd`. */
export function somarDiasIsoAssessoria(iso: string, dias: number): string {
  const [ano, mes, dia] = iso.slice(0, 10).split('-').map(Number);
  const data = new Date(Date.UTC(ano, mes - 1, dia + dias));
  return `${data.getUTCFullYear()}-${String(data.getUTCMonth() + 1).padStart(2, '0')}-${String(data.getUTCDate()).padStart(2, '0')}`;
}

/**
 * Parcelas do valor total, ou `null` quando o pedido não fecha (valor ou quantidade inválidos, entrada sem data,
 * entrada menor ou igual a zero ou igual ou maior que o total). A última parcela leva a sobra dos centavos.
 */
export function calcularParcelas(total: number | null, pedido: PedidoPrevia): ParcelaPrevia[] | null {
  if (total == null || !(total > 0)) return null;
  const quantidade = Math.trunc(pedido.quantidade);
  if (!Number.isFinite(quantidade) || quantidade < 1 || quantidade > 120) return null;
  if (!pedido.primeiraParcela) return null;

  const totalCentavos = emCentavos(total);
  let entradaCentavos = 0;
  if (pedido.comEntrada) {
    if (pedido.valorEntrada == null || !(pedido.valorEntrada > 0) || !pedido.dataEntrada) return null;
    entradaCentavos = pedido.baseEntrada === 'Porcentagem'
      ? Math.round((totalCentavos * pedido.valorEntrada) / 100 + 1e-9)
      : emCentavos(pedido.valorEntrada);
    if (entradaCentavos <= 0 || entradaCentavos >= totalCentavos) return null;
  }

  const parcelas: ParcelaPrevia[] = [];
  if (pedido.comEntrada && pedido.dataEntrada) {
    parcelas.push({ numero: 0, vencimento: pedido.dataEntrada, valor: entradaCentavos / 100, entrada: true });
  }

  const restante = totalCentavos - entradaCentavos;
  const base = Math.floor(restante / quantidade);
  const sobra = restante - base * quantidade;
  for (let i = 0; i < quantidade; i++) {
    const centavos = base + (i === quantidade - 1 ? sobra : 0);
    parcelas.push({ numero: i + 1, vencimento: somarMesesIso(pedido.primeiraParcela, i), valor: centavos / 100, entrada: false });
  }
  return parcelas;
}

/** Quantas parcelas (sem a entrada) vencem depois da data do evento. */
export function parcelasDepoisDoEvento(parcelas: ParcelaPrevia[], dataEvento: string | null): number {
  if (!dataEvento) return 0;
  const limite = dataEvento.slice(0, 10);
  return parcelas.filter((parcela) => !parcela.entrada && parcela.vencimento > limite).length;
}
