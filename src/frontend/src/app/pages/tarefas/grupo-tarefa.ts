import { chaveResponsavel } from '../../shared/responsaveis';
export interface TarefaAgrupavel {
  grupoPrazo: string | null;
  situacao: string;
  prazo: string | null;
  /** Prazo relativo à data do evento (SPEC-012 v3 §8.1); sem data do evento, decide o grupo. */
  prazoRelativo?: number | null;
  titulo: string;
  eventoId: string;
  servicoEventoId: string | null;
  /** Etapa do evento (SPEC-083); nunca junto com o serviço. */
  etapaEventoId?: string | null;
  tags: string[];
  responsaveis: { papel: string; referenciaId?: string | null }[];
}

export interface SecaoTarefas<T> {
  id: string;
  rotulo: string;
  tarefas: T[];
}

export interface FiltroTarefasLista {
  situacao: string;
  eventoId: string;
  responsavel: string;
  servicoId: string;
  tag: string;
  prazoDe: string | null;
  prazoAte: string | null;
}

const ORDEM = ['EstaSemana', 'Depois', 'SemPrazo', 'ParaConferir'] as const;

const ROTULO_GRUPO: Record<string, string> = {
  EstaSemana: 'Esta semana',
  Depois: 'Depois',
  SemPrazo: 'Sem prazo',
  ParaConferir: 'Para conferir',
  Feitas: 'Feitas',
};

export function secoesPorPrazo<T extends TarefaAgrupavel>(
  tarefas: T[],
  rotuloSituacao: (situacao: string) => string,
): SecaoTarefas<T>[] {
  const grupos = ORDEM.map((id) => ({
    id,
    rotulo: ROTULO_GRUPO[id],
    tarefas: tarefas.filter((tarefa) => tarefa.grupoPrazo === id).sort(porPrazoETitulo),
  })).filter((secao) => secao.tarefas.length > 0);

  const soltas = tarefas.filter((tarefa) => tarefa.grupoPrazo == null);
  const situacoes = [...new Set(soltas.map((tarefa) => tarefa.situacao))];
  const extras = situacoes.map((situacao) => ({
    id: `situacao-${situacao}`,
    rotulo: rotuloSituacao(situacao),
    tarefas: soltas.filter((tarefa) => tarefa.situacao === situacao).sort(porPrazoETitulo),
  }));

  const feitas = tarefas.filter((tarefa) => tarefa.grupoPrazo === 'Feitas').sort(porPrazoETitulo);
  const secaoFeitas = feitas.length > 0 ? [{ id: 'Feitas', rotulo: ROTULO_GRUPO['Feitas'], tarefas: feitas }] : [];
  return [...grupos, ...extras, ...secaoFeitas];
}

export function colunasPorDia<T extends TarefaAgrupavel>(tarefas: T[]): SecaoTarefas<T>[] {
  const dias = [...new Set(tarefas.filter((tarefa) => tarefa.prazo).map((tarefa) => tarefa.prazo!.slice(0, 10)))].sort();
  const colunas = dias.map((dia) => ({
    id: dia,
    rotulo: dia,
    tarefas: tarefas.filter((tarefa) => tarefa.prazo?.slice(0, 10) === dia).sort(porPrazoETitulo),
  }));
  const semPrazo = tarefas.filter((tarefa) => !tarefa.prazo).sort(porPrazoETitulo);
  if (semPrazo.length > 0) {
    colunas.push({ id: 'sem-prazo', rotulo: 'Sem prazo', tarefas: semPrazo });
  }
  return colunas;
}

export function filtrarTarefas<T extends TarefaAgrupavel>(tarefas: T[], filtro: FiltroTarefasLista): T[] {
  const tag = filtro.tag.trim().toLocaleLowerCase('pt');
  return tarefas.filter((tarefa) => {
    if (filtro.situacao && tarefa.situacao !== filtro.situacao) return false;
    if (filtro.eventoId && tarefa.eventoId !== filtro.eventoId) return false;
    if (filtro.responsavel && !tarefa.responsaveis.some((item) => chaveResponsavel(item) === filtro.responsavel)) return false;
    if (!tarefaNoGrupo(tarefa, filtro.servicoId)) return false;
    if (tag && !tarefa.tags.some((item) => item.toLocaleLowerCase('pt').includes(tag))) return false;
    const dia = tarefa.prazo?.slice(0, 10) ?? null;
    if (filtro.prazoDe && (!dia || dia < filtro.prazoDe)) return false;
    if (filtro.prazoAte && (!dia || dia > filtro.prazoAte)) return false;
    return true;
  });
}

// ---------------------------------------------------------------- Blocos por serviço e etapa (SPEC-083)

/** Valor do filtro "Serviço" para as tarefas sem serviço e sem etapa. */
export const FILTRO_SEM_GRUPO = '-';

const PREFIXO_ETAPA = 'etapa:';

/** Valor de uma etapa nos campos que listam serviços e etapas juntos (filtro e formulário da tarefa). */
export function valorDaEtapa(id: string): string {
  return PREFIXO_ETAPA + id;
}

/** Id da etapa quando o valor é de etapa; nulo quando é de serviço ou vazio. */
export function etapaDoValor(valor: string | null | undefined): string | null {
  return valor?.startsWith(PREFIXO_ETAPA) ? valor.slice(PREFIXO_ETAPA.length) : null;
}

/** Filtro "Serviço" da aba do evento e de /tarefas: '' = todos, '-' = sem grupo, id do serviço ou valor de etapa. */
export function tarefaNoGrupo(tarefa: { servicoEventoId: string | null; etapaEventoId?: string | null }, filtro: string): boolean {
  if (!filtro) return true;
  if (filtro === FILTRO_SEM_GRUPO) return !tarefa.servicoEventoId && !tarefa.etapaEventoId;
  const etapa = etapaDoValor(filtro);
  return etapa ? tarefa.etapaEventoId === etapa : tarefa.servicoEventoId === filtro;
}

export type TipoBloco = 'servico' | 'etapa' | 'sem-grupo';

export const CHAVE_SEM_GRUPO = '__sem-servico__';

export const NOME_SEM_GRUPO = 'Sem serviço';

/** Bloco recolhível da visão "Por serviço": um serviço, uma etapa ou as tarefas sem grupo. */
export interface BlocoTarefas<T, S = unknown, E = unknown> {
  chave: string;
  tipo: TipoBloco;
  nome: string;
  servico: S | null;
  etapa: E | null;
  tarefas: T[];
}

export function chaveDoBloco(tipo: 'servico' | 'etapa', id: string): string {
  return (tipo === 'servico' ? 's:' : 'e:') + id;
}

export interface OpcoesBlocos<T, S, E> {
  idDoServico: (servico: S) => string;
  nomeDoServico: (servico: S) => string;
  idDaEtapa: (etapa: E) => string;
  nomeDaEtapa: (etapa: E) => string;
  /** Grupo da tarefa: o id do serviço ou o da etapa (nunca os dois). */
  grupoDaTarefa: (tarefa: T) => { servicoId?: string | null; etapaId?: string | null };
  /** Tira os serviços e as etapas sem tarefa (quando a lista está filtrada). */
  ocultarVazios?: boolean;
}

/**
 * Visão "Por serviço" do editor de modelo e da aba de tarefas do evento: os serviços na ordem recebida, depois as
 * etapas na ordem recebida e "Sem serviço" por último. Serviço e etapa sem tarefa aparecem mesmo assim; "Sem serviço"
 * só quando há tarefa sem grupo (ou apontando para um grupo que não existe mais). As tarefas ficam na ordem recebida.
 */
export function blocosPorServico<T, S, E>(tarefas: T[], servicos: S[], etapas: E[], opcoes: OpcoesBlocos<T, S, E>): BlocoTarefas<T, S, E>[] {
  const doServico = new Map<string, T[]>(servicos.map((servico) => [opcoes.idDoServico(servico), []]));
  const daEtapa = new Map<string, T[]>(etapas.map((etapa) => [opcoes.idDaEtapa(etapa), []]));
  const soltas: T[] = [];
  for (const tarefa of tarefas) {
    const grupo = opcoes.grupoDaTarefa(tarefa);
    const lista = (grupo.servicoId ? doServico.get(grupo.servicoId) : undefined)
      ?? (!grupo.servicoId && grupo.etapaId ? daEtapa.get(grupo.etapaId) : undefined)
      ?? soltas;
    lista.push(tarefa);
  }
  const blocos: BlocoTarefas<T, S, E>[] = [
    ...servicos.map((servico) => ({
      chave: chaveDoBloco('servico', opcoes.idDoServico(servico)),
      tipo: 'servico' as const,
      nome: opcoes.nomeDoServico(servico),
      servico,
      etapa: null,
      tarefas: doServico.get(opcoes.idDoServico(servico)) ?? [],
    })),
    ...etapas.map((etapa) => ({
      chave: chaveDoBloco('etapa', opcoes.idDaEtapa(etapa)),
      tipo: 'etapa' as const,
      nome: opcoes.nomeDaEtapa(etapa),
      servico: null,
      etapa,
      tarefas: daEtapa.get(opcoes.idDaEtapa(etapa)) ?? [],
    })),
  ].filter((bloco) => !opcoes.ocultarVazios || bloco.tarefas.length > 0);
  if (soltas.length > 0) blocos.push({ chave: CHAVE_SEM_GRUPO, tipo: 'sem-grupo', nome: NOME_SEM_GRUPO, servico: null, etapa: null, tarefas: soltas });
  return blocos;
}

/**
 * Busca e filtro sobre os blocos: a busca bate no nome do grupo (aí o bloco mostra todas as tarefas que passam no
 * filtro) ou no título da tarefa. Bloco sem tarefa visível só fica quando não há filtro e a busca bate no nome dele.
 */
export function filtrarBlocos<T, S, E>(
  blocos: BlocoTarefas<T, S, E>[],
  busca: string,
  tituloDaTarefa: (tarefa: T) => string,
  passaNoFiltro: (tarefa: T) => boolean = () => true,
  temFiltro = false,
): BlocoTarefas<T, S, E>[] {
  const termo = normalizarTexto(busca);
  return blocos
    .map((bloco) => {
      const nomeBate = !termo || normalizarTexto(bloco.nome).includes(termo);
      const tarefas = bloco.tarefas.filter((tarefa) => passaNoFiltro(tarefa) && (nomeBate || normalizarTexto(tituloDaTarefa(tarefa)).includes(termo)));
      return { bloco: { ...bloco, tarefas }, nomeBate };
    })
    .filter(({ bloco, nomeBate }) => bloco.tarefas.length > 0 || (!temFiltro && bloco.tipo !== 'sem-grupo' && nomeBate))
    .map(({ bloco }) => bloco);
}

/** Sem acentos, em minúsculas e sem espaços nas pontas. */
export function normalizarTexto(texto: string | null | undefined): string {
  return (texto ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
}

export function ordenarPorPrazo<T extends TarefaAgrupavel>(tarefas: T[]): T[] {
  return [...tarefas].sort(porPrazoETitulo);
}

function porPrazoETitulo(a: TarefaAgrupavel, b: TarefaAgrupavel): number {
  const prazoA = a.prazo?.slice(0, 10) ?? '';
  const prazoB = b.prazo?.slice(0, 10) ?? '';
  if (prazoA && prazoB && prazoA !== prazoB) return prazoA < prazoB ? -1 : 1;
  if (prazoA && !prazoB) return -1;
  if (!prazoA && prazoB) return 1;
  return a.titulo.localeCompare(b.titulo, 'pt');
}

const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

function plural(n: number, um: string, varios: string): string {
  return `${n} ${n === 1 ? um : varios}`;
}

function diasEntre(de: string, ate: string): number {
  const [a1, m1, d1] = de.split('-').map(Number);
  const [a2, m2, d2] = ate.split('-').map(Number);
  return Math.round((Date.UTC(a2, m2 - 1, d2) - Date.UTC(a1, m1 - 1, d1)) / 86_400_000);
}

/** Meses completos entre o prazo e o evento (prazo + N meses ainda não passa do evento). */
function mesesCompletos(prazo: string, evento: string): number {
  const [a1, m1, d1] = prazo.split('-').map(Number);
  const [a2, m2, d2] = evento.split('-').map(Number);
  let meses = (a2 - a1) * 12 + (m2 - m1);
  if (d1 > d2) meses--;
  return meses;
}

/** Grupo da tarefa pela distância do prazo até o evento (SPEC-003 §6.2). Ordem maior = mais longe do evento. */
export function grupoAteEvento(prazo: string | null, dataEvento: string | null): { id: string; rotulo: string; ordem: number } {
  if (!prazo) return { id: 'sem-prazo', rotulo: 'Sem prazo', ordem: -1_000_000 };
  const dia = prazo.slice(0, 10);
  if (!dataEvento) {
    const [ano, mes] = dia.split('-').map(Number);
    return { id: `mes-${dia.slice(0, 7)}`, rotulo: `${MESES[mes - 1]} de ${ano}`, ordem: -(ano * 12 + mes) };
  }
  const evento = dataEvento.slice(0, 10);
  const dias = diasEntre(dia, evento);
  if (dias < 0) return { id: 'depois', rotulo: 'Depois do evento', ordem: -1 };
  if (dias === 0) return { id: 'no-dia', rotulo: 'No dia do evento', ordem: 0 };
  const meses = mesesCompletos(dia, evento);
  if (meses >= 1) return { id: `meses-${meses}`, rotulo: `${plural(meses, 'mês', 'meses')} antes`, ordem: 3000 + meses };
  if (dias >= 7) {
    const semanas = Math.floor(dias / 7);
    return { id: `semanas-${semanas}`, rotulo: `${plural(semanas, 'semana', 'semanas')} antes`, ordem: 2000 + semanas };
  }
  return { id: `dias-${dias}`, rotulo: `${plural(dias, 'dia', 'dias')} antes`, ordem: 1000 + dias };
}

/** Seções da aba Tarefas do evento: do mais longe para o mais perto do evento, "Sem prazo" no fim. */
export function secoesAteEvento<T extends TarefaAgrupavel>(tarefas: T[], dataEvento: string | null): SecaoTarefas<T>[] {
  const grupos = new Map<string, { rotulo: string; ordem: number; tarefas: T[] }>();
  for (const tarefa of tarefas) {
    // Evento sem data: a tarefa relativa entra no grupo da distância ("6 semanas antes"), contada a partir de uma data de referência.
    const grupo = !dataEvento && !tarefa.prazo && tarefa.prazoRelativo != null
      ? grupoAteEvento(somarDias(REFERENCIA, tarefa.prazoRelativo), REFERENCIA)
      : grupoAteEvento(tarefa.prazo, dataEvento);
    const atual = grupos.get(grupo.id) ?? { rotulo: grupo.rotulo, ordem: grupo.ordem, tarefas: [] };
    atual.tarefas.push(tarefa);
    grupos.set(grupo.id, atual);
  }
  return [...grupos.entries()]
    .sort(([, a], [, b]) => b.ordem - a.ordem)
    .map(([id, grupo]) => ({ id, rotulo: grupo.rotulo, tarefas: grupo.tarefas.sort(porPrazoETitulo) }));
}

const REFERENCIA = '2000-07-01';

function somarDias(dia: string, dias: number): string {
  const [ano, mes, d] = dia.split('-').map(Number);
  return new Date(Date.UTC(ano, mes - 1, d + dias)).toISOString().slice(0, 10);
}
