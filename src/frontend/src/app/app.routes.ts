import { Routes } from '@angular/router';
import { alteracoesNaoSalvasGuard } from './core/alteracoes-nao-salvas.guard';
import { adminGuard, authGuard, donaGuard, financeiroGuard, moduloGuard } from './core/auth.guard';

export const routes: Routes = [
  { path: 'rsvp/:token', title: 'Confirmação de presença', loadComponent: () => import('./pages/rsvp/rsvp.page').then((m) => m.RsvpPage) },
  { path: 'proposta/:token', title: 'Proposta', loadComponent: () => import('./pages/proposta-publica/proposta-publica.page').then((m) => m.PropostaPublicaPage) },
  { path: 'briefing/:token', title: 'Briefing', loadComponent: () => import('./pages/briefing-publico/briefing-publico.page').then((m) => m.BriefingPublicoPage) },
  { path: 'cliente/:token', title: 'Área do cliente', loadComponent: () => import('./pages/link-cliente/link-cliente.page').then((m) => m.LinkClientePage) },
  { path: 'equipe/:token', title: 'Equipe do evento', loadComponent: () => import('./pages/equipe-publica/equipe-publica.page').then((m) => m.EquipePublicaPage) },
  { path: 'equipe/:token/portaria', title: 'Portaria', loadComponent: () => import('./pages/portaria/portaria.page').then((m) => m.PortariaPage) },
  {
    path: 'lead/:contaId', title: 'Fale com a assessoria',
    loadComponent: () => import('./pages/lead-publico/lead-publico.page').then((m) => m.LeadPublicoPage),
  },
  { path: '', pathMatch: 'full', redirectTo: 'entrar' },
  { path: 'entrar', title: 'Entrar', loadComponent: () => import('./pages/entrar/entrar.page').then((m) => m.EntrarPage) },
  { path: 'cadastro', title: 'Criar conta', loadComponent: () => import('./pages/cadastro/cadastro.page').then((m) => m.CadastroPage) },
  { path: 'termos-de-uso', title: 'Termos de uso', loadComponent: () => import('./pages/legal/termos-de-uso.page').then((m) => m.TermosDeUsoPage) },
  {
    path: 'politica-de-privacidade', title: 'Política de privacidade',
    loadComponent: () => import('./pages/legal/politica-de-privacidade.page').then((m) => m.PoliticaDePrivacidadePage),
  },
  {
    path: 'confirmar-email', title: 'Confirmar e-mail',
    loadComponent: () => import('./pages/confirmar-email/confirmar-email.page').then((m) => m.ConfirmarEmailPage),
  },
  {
    path: 'reenviar-confirmacao', title: 'Reenviar confirmação',
    loadComponent: () => import('./pages/reenviar/reenviar.page').then((m) => m.ReenviarPage),
  },
  {
    path: 'esqueci-senha', title: 'Esqueci a senha',
    loadComponent: () => import('./pages/esqueci-senha/esqueci-senha.page').then((m) => m.EsqueciSenhaPage),
  },
  {
    path: 'convite', title: 'Convite para a equipe',
    loadComponent: () => import('./pages/assistentes/convite-assistente.page').then((m) => m.ConviteAssistentePage),
  },
  {
    // Links de convite enviados antes da SPEC-062.
    path: 'convite-assistente', title: 'Convite para a equipe',
    loadComponent: () => import('./pages/assistentes/convite-assistente.page').then((m) => m.ConviteAssistentePage),
  },
  {
    path: 'redefinir-senha', title: 'Redefinir senha',
    loadComponent: () => import('./pages/redefinir-senha/redefinir-senha.page').then((m) => m.RedefinirSenhaPage),
  },
  {
    path: '',
    canActivate: [authGuard],
    loadComponent: () => import('./layout/casca.component').then((m) => m.CascaComponent),
    children: [
      { path: 'hoje', title: 'Hoje', loadComponent: () => import('./pages/hoje/hoje.page').then((m) => m.HojePage) },
      { path: 'painel', redirectTo: 'hoje', pathMatch: 'full' },
      { path: 'perfil', title: 'Perfil da assessoria', canActivate: [donaGuard], loadComponent: () => import('./pages/perfil/perfil.page').then((m) => m.PerfilPage) },
      { path: 'eventos', title: 'Eventos', canActivate: [moduloGuard('Eventos')], loadComponent: () => import('./pages/eventos/eventos.page').then((m) => m.EventosPage) },
      // Novo e Editar evento abrem em modal (docs/design-system.md, 1). As rotas antigas voltam para a lista ou para o evento.
      { path: 'eventos/novo', redirectTo: 'eventos', pathMatch: 'full' },
      { path: 'eventos/:id', title: 'Resumo do evento', canActivate: [moduloGuard('Eventos')], loadComponent: () => import('./pages/eventos/evento-home.page').then((m) => m.EventoHomePage) },
      { path: 'eventos/:id/editar', redirectTo: 'eventos/:id', pathMatch: 'full' },
      // A aba Tarefas foi para o Resumo (SPEC-051); o endereço antigo continua valendo.
      { path: 'eventos/:id/tarefas', redirectTo: 'eventos/:id', pathMatch: 'full' },
      { path: 'eventos/:id/fornecedores', title: 'Fornecedores do evento', canActivate: [moduloGuard('Fornecedores')], loadComponent: () => import('./pages/eventos/evento-fornecedores.page').then((m) => m.EventoFornecedoresPage) },
      { path: 'eventos/:id/contratos', title: 'Contratos do evento', loadComponent: () => import('./pages/eventos/evento-contratos.page').then((m) => m.EventoContratosPage) },
      { path: 'contratos', title: 'Modelos de Contrato', canActivate: [donaGuard], loadComponent: () => import('./pages/contratos/contratos.page').then((m) => m.ContratosPage) },
      { path: 'eventos/:id/dinheiro', title: 'Financeiro do evento', canActivate: [financeiroGuard], loadComponent: () => import('./pages/dinheiro/evento-dinheiro.page').then((m) => m.EventoDinheiroPage) },
      { path: 'eventos/:id/convidados', title: 'Convidados do evento', canActivate: [moduloGuard('Convidados')], loadComponent: () => import('./pages/convidados/convidados.page').then((m) => m.ConvidadosPage) },
      { path: 'tarefas', title: 'Tarefas', canActivate: [moduloGuard('Tarefas')], loadComponent: () => import('./pages/tarefas/tarefas.page').then((m) => m.TarefasPage) },
      { path: 'clientes', title: 'Clientes', canActivate: [moduloGuard('Clientes')], loadComponent: () => import('./pages/clientes/clientes.page').then((m) => m.ClientesPage) },
      { path: 'convidados', redirectTo: 'eventos', pathMatch: 'full' },
      { path: 'gestao-financeira', title: 'Gestão Financeira', canActivate: [financeiroGuard], loadComponent: () => import('./pages/gestao-financeira/gestao-financeira.page').then((m) => m.GestaoFinanceiraPage) },
      // Configurações (SPEC-062 §13): só o Dono.
      { path: 'configuracoes/equipe', title: 'Assistentes', canActivate: [donaGuard], loadComponent: () => import('./pages/assistentes/assistentes.page').then((m) => m.AssistentesPage) },
      { path: 'configuracoes/grupos', title: 'Grupos de acesso', canActivate: [donaGuard], loadComponent: () => import('./pages/grupos/grupos.page').then((m) => m.GruposPage) },
      { path: 'assistentes', redirectTo: 'configuracoes/equipe', pathMatch: 'full' },
      // Manual de Uso: começo (a história resumida), a história completa e uma página por área e por tela.
      { path: 'ajuda', title: 'Comece por aqui', loadComponent: () => import('./pages/ajuda/manual-inicio.page').then((m) => m.ManualInicioPage) },
      { path: 'ajuda/historia', title: 'História completa', loadComponent: () => import('./pages/ajuda/manual.page').then((m) => m.ManualPage) },
      { path: 'ajuda/:grupo', title: 'Manual de Uso', loadComponent: () => import('./pages/ajuda/manual-area.page').then((m) => m.ManualAreaPage) },
      { path: 'ajuda/:grupo/:tela', title: 'Manual de Uso', loadComponent: () => import('./pages/ajuda/manual-tela.page').then((m) => m.ManualTelaPage) },
      { path: 'sem-acesso', title: 'Sem acesso', loadComponent: () => import('./pages/atalhos/sem-acesso.page').then((m) => m.SemAcessoPage) },
      { path: 'conta-bloqueada', title: 'Conta bloqueada', loadComponent: () => import('./pages/conta-bloqueada/conta-bloqueada.page').then((m) => m.ContaBloqueadaPage) },
      { path: 'configuracoes/assinatura', title: 'Assinatura', canActivate: [donaGuard], loadComponent: () => import('./pages/assinatura/assinatura.page').then((m) => m.AssinaturaPage) },
      { path: 'configuracoes/propostas', title: 'Propostas', canActivate: [donaGuard], loadComponent: () => import('./pages/configuracoes-propostas/configuracoes-propostas.page').then((m) => m.ConfiguracoesPropostasPage) },
      { path: 'anexos', title: 'Anexos', loadComponent: () => import('./pages/atalhos/em-breve.page').then((m) => m.EmBrevePage) },
      { path: 'equipe', title: 'Equipe', loadComponent: () => import('./pages/atalhos/em-breve.page').then((m) => m.EmBrevePage) },
      { path: 'aniversarios', title: 'Aniversários', loadComponent: () => import('./pages/atalhos/em-breve.page').then((m) => m.EmBrevePage) },
      { path: 'modelos', title: 'Modelos', loadComponent: () => import('./pages/modelos/modelos.page').then((m) => m.ModelosPage) },
      {
        path: 'modelos-evento', title: 'Modelos de Evento', canActivate: [moduloGuard('Modelos')],
        loadComponent: () => import('./pages/modelos-evento/modelos-evento.page').then((m) => m.ModelosEventoPage),
      },
      {
        path: 'modelos-evento/:id', title: 'Modelo de evento', canActivate: [moduloGuard('Modelos')], canDeactivate: [alteracoesNaoSalvasGuard],
        loadComponent: () => import('./pages/modelos-evento/modelo-evento-editor.page').then((m) => m.ModeloEventoEditorPage),
      },
      {
        path: 'modelos-briefing', title: 'Modelos de Briefing', canActivate: [moduloGuard('Modelos')],
        loadComponent: () => import('./pages/modelos-briefing/modelos-briefing.page').then((m) => m.ModelosBriefingPage),
      },
      {
        path: 'modelos-roteiro', title: 'Modelos de Roteiro', canActivate: [moduloGuard('Modelos')],
        loadComponent: () => import('./pages/modelos-roteiro/modelos-roteiro.page').then((m) => m.ModelosRoteiroPage),
      },
      {
        path: 'modelos-cronograma', title: 'Modelos de Cronograma', canActivate: [moduloGuard('Modelos')],
        loadComponent: () => import('./pages/modelos-cronograma/modelos-cronograma.page').then((m) => m.ModelosCronogramaPage),
      },
      {
        path: 'modelos-inspiracoes', title: 'Modelos de Inspirações', canActivate: [moduloGuard('Modelos')],
        loadComponent: () => import('./pages/modelos-inspiracoes/modelos-inspiracoes.page').then((m) => m.ModelosInspiracoesPage),
      },
      {
        path: 'modelos-mensagens', title: 'Modelos de Mensagens', canActivate: [moduloGuard('Modelos')],
        loadComponent: () => import('./pages/modelos-mensagens/modelos-mensagens.page').then((m) => m.ModelosMensagensPage),
      },
      {
        path: 'fornecedores', title: 'Serviços e Fornecedores', canActivate: [moduloGuard('Fornecedores')],
        loadComponent: () => import('./pages/fornecedores/fornecedores.page').then((m) => m.FornecedoresPage),
      },
      { path: 'agenda', title: 'Minha Agenda', canActivate: [moduloGuard('Agenda')], loadComponent: () => import('./pages/agenda/agenda.page').then((m) => m.AgendaPage) },
      {
        path: 'oportunidades', title: 'Oportunidades', canActivate: [moduloGuard('Funil')],
        loadComponent: () => import('./pages/oportunidades/oportunidades.page').then((m) => m.OportunidadesPage),
      },
      {
        path: 'leads-rsvp', title: 'Oportunidades de RSVP', canActivate: [moduloGuard('Funil')],
        loadComponent: () => import('./pages/leads-rsvp/leads-rsvp.page').then((m) => m.LeadsRsvpPage),
      },
      {
        path: 'contratos-funil', title: 'Contratos', canActivate: [moduloGuard('OrcamentosContratos')],
        loadComponent: () => import('./pages/contratos-funil/contratos-funil.page').then((m) => m.ContratosFunilPage),
      },
      {
        path: 'orcamentos-funil', title: 'Orçamentos', canActivate: [moduloGuard('OrcamentosContratos')],
        loadComponent: () => import('./pages/orcamentos-funil/orcamentos-funil.page').then((m) => m.OrcamentosFunilPage),
      },
      {
        path: 'tarefas-funil', title: 'Tarefas do Funil', canActivate: [moduloGuard('Funil')],
        loadComponent: () => import('./pages/tarefas-funil/tarefas-funil.page').then((m) => m.TarefasFunilPage),
      },
      // Grupo Relatórios (SPEC-082 §12.1). O endereço antigo dos relatórios do funil leva para o novo, com o ?relatorio=.
      { path: 'relatorios', redirectTo: 'relatorios/tarefas', pathMatch: 'full' },
      { path: 'relatorios-funil', redirectTo: 'relatorios/funil', pathMatch: 'full' },
      {
        path: 'relatorios/tarefas', title: 'Relatório de tarefas', canActivate: [moduloGuard('Tarefas')],
        loadComponent: () => import('./pages/relatorios/relatorio-tarefas.page').then((m) => m.RelatorioTarefasPage),
      },
      {
        path: 'relatorios/funil', title: 'Relatório do funil', canActivate: [moduloGuard('Funil')],
        loadComponent: () => import('./pages/relatorios-funil/relatorios-funil.page').then((m) => m.RelatoriosFunilPage),
      },
      {
        path: 'modelos-servicos-funil', title: 'Modelos de Serviços', canActivate: [moduloGuard('Funil')],
        loadComponent: () => import('./pages/modelos-funil/modelos-funil.page').then((m) => m.ModelosServicosFunilPage),
      },
      {
        path: 'modelos-orcamento-funil', title: 'Modelo de Orçamento', canActivate: [moduloGuard('OrcamentosContratos')],
        loadComponent: () => import('./pages/modelos-funil/modelos-funil.page').then((m) => m.ModelosOrcamentoFunilPage),
      },
      { path: 'conta', title: 'Minha conta', loadComponent: () => import('./pages/conta/area-usuario.page').then((m) => m.AreaUsuarioPage) },
      {
        path: 'admin', title: 'Início Admin',
        canActivate: [adminGuard],
        loadComponent: () => import('./pages/admin/area-admin.page').then((m) => m.AreaAdminPage),
      },
      { path: 'admin/planos', title: 'Planos', canActivate: [adminGuard], loadComponent: () => import('./pages/admin/planos-admin.page').then((m) => m.PlanosAdminPage) },
      { path: 'admin/convites', title: 'Convites', canActivate: [adminGuard], loadComponent: () => import('./pages/admin/convites-admin.page').then((m) => m.ConvitesAdminPage) },
      { path: 'admin/modelos-globais', title: 'Modelos globais', canActivate: [adminGuard], loadComponent: () => import('./pages/admin/modelos-globais-admin.page').then((m) => m.ModelosGlobaisAdminPage) },
      { path: 'admin/contas/:contaId', title: 'Conta', canActivate: [adminGuard], loadComponent: () => import('./pages/admin/conta-admin.page').then((m) => m.ContaAdminPage) },
    ],
  },
];
