import type { RelatorioTarefas, TarefaDoRelatorio } from '../../core/relatorios.client';
import { hojeEmBrasilia, somarDiasIso } from '../../shared/data';

/** Atalho de período do relatório de tarefas (SPEC-082 §12.5). */
export type TipoPeriodo = 'semana' | 'mes' | 'evento' | 'personalizado';

export interface Periodo {
  inicio: string | null;
  fim: string | null;
}

/** Opções da prévia, do texto do WhatsApp e do e-mail. */
export interface OpcoesRelatorio {
  incluirAtrasadas: boolean;
  incluirDescricao: boolean;
  incluirLista: boolean;
}

const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

/** Segunda a domingo da semana da data (o domingo fecha a semana, como os grupos de prazo). */
export function semanaDe(iso: string): Periodo {
  const [ano, mes, dia] = iso.slice(0, 10).split('-').map(Number);
  const semana = new Date(Date.UTC(ano, mes - 1, dia)).getUTCDay();
  const inicio = somarDiasIso(iso, semana === 0 ? -6 : 1 - semana);
  return { inicio, fim: somarDiasIso(inicio, 6) };
}

/** Primeiro ao último dia do mês da data. */
export function mesDe(iso: string): Periodo {
  const [ano, mes] = iso.slice(0, 10).split('-').map(Number);
  const ultimo = new Date(Date.UTC(ano, mes, 0)).getUTCDate();
  const prefixo = `${ano}-${String(mes).padStart(2, '0')}`;
  return { inicio: `${prefixo}-01`, fim: `${prefixo}-${String(ultimo).padStart(2, '0')}` };
}

/** Semana ou mês anterior (-1) ou seguinte (+1) ao período atual. */
export function deslocar(tipo: TipoPeriodo, periodo: Periodo, passo: -1 | 1): Periodo {
  if (!periodo.inicio) return periodo;
  if (tipo === 'semana') return semanaDe(somarDiasIso(periodo.inicio, 7 * passo));
  if (tipo === 'mes') {
    const [ano, mes] = periodo.inicio.split('-').map(Number);
    const alvo = new Date(Date.UTC(ano, mes - 1 + passo, 1));
    return mesDe(`${alvo.getUTCFullYear()}-${String(alvo.getUTCMonth() + 1).padStart(2, '0')}-01`);
  }
  return periodo;
}

/** Mesmo texto do servidor: "Semana de 30/11 a 06/12/2026", "Dezembro de 2026", "Evento inteiro". */
export function rotuloPeriodo(periodo: Periodo): string {
  const { inicio, fim } = periodo;
  if (!inicio || !fim) return 'Evento inteiro';
  const [anoI, mesI, diaI] = inicio.split('-').map(Number);
  const [anoF, mesF, diaF] = fim.split('-').map(Number);
  if (diaI === 1 && mesDe(inicio).fim === fim) return `${MESES[mesI - 1][0].toUpperCase()}${MESES[mesI - 1].slice(1)} de ${anoI}`;
  const curto = (d: number, m: number) => `${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}`;
  const ehSemana = semanaDe(inicio).inicio === inicio && semanaDe(inicio).fim === fim;
  const prefixo = ehSemana ? 'Semana de' : 'De';
  return anoI === anoF
    ? `${prefixo} ${curto(diaI, mesI)} a ${curto(diaF, mesF)}/${anoF}`
    : `${prefixo} ${curto(diaI, mesI)}/${anoI} a ${curto(diaF, mesF)}/${anoF}`;
}

export function dataBr(iso: string | null | undefined): string {
  if (!iso) return '';
  const [ano, mes, dia] = iso.slice(0, 10).split('-');
  return `${dia}/${mes}/${ano}`;
}

/** Data (em Brasília) do momento da conclusão, que chega em UTC. */
export function dataDaConclusao(momento: string | null | undefined): string {
  return momento ? dataBr(hojeEmBrasilia(new Date(momento))) : '';
}

export function diaMes(iso: string | null | undefined): string {
  return dataBr(iso).slice(0, 5);
}

export function situacaoDaTarefa(tarefa: TarefaDoRelatorio): string {
  if (tarefa.situacao !== 'Concluida' && tarefa.atrasada) return 'Em atraso';
  return { Concluida: 'Concluída', EmAndamento: 'Em andamento', Pendente: 'Pendente', Atrasada: 'Em atraso' }[tarefa.situacao];
}

export function percentual(relatorio: RelatorioTarefas): number {
  const { total, concluidas } = relatorio.resumo;
  return total === 0 ? 0 : Math.round((100 * concluidas) / total);
}

/** Títulos dos blocos: "Com você" vira "Precisamos de você" na versão para a cliente. */
export function tituloComCliente(relatorio: RelatorioTarefas): string {
  return relatorio.publico === 'Cliente' ? 'Precisamos de você' : 'Com a cliente';
}

export function tituloConcluidas(relatorio: RelatorioTarefas): string {
  return relatorio.inicio ? 'Feito no período' : 'Concluídas';
}

/**
 * Texto do "Copiar para WhatsApp" e do `wa.me` (P8): negrito com *asteriscos*, um item por linha, só os blocos
 * com tarefas, na ordem da tela.
 */
export function textoWhatsApp(relatorio: RelatorioTarefas, opcoes: OpcoesRelatorio, recado?: string | null): string {
  const evento = relatorio.evento?.nome ?? 'Todos os eventos';
  const linhas: string[] = [`*Andamento do planejamento · ${evento}*`, rotuloPeriodo(relatorio)];
  if (recado?.trim()) linhas.push('', recado.trim());
  const dias = relatorio.evento?.diasQueFaltam;
  const faltam = dias == null || dias < 0 ? '' : dias === 0 ? ' · o evento é hoje' : ` · faltam ${dias} ${dias === 1 ? 'dia' : 'dias'}`;
  linhas.push('', `Progresso: ${relatorio.resumo.concluidas} de ${relatorio.resumo.total} tarefas concluídas (${percentual(relatorio)}%)${faltam}`);

  const bloco = (titulo: string, itens: TarefaDoRelatorio[], comSituacao = false) => {
    if (itens.length === 0) return;
    linhas.push('', `*${titulo} (${itens.length})*`);
    for (const item of itens) {
      const prazo = item.prazo && item.situacao !== 'Concluida' ? ` · até ${diaMes(item.prazo)}` : '';
      const situacao = comSituacao ? ` · ${situacaoDaTarefa(item)}` : '';
      linhas.push(`• ${item.titulo}${prazo}${situacao}`);
      if (opcoes.incluirDescricao && item.descricao?.trim()) linhas.push(`  ${item.descricao.trim()}`);
    }
  };
  bloco(tituloComCliente(relatorio), relatorio.comCliente);
  bloco(tituloConcluidas(relatorio), relatorio.concluidas);
  bloco('Próximos passos', relatorio.proximas);
  if (opcoes.incluirAtrasadas) bloco('Em atraso', relatorio.atrasadas);
  if (opcoes.incluirLista) bloco('Todas as tarefas do período', relatorio.todas, true);
  if (relatorio.assessoria) linhas.push('', relatorio.assessoria);
  return linhas.join('\n');
}

export function linkWhatsApp(numero: string, texto: string): string {
  return `https://wa.me/${numero.replace(/\D/g, '')}?text=${encodeURIComponent(texto)}`;
}

/** CSV (separado por ponto e vírgula, como o Excel em português abre) da lista completa. */
export function csvDaLista(relatorio: RelatorioTarefas): string {
  const celula = (valor: string | number | null | undefined) => {
    const texto = String(valor ?? '');
    return /[";\n\r]/.test(texto) ? `"${texto.replace(/"/g, '""')}"` : texto;
  };
  const cabecalho = ['Evento', 'Tarefa', 'Situação', 'Prazo', 'Responsáveis', 'Prioridade', 'Checklist', 'Serviço ou etapa', 'Concluída em', 'Descrição'];
  const prioridade = { Baixa: 'Baixa', Media: 'Média', Alta: 'Alta' } as const;
  const linhas = relatorio.todas.map((item) => [
    item.evento,
    item.titulo,
    situacaoDaTarefa(item),
    dataBr(item.prazo),
    item.responsaveis.join(', '),
    prioridade[item.prioridade],
    item.checklistTotal ? `${item.checklistFeitos}/${item.checklistTotal}` : '',
    item.servico ?? item.etapa,
    dataDaConclusao(item.concluidaEm),
    item.descricao,
  ]);
  return [cabecalho, ...linhas].map((linha) => linha.map(celula).join(';')).join('\r\n');
}

/** Nome do arquivo da planilha e do PDF: "relatorio-tarefas-ana-e-bia-2026-11-30". */
export function nomeDoArquivo(relatorio: RelatorioTarefas): string {
  const base = (relatorio.evento?.nome ?? 'todos-os-eventos')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/&/g, 'e')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
  return `relatorio-tarefas-${base}${relatorio.inicio ? '-' + relatorio.inicio : ''}`;
}
