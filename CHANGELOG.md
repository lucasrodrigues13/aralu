# Changelog

Todas as mudanças relevantes da Aralu, por versão. Formato baseado em [Keep a Changelog](https://keepachangelog.com/pt-BR/1.1.0/) e versionamento semântico (MAJOR.MINOR.PATCH). O passo a passo está na skill `.claude/skills/versao-release`.

## [2.0.0] - 2026-12-04

### Adicionado
- Modelos Aralu: modelos prontos da plataforma em cada tela de modelo (evento, contrato, briefing, roteiro, cronograma, inspirações, mensagens, serviços e orçamento). A assinante vê em somente leitura e copia para a conta dela com "Usar este modelo"; a cópia é dela e o original não muda (SPEC-084).
- Admin: tela Modelos globais, para criar, publicar e despublicar os modelos da plataforma (SPEC-084).
- Etapas nas tarefas do modelo de evento e do evento, com a visão por serviço na aba de tarefas (SPEC-083).
- Relatórios: grupo Relatórios no menu, relatório de tarefas para a cliente e planilhas .xlsx com a identidade visual (SPEC-082).
- Manual de Uso no menu e botão de ajuda em cada tela, que abre o manual na seção da tela (SPEC-080, 081).
- Busca geral (Ctrl+K), ícones novos, tabelas em cartões no celular e menu lateral mais estreito e recolhível.
- Assinatura: estorno no prazo de arrependimento de 7 dias e convite de cadastro com plano e desconto em % ou R$ (SPEC-070).
- Evento: aviso ao casal quando muda data, horário ou local; tipo de evento "Outro" com nome livre; nome do evento na edição.
- Contratos: contrato de modelo Word em PDF e arquivo assinado anexado ao contrato do funil.
- Financeiro: nova cobrança na Gestão Financeira. Hoje: os cartões abrem a lista já filtrada.
- Conta: força da senha e regras à vista. Tarefas: o cliente responsável vê a tarefa, e a criação ficou mais rápida.

### Alterado
- Visual da marca: cores, tipografia e tamanhos com contraste WCAG AA, título por tela e navegação por teclado.
- Editor de modelo de evento salva sozinho, sem botão "Salvar".

### Corrigido
- Salvar um modelo de briefing, roteiro ou cronograma que já tinha perguntas ou itens dava erro.
- PDF do contrato Word com o fundo até as bordas e número de página; imagem do Word não some mais na prévia.
- Aviso de mudança do evento não para no primeiro destinatário com falha.

### Segurança
- O arquivo só abre para quem tem a permissão do recurso a que ele pertence.
- Rota de validação de saque do Asaas, que recusa todo saque.

## [1.0.2] - 2026-11-30

### Alterado
- Pré-lançamento: app.aralu.com.br mostra a tela "Lançamento em breve" e o /api de aralu.com.br responde 503, então ninguém se cadastra em produção nem dispara chamada ao Asaas até o banco ser zerado. A landing continua no ar.

## [1.0.1] - 2026-11-28

### Corrigido
- aralu.com.br passa a abrir a landing page em vez de redirecionar para o app; se a landing estiver fora do ar, o endereço leva ao app (SPEC-068, 069).

## [1.0.0] - 2026-11-28

Primeira versão em produção.

### Adicionado
- Conta da assessoria com cadastro, login, trial de 14 dias, assinatura pelo Asaas (cartão e Pix), upgrade de plano pro rata e equipe com grupos e permissões por módulo (SPEC-001, 005, 062, 065).
- Clientes com cadastro completo, documento único e link do cliente com código de acesso, sem login (SPEC-006, 009, 037, 060, 063).
- Eventos com cadastro completo, tarefas, equipe, resumo com estatísticas e gráficos de orçamento (SPEC-002, 003, 008, 011, 047, 051, 067).
- Convites, convidados e RSVP com prazo, formulário único, cadastro de convites pelo cliente e importação por planilha (SPEC-004, 010, 021, 052, 054, 059).
- Portaria do evento com check-in na lista de convites (SPEC-058).
- Funil comercial: oportunidades, estágios, tarefas, relatórios, orçamentos com parcelas, propostas com validade configurável e página de aceite (SPEC-020, 023, 024, 025, 031, 042, 049, 057, 061, 064).
- Contratos com modelos por tags, prévia ao vivo, logo e fundo, e assinatura eletrônica (SPEC-022, 028, 030, 033, 039, 050, 053, 055, 056).
- Financeiro: dinheiro do evento, parcelas por documento, parcelas do mês e atrasadas, pagamentos a fornecedores e link financeiro do cliente (SPEC-029, 040, 041, 043, 044, 046).
- Serviços e fornecedores, contratação e contratos de fornecedor no evento (SPEC-018, 026, 045, 048).
- Modelos de evento, briefing (preenchido pelo cliente), roteiro, cronograma, inspirações e mensagens (SPEC-012 a 017, 027, 066).
- Minha agenda, dashboards, assistentes e menu lateral (SPEC-007, 019, 032, 035).
- Landing page em aralu.com.br e app em app.aralu.com.br (SPEC-068, 069).

### Segurança
- Correções da auditoria OWASP Top 10: revogação de sessão, política de senha, limite de login e de formulários públicos, cabeçalhos de segurança, cadeia de build fixada, limpeza de HTML do contrato e eventos de segurança no log.
