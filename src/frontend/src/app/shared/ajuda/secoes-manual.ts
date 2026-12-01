/**
 * Lista oficial dos ids de seção do manual (SPEC-080 §5.6): `guia-*` (grupos) e `tela-*` (telas e funções), com o título
 * de cada uma. O id é fixo: trocar o título de uma tela não troca o id, e id publicado não se apaga nem se renomeia.
 * O teste `secoes-manual.spec.ts` confere esta lista contra `public/manual/index.html`. A ajuda contextual (SPEC-081)
 * só aceita ids deste tipo.
 */
export const SECOES_MANUAL = {
  'guia-principal': 'Principal',
  'tela-hoje': 'Hoje',
  'tela-gestao-financeira': 'Gestão Financeira',
  'guia-gestao-eventos': 'Gestão de Eventos',
  'tela-eventos': 'Eventos',
  'tela-evento-cadastro': 'Função: cadastrar e editar evento',
  'tela-tarefas': 'Tarefas',
  'tela-tarefa-cadastro': 'Função: nova e editar tarefa',
  'tela-clientes': 'Clientes',
  'tela-fornecedores': 'Serviços e Fornecedores',
  'guia-evento': 'O evento por dentro',
  'tela-evento-resumo': 'Resumo do evento',
  'tela-evento-aplicar-modelo': 'Função: aplicar modelo',
  'tela-evento-link-cliente': 'Função: link do cliente',
  'tela-evento-equipe-apoio': 'Função: equipe de apoio',
  'tela-evento-convidados': 'Convidados do evento',
  'tela-evento-fornecedores': 'Fornecedores do evento',
  'tela-evento-financeiro': 'Financeiro do evento',
  'tela-evento-contratos': 'Contratos do evento',
  'guia-agenda': 'Agenda',
  'tela-agenda': 'Minha Agenda',
  'guia-funil': 'Funil de Vendas',
  'tela-oportunidades': 'Oportunidades',
  'tela-oportunidade-cadastro': 'Função: nova e editar oportunidade',
  'tela-leads-rsvp': 'Oportunidades de RSVP',
  'tela-contratos-funil': 'Contratos',
  'tela-orcamentos-funil': 'Orçamentos',
  'tela-tarefas-funil': 'Tarefas do Funil',
  'guia-relatorios': 'Relatórios',
  'tela-relatorios-tarefas': 'Relatório de tarefas',
  'tela-relatorios-funil': 'Relatório do funil',
  'guia-modelos': 'Modelos',
  'tela-modelos-evento': 'Modelos de Evento',
  'tela-modelo-evento-editor': 'Função: editor do modelo de evento',
  'tela-modelos-contrato': 'Modelos de Contrato',
  'tela-modelos-briefing': 'Modelos de Briefing',
  'tela-modelos-roteiro': 'Modelos de Roteiro',
  'tela-modelos-cronograma': 'Modelos de Cronograma',
  'tela-modelos-inspiracoes': 'Modelos de Inspirações',
  'tela-modelos-mensagens': 'Modelos de Mensagens',
  'tela-modelos-servicos': 'Modelos de Serviços',
  'tela-modelo-orcamento': 'Modelo de Orçamento',
  'guia-configuracoes': 'Configurações e conta',
  'tela-perfil': 'Perfil da assessoria',
  'tela-assinatura': 'Assinatura',
  'tela-propostas': 'Propostas',
  'tela-assistentes': 'Assistentes',
  'tela-grupos': 'Grupos de acesso',
  'tela-minha-conta': 'Minha conta, senha e aparência',
  'guia-publicas': 'O que o cliente, o convidado e a equipe veem',
  'tela-acesso': 'Criar conta, entrar e recuperar a senha',
  'tela-publica-lead': 'Formulário de contato',
  'tela-publica-proposta': 'Proposta por link',
  'tela-publica-briefing': 'Briefing preenchido pelo cliente',
  'tela-publica-cliente': 'Link do cliente',
  'tela-publica-rsvp': 'Confirmação de presença (RSVP)',
  'tela-publica-equipe': 'Link da equipe de apoio e portaria',
} as const;

export type SecaoManual = keyof typeof SECOES_MANUAL;

/** Confere contra a lista fechada: só id desta lista chega ao iframe do manual (SPEC-081 §5.8). */
export function ehSecaoManual(valor: unknown): valor is SecaoManual {
  return typeof valor === 'string' && Object.prototype.hasOwnProperty.call(SECOES_MANUAL, valor);
}
