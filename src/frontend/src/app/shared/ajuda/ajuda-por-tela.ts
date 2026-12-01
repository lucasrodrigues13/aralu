import type { ActivatedRouteSnapshot } from '@angular/router';
import { ehSecaoManual, type SecaoManual } from './secoes-manual';

/**
 * Único lugar que liga tela a seção do manual (SPEC-081 §5.4). A chave é o padrão da rota (o `path` de
 * `app.routes.ts`, como `eventos/:id/convidados`), nunca a URL real: id de evento ou de conta não entra aqui.
 * O teste `ajuda-por-tela.spec.ts` confere este mapa contra as rotas da casca.
 */
export const AJUDA_POR_ROTA: Readonly<Record<string, SecaoManual>> = {
  hoje: 'tela-hoje',
  'gestao-financeira': 'tela-gestao-financeira',
  eventos: 'tela-eventos',
  'eventos/:id': 'tela-evento-resumo',
  'eventos/:id/convidados': 'tela-evento-convidados',
  'eventos/:id/fornecedores': 'tela-evento-fornecedores',
  'eventos/:id/dinheiro': 'tela-evento-financeiro',
  'eventos/:id/contratos': 'tela-evento-contratos',
  tarefas: 'tela-tarefas',
  clientes: 'tela-clientes',
  fornecedores: 'tela-fornecedores',
  agenda: 'tela-agenda',
  oportunidades: 'tela-oportunidades',
  'leads-rsvp': 'tela-leads-rsvp',
  'contratos-funil': 'tela-contratos-funil',
  'orcamentos-funil': 'tela-orcamentos-funil',
  'tarefas-funil': 'tela-tarefas-funil',
  'relatorios/funil': 'tela-relatorios-funil',
  'modelos-evento': 'tela-modelos-evento',
  'modelos-evento/:id': 'tela-modelo-evento-editor',
  contratos: 'tela-modelos-contrato',
  'modelos-briefing': 'tela-modelos-briefing',
  'modelos-roteiro': 'tela-modelos-roteiro',
  'modelos-cronograma': 'tela-modelos-cronograma',
  'modelos-inspiracoes': 'tela-modelos-inspiracoes',
  'modelos-mensagens': 'tela-modelos-mensagens',
  'modelos-servicos-funil': 'tela-modelos-servicos',
  'modelos-orcamento-funil': 'tela-modelo-orcamento',
  perfil: 'tela-perfil',
  'configuracoes/assinatura': 'tela-assinatura',
  'configuracoes/propostas': 'tela-propostas',
  'configuracoes/equipe': 'tela-assistentes',
  'configuracoes/grupos': 'tela-grupos',
  conta: 'tela-minha-conta',
};

/**
 * Modais de cadastro principal que mostram o (?) ao lado do X (SPEC-081 §5.5 e ajuste A1). O id nunca é escrito
 * direto no modal: ele lê esta constante.
 */
export const AJUDA_POR_MODAL = {
  NovoEventoDialog: 'tela-evento-cadastro',
  EventoFormPage: 'tela-evento-cadastro',
  AplicarModeloDialog: 'tela-evento-aplicar-modelo',
  LinkClienteDialog: 'tela-evento-link-cliente',
  EquipeEventoDialog: 'tela-evento-equipe-apoio',
  OportunidadeDialog: 'tela-oportunidade-cadastro',
  TarefaFormDialog: 'tela-tarefa-cadastro',
} as const satisfies Record<string, SecaoManual>;

/**
 * Rotas da casca que, por decisão, não têm (?): o próprio manual, telas de aviso, "em breve" e as internas
 * (Admin). Rotas só com `redirectTo` não contam: não mostram tela.
 */
export const ROTAS_SEM_AJUDA: readonly string[] = [
  // Relatório de tarefas (SPEC-082): a seção do manual entra com a próxima revisão do manual.
  'relatorios/tarefas',
  'ajuda',
  'ajuda/historia',
  'ajuda/:grupo',
  'ajuda/:grupo/:tela',
  'modelos',
  'sem-acesso',
  'conta-bloqueada',
  'anexos',
  'equipe',
  'aniversarios',
  'admin',
  'admin/planos',
  'admin/convites',
  'admin/contas/:contaId',
];

/**
 * Seção do (?) da topbar para a rota atual: desce até a rota mais funda e usa o padrão (`routeConfig.path`).
 * Nunca olha a URL real, então nenhum parâmetro (id do evento, da conta) chega ao link.
 */
export function secaoDaRota(raiz: ActivatedRouteSnapshot): SecaoManual | null {
  let atual = raiz;
  while (atual.firstChild) {
    atual = atual.firstChild;
  }
  const padrao = atual.routeConfig?.path;
  if (padrao === undefined || !Object.prototype.hasOwnProperty.call(AJUDA_POR_ROTA, padrao)) {
    return null;
  }
  const secao = AJUDA_POR_ROTA[padrao];
  return ehSecaoManual(secao) ? secao : null;
}
