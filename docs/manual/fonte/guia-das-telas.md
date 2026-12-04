# Guia das telas: conteúdo para o `index.html` (SPEC-080)

Texto final das seções do **Guia das telas**, escrito pelo ui-ux-design em 28/11/2026. O dev-frontend cola cada seção no molde da SPEC-080 §5.3 (`section.tela`, `p.onde`, `bloco objetivo`, `h3.sub` + `ul.funcoes`, `bloco contexto`, `p.passo`). Os nomes de botão entre aspas simples viram `span.ui`. Os ids e a ordem são os da SPEC-080 §5.4. A história e os dados são os do manual (Helena, Ateliê Flor de Lis, Beatriz e Gustavo). Nada aqui é dado real.

Os nomes de tela e de botão são os da "Padronização de interface" do `pendencias.md` ("Novo serviço", "Importar planilha", "Nova tarefa" no funil, "Vou" / "Não vou" no RSVP) e, desde 29/11/2026 (aprovação do dono), também os das seções Design dos cards #84 a #98, que ainda estão em PR. O fim do arquivo lista o que veio de cada card, para o qa conferir quando ele entrar na staging.

---

## Textos fora das seções

**"Como usar este manual", parágrafo novo** (depois do parágrafo "Siga os capítulos na ordem…"):

> Você também pode ir direto ao **Guia das telas**: uma seção curta para cada tela, com para que ela serve, o que dá para fazer e um exemplo da história. Em cada tela da Aralu, o botão **(?)** no topo abre a seção dela numa janela por cima da tela, sem perder o que você estava preenchendo.

(A última frase só entra junto com a SPEC-081, card #95, que abre a ajuda em modal por decisão do dono. Sem ela, o parágrafo para em "exemplo da história".)

**Abertura do Guia** (logo abaixo do primeiro `h1` do Guia, antes de `guia-principal`):

> O Guia das telas é para consulta. Cada seção diz onde a tela fica, quem vê, para que ela serve, o que dá para fazer nela e traz um exemplo da história da Helena. O passo a passo completo está no capítulo indicado no fim da seção.

**Capítulo complementar B**, que vira uma linha (ver a seção Design da SPEC-080, D2):

> O que este capítulo explicava (Minha conta, senha, modo escuro, menu e barra do celular) agora está no Guia das telas, em [Minha conta, senha e aparência](#tela-minha-conta).

**Capítulo complementar C**, que vira uma linha:

> As ações deste capítulo agora estão no Guia das telas, cada uma na seção da tela em que acontece. Comece por [Eventos](#tela-eventos), [Clientes](#tela-clientes) e [Modelos de Evento](#tela-modelos-evento).

---

## Principal (`guia-principal`)

### `tela-hoje` · Hoje

- **Onde:** Principal › Hoje. **Quem vê:** todas as pessoas da conta. Os cartões de dinheiro só aparecem para quem vê o Financeiro.
- **Para que serve:** mostrar, logo ao entrar, o que pede atenção hoje em todos os eventos e no funil.
- **O que dá para fazer:**
  - 'Configure sua conta': atalhos para o perfil, a chave Pix e o primeiro contrato. 'Pular' deixa para depois.
  - 'Tarefas para hoje', 'Tarefas atrasadas' e 'Tarefas dos próximos 7 dias' (de hoje até daqui a 7 dias, nunca a semana do calendário): cada cartão abre a lista de Tarefas já no período dele.
  - 'Cobranças a fazer': parcelas de clientes atrasadas ou que vencem nos próximos 7 dias.
  - 'Respostas de convidados': abre os eventos com convidados sem resposta.
  - 'Pagar a fornecedores': parcelas a fornecedores que vencem nos próximos 7 dias, com a lista num bloco na própria Hoje.
  - 'Retornos do funil': quem você combinou de procurar. 'Retornei' marca a próxima data.
  - 'Próximo evento', 'Carteira' (eventos em andamento) e os números do funil.
- **Exemplo prático:** em 25/11/2026, a Helena abre a Hoje e vê o retorno da Beatriz marcado para as 10:00 em Retornos do funil. Depois da ligação, ela toca em 'Retornei' e marca a próxima data. Em dezembro, a entrada de R$ 5.400,00 da Beatriz aparece em Cobranças a fazer.
- **Passo a passo completo:** [capítulo 1, A tela Hoje](#cap-01) e [8.4, O retorno na tela Hoje](#cap-08-4).

### `tela-gestao-financeira` · Gestão Financeira

- **Onde:** Principal › Gestão Financeira. **Quem vê:** o Dono e os grupos com o módulo Financeiro.
- **Para que serve:** acompanhar o que os clientes pagam à assessoria: cada contrato, quanto já entrou e quanto falta. Os pagamentos a fornecedores ficam na aba Financeiro de cada evento.
- **O que dá para fazer:**
  - Cartões 'A receber no mês', 'Atrasadas', 'Contratado', 'Recebido' e 'A receber'.
  - 'Situação' e 'Buscar' filtram a lista. Os cartões do topo não mudam com o filtro.
  - 'Parcelas do contrato': 'Cobrar' abre o WhatsApp com o texto de cobrança e a chave Pix; 'Recebi' registra o pagamento, inteiro ou em partes; 'Desfazer último recebimento' corrige um registro errado.
  - 'Parcelar contrato' ou 'Refazer parcelamento', enquanto não houver recebimento. Uma parcela é à vista.
  - 'Nova cobrança': lança o valor e as parcelas de um cliente fechado fora do funil (evento opcional, cliente ou 'Criar novo cliente', 'Valor total', parcelamento e a prévia das parcelas), com 'Lançar cobrança'. A linha mostra "Lançado aqui em" e a data.
- **Exemplo prático:** em 10/12/2026 vence a entrada da Beatriz. A Helena toca em 'Cobrar', o WhatsApp abre com a chave Pix do Ateliê e, quando o Pix cai, ela registra R$ 5.400,00 em 'Recebi'. O contrato fica com saldo de R$ 12.600,00.
- **Passo a passo completo:** [capítulo 14, Gestão Financeira](#cap-14) e [23.1, Fechar as contas](#cap-23-1).

---

## Gestão de Eventos (`guia-gestao-eventos`)

### `tela-eventos` · Eventos

- **Onde:** Gestão de Eventos › Eventos. **Quem vê:** o Dono e os grupos com o módulo Eventos. Quem está num grupo que vê "só os eventos em que a pessoa está atribuída" vê só esses.
- **Para que serve:** reunir todos os eventos da assessoria, separados por situação, e levar a cada um deles.
- **O que dá para fazer:**
  - 'Novo evento': cria o evento só com o tipo e o nome (ver [cadastrar e editar evento](#tela-evento-cadastro)).
  - Filtro 'Em andamento', 'Concluído' e 'Cancelado'.
  - Filtros 'Nome', 'Tipo', 'De' / 'Até' e 'Tag'. 'Filtrar' aplica e 'Limpar' desfaz.
  - 'Ver estatísticas', ao lado de 'Novo evento': os números dos eventos da assessoria. 'Voltar para a lista' volta aos eventos.
  - O nome do evento abre o Resumo dele.
  - 'Anexos', 'Equipe escalada' e 'Lembretes de aniversários', no topo, ainda estão em desenvolvimento.
- **Exemplo prático:** depois do casamento, a Helena conclui o evento da Beatriz e ele passa de 'Em andamento' para 'Concluído'. Para rever os casamentos ao ar livre do ano, ela filtra pela tag "jardim".
- **Passo a passo completo:** [15.1, Criar o evento](#cap-15-1), [23.3, Concluir o evento](#cap-23-3) e [23.4, Relatórios e estatísticas](#cap-23-4).

### `tela-evento-cadastro` · Função: cadastrar e editar evento

- **Para que serve:** criar o evento com o mínimo e completar depois, com calma, as informações, os detalhes e os locais.
- **O que dá para fazer:**
  - 'Novo evento': tipo, nome, data, horário, convidados, locais e o cliente. O campo 'Cliente' escolhe um cliente cadastrado ou cria um novo ali mesmo. Só o tipo e o nome são obrigatórios.
  - Tipo 'Outro': para o que não está na lista, escreva o tipo em 'Qual tipo de evento?' (até 40 caracteres, como "Bodas de prata"). O nome livre aparece no lugar do tipo, e o evento usa os campos comuns, com um local só ('Local do evento').
  - Vindo de uma oportunidade contratada, 'Criar evento' já traz tipo, nome, data, horário, convidados, locais e o cliente.
  - 'Editar', no Resumo: abas 'Informações gerais', 'Detalhes', 'Cerimônia' e 'Recepção' (as abas de local mudam com o tipo do evento). No topo de 'Informações gerais' fica o 'Nome do evento', obrigatório, que renomeia o evento. No casamento, logo abaixo, 'Nomes do casal' ('Nome 1' e 'Nome 2'), opcionais, que não mudam o nome do evento. Depois vêm foto, orçamento, URL do site, tags, 'Salvar na agenda' e 'Assistentes do evento'.
  - Ao mudar a data, a Aralu pergunta se deve mover as tarefas com data exata. As de prazo relativo acompanham sozinhas.
- **Exemplo prático:** a Helena cria o casamento pelo botão 'Criar evento' da oportunidade, e a data de 15/05/2027 e os dois locais já vêm preenchidos. Depois, em 'Editar', o 'Nome 1' já vem com a Beatriz, cliente do evento; ela preenche o 'Nome 2' com Gustavo Ramos, o orçamento de R$ 150.000,00 do casal e os padrinhos.
- **Passo a passo completo:** [15.1, Criar o evento](#cap-15-1) e [15.3, Editar informações](#cap-15-3).

### `tela-tarefas` · Tarefas

- **Onde:** Gestão de Eventos › Tarefas. **Quem vê:** o Dono e os grupos com o módulo Tarefas.
- **Para que serve:** ver as tarefas de todos os eventos num lugar só, para planejar a semana sem abrir evento por evento.
- **O que dá para fazer:**
  - Atalhos 'Todas', 'Atrasadas', 'Hoje' e 'Próximos 7 dias': com um período escolhido, a lista mostra só tarefas não concluídas de eventos em andamento.
  - 'Nova tarefa', ao lado dos atalhos: cria a tarefa escolhendo o evento na própria janela.
  - Filtros 'Situação', 'Evento', 'Responsável', 'Serviço' (lista também as etapas), 'Prazo de' / 'Prazo até' e 'Tag'.
  - Visões 'Lista', 'Quadro por situação' e 'Quadro por dia'. No Quadro por dia, cada cartão mostra o evento e a etiqueta 'Atrasada', quando for o caso.
  - Abrir a checklist de uma tarefa e marcar os itens na própria lista.
  - O nome do evento leva ao Resumo dele.
- **Exemplo prático:** numa segunda-feira, a Helena abre Tarefas no 'Quadro por dia' e vê o que vence na semana em todos os casamentos. "Escolher vestido da noiva", do casamento da Beatriz, aparece entre as atrasadas.
- **Passo a passo completo:** [16.3, Tarefas de todos os eventos e a agenda](#cap-16-3).

### `tela-tarefa-cadastro` · Função: nova e editar tarefa

(Seção pedida pela SPEC-081, card #95, Design D3 e ajuste A1. Entra na tabela 5.4 da SPEC-080 logo depois de `tela-tarefas`.)

- **Para que serve:** registrar o que precisa ser feito, até quando e por quem, com uma checklist quando a tarefa tem várias partes.
- **O que dá para fazer:**
  - 'Título': o cursor já começa nele, e Enter cria a tarefa.
  - 'Prazo', num toque: 'Sem prazo', 'Hoje', 'Amanhã', 'Outra data' ou 'Relativo ao evento' (quantidade, unidade e antes ou depois). O prazo relativo acompanha a data do evento.
  - 'Responsável', num toque: 'Eu', 'Cliente', 'Eu e cliente', 'Assistentes' ou 'Escolher' (pessoas pelo nome). Para quem é da equipe, aparece também 'Dona da conta'.
  - 'Visibilidade': com Cliente entre os responsáveis, "Só eu" não pode ser usada, e a janela troca para "Cliente" mostrando o motivo.
  - 'Prioridade', 'Situação' (na edição), 'Serviço ou etapa' (um ou outro; a tarefa ligada a um serviço é concluída sozinha quando o fornecedor é contratado, e a etapa só agrupa) e 'Descrição'.
  - 'Checklist': 'Adicionar item', cada um com data e responsável próprios.
  - 'Criar tarefa' ou, na edição, 'Salvar tarefa'. O mesmo formulário serve para as tarefas do modelo de evento, só com prazo relativo.
- **Exemplo prático:** a Beatriz ainda não escolheu o vestido. A Helena cria "Escolher vestido da noiva", com 'Eu' como responsável, prioridade Alta e a checklist dos ateliês Maria Bonita, Seda Pura e Véu de Noiva.
- **Passo a passo completo:** [16.1, Nova tarefa com checklist](#cap-16-1).

### `tela-clientes` · Clientes

- **Onde:** Gestão de Eventos › Clientes. **Quem vê:** o Dono e os grupos com o módulo Clientes.
- **Para que serve:** guardar as pessoas que contratam a assessoria, com os dados que vão para contratos e eventos. Clientes não têm login: acompanham o evento pelo link do cliente.
- **O que dá para fazer:**
  - 'Novo cliente', com as abas 'Dados pessoais', 'Redes' e 'Endereço', para cadastrar sem passar pelo funil.
  - 'Editar': é aqui que se mudam os dados do cliente. Editar a oportunidade depois não muda o cadastro.
  - 'Excluir': para o cliente sem evento cadastrado por engano. A oportunidade continua em Contratado, sem o selo de cliente.
- **Exemplo prático:** quando a Beatriz vira cliente pelo funil, o cadastro chega com CPF, nascimento e endereço, e a Helena escolhe o papel Noiva. Meses depois, a Beatriz troca de celular, e a Helena atualiza em Clientes › 'Editar'.
- **Passo a passo completo:** [capítulo 13, Beatriz vira cliente](#cap-13).

### `tela-fornecedores` · Serviços e Fornecedores

- **Onde:** Gestão de Eventos › Serviços e Fornecedores. **Quem vê:** o Dono e os grupos com o módulo Fornecedores.
- **Para que serve:** cadastrar os fornecedores de confiança e os tipos de serviço que um evento contrata (buffet, fotografia, decoração). É daqui que sai a lista ao vincular um fornecedor a um evento.
- **O que dá para fazer:**
  - Aba 'Fornecedores': 'Novo fornecedor', com as abas 'Dados', 'Redes sociais', 'Endereço', 'Dados bancários', 'Orçamentos', 'Diferencial', 'Inf. gerais' e 'Portfólio'. 'Importar planilha' traz vários de uma vez.
  - Fornecedor com cadastro parcial aparece com o selo 'Incompleto'.
  - Aba 'Serviços da conta': 'Novo serviço' cria um ou vários, separados por vírgula, ou importa um arquivo.
  - Não confunda com Modelos de Serviços: lá ficam os pacotes que a assessoria vende.
- **Exemplo prático:** a Helena cria os seis serviços de uma vez ("Buffet, Fotografia, Decoração, Música e DJ, Bolo e doces, Vestido da noiva") e depois os quatro fornecedores, como o Buffet Sabor & Arte, de R$ 35.000 a R$ 60.000.
- **Passo a passo completo:** [4.1, Serviços da conta](#cap-04-1) e [4.2, Fornecedores](#cap-04-2).

---

## O evento por dentro (`guia-evento`)

### `tela-evento-resumo` · Resumo do evento

- **Onde:** Gestão de Eventos › Eventos › nome do evento, aba 'Resumo'. **Quem vê:** quem vê o evento. As tarefas aparecem para quem tem o módulo Tarefas.
- **Para que serve:** a página de cada evento: quanto falta, o que está atrasado e todas as tarefas, agrupadas pelo prazo.
- **O que dá para fazer:**
  - Cabeçalho com o nome, o tipo, a data e quantos dias faltam. 'Editar' abre o cadastro do evento. 'Relatório para a cliente' abre o Relatório de tarefas já com este evento.
  - Alertas, como "N tarefas atrasadas", com 'Ver tarefas'.
  - Cartões de tarefas, convidados, serviços contratados, orçamento e cliente.
  - 'Tarefas do evento': 'Aplicar modelo', 'Adicionar em massa' e 'Nova tarefa', numa barra que fica fixa ao rolar a lista (no celular, 'Nova tarefa' e 'Mais ações'); a checklist de cada tarefa; 'Buscar', 'Situação', 'Responsável', 'Serviço' (lista também as etapas) e 'Só com checklist'.
  - O seletor 'Por serviço' | 'Por tempo faltante' troca a visão da lista. 'Por tempo faltante' é a lista agrupada pelo prazo e é a visão inicial. 'Por serviço' mostra um bloco para cada serviço e cada etapa do evento (os sem tarefa também), com "Sem serviço" por último e '+ Tarefa' em cada bloco. O navegador lembra a escolha.
  - 'Adicionar etapa' cria um grupo de tarefas com nome livre. No menu ⋮ da etapa, 'Renomear' e 'Remover': as tarefas da etapa removida ficam em "Sem serviço"; nenhuma é excluída.
  - Menu 'Mais': 'Aplicar modelo', 'Link do cliente', 'Equipe de apoio', 'Salvar como modelo', 'Concluir evento' e 'Cancelar evento'.
  - Abas 'Convidados', 'Fornecedores', 'Financeiro' e 'Contratos'.
- **Exemplo prático:** o casamento foi fechado seis meses antes, e duas tarefas do modelo já nascem atrasadas: o Resumo mostra o alerta. A Helena cria "Escolher vestido da noiva" com a checklist dos três ateliês e marca cada item depois da visita com a Beatriz.
- **Passo a passo completo:** [capítulo 15](#cap-15), [capítulo 16](#cap-16) e [capítulo 23](#cap-23).

### `tela-evento-aplicar-modelo` · Função: aplicar modelo

- **Para que serve:** trazer para o evento, de uma vez, os serviços e as tarefas de um modelo, com os prazos contados a partir da data do evento.
- **O que dá para fazer:** 'Aplicar modelo' (em Tarefas do evento ou em 'Mais'). A janela mostra quantos serviços, etapas e tarefas são novos e quantos o evento já tem; os que já existem são ignorados (a etapa de mesmo nome é reaproveitada).
- **Exemplo prático:** no casamento da Beatriz, a Helena aplica "Casamento completo" e chegam 5 serviços e 7 tarefas. Se a data mudar, os prazos acompanham. Aplicar de novo só acrescenta o que ainda falta.
- **Passo a passo completo:** [15.2, Aplicar o modelo](#cap-15-2).

### `tela-evento-link-cliente` · Função: link do cliente

- **Para que serve:** dar à cliente um endereço do evento, sem login e sem senha, para ela acompanhar o que a assessoria liberar.
- **O que dá para fazer:**
  - 'Gerar link' e 'Copiar'.
  - 'O cliente acessa o financeiro do evento' e 'O cliente cadastra os convidados'. As duas nascem desligadas.
  - 'Trocar link' desliga o endereço antigo; 'Desativar link' encerra o acesso.
  - A cliente entra com um código de 6 dígitos enviado ao e-mail dela.
- **Exemplo prático:** a Helena gera o link e libera o financeiro e os convidados para a Beatriz. A Beatriz recebe o código no e-mail, entra e cadastra o convite "Tios do Gustavo". A Gestão Financeira do Ateliê e as tarefas continuam só com a Helena.
- **Passo a passo completo:** [capítulo 20, O link do cliente](#cap-20).

### `tela-evento-equipe-apoio` · Função: equipe de apoio

- **Para que serve:** mandar a quem trabalha no dia (portaria, buffet, decoração, DJ) um link com só o que cada pessoa precisa ver, sem dar acesso à Aralu.
- **O que dá para fazer:**
  - 'Adicionar pessoa': nome, e-mail, WhatsApp e o que ela recebe (portaria, cronograma, roteiro).
  - Escolher o cronograma e o roteiro do evento.
  - 'WhatsApp' envia o link. A pessoa entra com um código enviado ao e-mail dela.
  - 'Encerrar link', no menu da pessoa, corta o acesso antes do fim.
- **Exemplo prático:** Pedro Ramos, padrinho e primo do Gustavo, entra na equipe de apoio só com a Portaria. Em 15/05/2027, ele confere os convidados pelo celular na entrada do Espaço Villa Jardim.
- **Passo a passo completo:** [capítulo 22, A portaria no dia do casamento](#cap-22).

### `tela-evento-convidados` · Convidados do evento

- **Onde:** evento › aba 'Convidados'. **Quem vê:** o Dono e os grupos com o módulo Convidados.
- **Para que serve:** montar a lista de convites, mandar o link de confirmação e saber quem vem.
- **O que dá para fazer:**
  - Cartões 'Pendentes', 'Confirmados' e 'Não confirmados'.
  - 'Novo convite': um convite reúne quem recebe junto, como uma família, com um convidado principal que tem telefone.
  - 'Importar planilha' para listas grandes: 'Baixar planilha modelo', preencher e enviar em 'Escolher planilha'.
  - 'Prazo de confirmação' e 'Data de envio'.
  - Em cada convite: 'Copiar link de RSVP', 'Baixar QR Code' e 'Enviar pelo WhatsApp'. 'Aceitar confirmação pelo link após o prazo' reabre só aquele convite.
  - 'Lista de presença', no dia, com a coluna 'Compareceu'.
- **Exemplo prático:** a Helena cadastra a Família Monteiro, com o Ricardo como principal, e põe o prazo de confirmação em 15/04/2027. Pelo link, Ricardo e Cláudia confirmam e o Lucas avisa que não vai. A família recebe o QR code de entrada.
- **Passo a passo completo:** [capítulo 21, Convidados e confirmação de presença](#cap-21).

### `tela-evento-fornecedores` · Fornecedores do evento

- **Onde:** evento › aba 'Fornecedores'. **Quem vê:** o Dono e os grupos com o módulo Fornecedores.
- **Para que serve:** controlar, serviço por serviço, quem foi orçado e quem foi contratado, e quanto do orçamento do casal já está comprometido.
- **O que dá para fazer:**
  - Indicadores 'Orçamento', 'Estimado', 'Contratado', 'Prova real' e 'Por convidado', e os gráficos.
  - 'Adicionar serviço' e '+ Fornecedor'. Um serviço pode ter vários fornecedores orçados.
  - 'Contratado': valor e, se quiser, o contrato assinado.
  - No menu do serviço: 'Valor estimado', subitens e 'Excluir serviço'.
  - Na linha do fornecedor: 'Contrato', 'Pagamento', 'Voltar para orçamento' e excluir.
  - 'Buscar' e 'Etapa' para eventos com muitos serviços. A barra avisa "Acima do orçamento em R$ X".
- **Exemplo prático:** depois da degustação, a Helena contrata o Buffet Sabor & Arte por R$ 42.000,00, com o contrato em PDF, e a Foto Luz por R$ 9.800,00. O contratado do casamento chega a R$ 51.800,00, de um orçamento de R$ 150.000,00.
- **Passo a passo completo:** [capítulo 17, Fornecedores do evento](#cap-17).

### `tela-evento-financeiro` · Financeiro do evento

- **Onde:** evento › aba 'Financeiro'. **Quem vê:** o Dono e os grupos com o módulo Financeiro.
- **Para que serve:** pagar os fornecedores contratados deste evento: parcelas, o que já foi pago e os comprovantes. O que o cliente paga à assessoria fica na Gestão Financeira.
- **O que dá para fazer:**
  - 'Parcelar' e 'Refazer parcelas'. Com parcela já paga, o aviso fica em vermelho e as parcelas novas nascem pendentes.
  - Marcar uma parcela como paga, ou 'Marcar pago' no pagamento único. 'Desfazer' volta a pendente.
  - 'Comprovante': um arquivo novo substitui o anterior.
  - 'Sem parcelas' volta ao pagamento único. 'Exportar orçamento' baixa a planilha do orçamento do evento.
- **Exemplo prático:** o buffet aceita 30% de entrada. A Helena parcela em entrada de R$ 12.600,00 e 4 parcelas de R$ 7.350,00, marca a entrada como paga em 10/12/2026 e anexa o comprovante.
- **Passo a passo completo:** [capítulo 18, Pagando fornecedores](#cap-18) e [23.1, Fechar as contas](#cap-23-1).

### `tela-evento-contratos` · Contratos do evento

- **Onde:** evento › aba 'Contratos'. **Quem vê:** quem vê o evento.
- **Para que serve:** juntar, num só lugar, os contratos dos fornecedores deste evento.
- **O que dá para fazer:**
  - Cada serviço mostra quantos contratos já foram enviados.
  - Em cada arquivo: 'Enviado por' (Organizadora ou Cliente), a data, 'Abrir' e 'Baixar'.
  - 'Enviar contrato' anexa o PDF; 'Nova versão' troca pela versão corrigida e fica só a atual.
- **Exemplo prático:** a Foto Luz manda o contrato assinado. Na Fotografia, que dizia "Nenhum contrato enviado", a Helena usa 'Enviar contrato' e anexa o PDF. O do buffet já estava lá, anexado na contratação.
- **Passo a passo completo:** [capítulo 19, Os contratos do evento](#cap-19).

---

## Agenda (`guia-agenda`)

### `tela-agenda` · Minha Agenda

- **Onde:** Agenda › Minha Agenda. **Quem vê:** o Dono e os grupos com o módulo Agenda.
- **Para que serve:** ver no calendário os eventos, os compromissos e as tarefas com prazo, para não marcar duas coisas no mesmo horário.
- **O que dá para fazer:**
  - Visões 'Mês', 'Semana', 'Dia' e 'Lista'.
  - 'Novo compromisso', ou o '+' de um dia.
  - Os eventos com 'Salvar na agenda' e as tarefas do funil aparecem sozinhos.
- **Exemplo prático:** a Helena marca a "Visita técnica ao Espaço Villa Jardim" para 03/12/2026, às 14:30. No mês, ela vê a visita ao lado das tarefas e dos eventos.
- **Passo a passo completo:** [16.3, Tarefas de todos os eventos e a agenda](#cap-16-3).

---

## Funil de Vendas (`guia-funil`)

### `tela-oportunidades` · Oportunidades

- **Onde:** Funil de Vendas › Oportunidades. **Quem vê:** o Dono e os grupos com o módulo Funil.
- **Para que serve:** acompanhar cada interessado, do primeiro contato ao contrato, como um cartão num quadro de colunas (estágios).
- **O que dá para fazer:**
  - 'Nova oportunidade' e 'Link do lead' (copia o endereço do formulário de contato).
  - 'Gerenciar estágios': criar, renomear, ordenar e excluir colunas. Contratado e Descartado são fixos.
  - Mover o cartão arrastando, pelo menu ⋮ ('Mover para') ou pela ação rápida no pé do cartão.
  - Menu ⋮ do cartão: 'Editar', 'Briefing', 'Mover para', 'Marcar retorno', 'Virar cliente' e 'Excluir'. Em Contratado, 'Criar evento'.
  - 'Buscar', filtros 'Tipo de evento', 'Evento de' / 'Evento até' e 'Responsável', e 'Exportar'.
  - Descartar pede o motivo e apaga CPF/CNPJ, nascimento e endereço do contratante.
- **Exemplo prático:** a Beatriz chega pelo formulário do Instagram e cai em Contato inicial. Depois da ligação, a Helena aplica o briefing "Primeira conversa" e move o cartão para Reunião marcada. A Larissa acha o valor alto, e a Helena descarta com o motivo "Preço".
- **Passo a passo completo:** [capítulo 6](#cap-06), [capítulo 7](#cap-07), [capítulo 8](#cap-08), [capítulo 9](#cap-09) e [capítulo 11](#cap-11).

### `tela-oportunidade-cadastro` · Função: nova e editar oportunidade

- **Para que serve:** registrar quem é o interessado e tudo o que se sabe do evento, para o orçamento, o contrato e o evento saírem prontos daqui.
- **O que dá para fazer:**
  - Blocos 'Contato', 'Evento', 'Locais', 'Comercial' e 'Dados para contrato'.
  - '+ Contato' para mais de uma pessoa. 'É o contratante' marca quem assina o contrato (só um).
  - Tipo 'Outro', no bloco 'Evento': escreva o tipo em 'Qual tipo de evento?'. O nome livre segue para o orçamento, o contrato e o evento.
  - 'Retornar em' agenda o próximo contato, que aparece na Hoje.
  - Sem nome ou sem contato, a oportunidade não é gravada. Contato repetido gera um aviso, sem bloquear.
- **Exemplo prático:** a Helena renomeia o cartão para "Casamento Beatriz e Gustavo", marca a Beatriz como contratante e cadastra o Gustavo como 2º contato. Ela registra o casamento em 15/05/2027, a Capela Santa Clara e o Espaço Villa Jardim, e o retorno para 25/11/2026, às 10:00.
- **Passo a passo completo:** [7.2, Nova oportunidade manual](#cap-07-2) e [8.1, Completar a oportunidade](#cap-08-1).

### `tela-leads-rsvp` · Oportunidades de RSVP

- **Onde:** Funil de Vendas › Oportunidades de RSVP. **Quem vê:** o Dono e os grupos com o módulo Funil.
- **Para que serve:** encontrar novos clientes entre os convidados: quem, ao confirmar presença, marcou que pretende fazer um evento nos próximos dois anos.
- **O que dá para fazer:** 'Gerar oportunidade' (vira um cartão no funil), 'Contatar' (registra o contato) e 'Descartar'.
- **Exemplo prático:** ao confirmar presença no casamento da Beatriz, a Família Monteiro marca que pretende fazer um evento. A Helena vê a família aqui e usa 'Gerar oportunidade' para começar uma nova conversa.
- **Passo a passo completo:** [21.5, Oportunidades de RSVP](#cap-21-5).

### `tela-contratos-funil` · Contratos

- **Onde:** Funil de Vendas › Contratos. **Quem vê:** o Dono e os grupos com o módulo Orçamentos e contratos.
- **Para que serve:** gerar o contrato da assessoria com o cliente a partir do modelo, sem digitar os dados, e acompanhar até a assinatura.
- **O que dá para fazer:**
  - 'Novo contrato': escolha a oportunidade e o modelo. Precisa de orçamento aprovado e dos dados do contratante.
  - Abas 'Em andamento', 'Assinados' e 'Cancelados'.
  - 'Ver contrato' mostra a folha como chega ao cliente, com 'Salvar em PDF': a impressão do navegador abre e, em Destino, você escolhe Salvar como PDF. Vale para o contrato escrito na plataforma e para o feito de modelo Word, que também tem 'Baixar Word'.
  - 'Enviar contrato' só registra a data do envio: a Aralu não envia nada sozinha. 'Marcar como assinado' fecha o contrato.
  - 'Cancelar contrato' leva para Cancelados.
- **Exemplo prático:** com a proposta aceita, a Helena gera o contrato da Beatriz pelo modelo "Contrato de assessoria de casamento": nome, CPF, valor e parcelas entram sozinhos. Ela manda pelo WhatsApp, registra o envio e, quando volta assinado, usa 'Marcar como assinado'. O contrato passa a aparecer na Gestão Financeira.
- **Passo a passo completo:** [capítulo 12, O contrato](#cap-12).

### `tela-orcamentos-funil` · Orçamentos

- **Onde:** Funil de Vendas › Orçamentos. **Quem vê:** o Dono e os grupos com o módulo Orçamentos e contratos.
- **Para que serve:** montar a proposta a partir do modelo, definir as parcelas e mandar um link para o casal aceitar pelo celular.
- **O que dá para fazer:**
  - 'Novo orçamento': escolha a oportunidade e o modelo; o texto vem com os dados no lugar das tags.
  - 'Parcelas': número de parcelas, 1º vencimento e entrada.
  - 'Enviar proposta': validade em dias, 'Copiar link' e 'Enviar pelo WhatsApp'.
  - 'Registrar resposta', quando o casal responde por telefone.
  - Abas por situação. Orçamento aceito não pode mais ser editado.
- **Exemplo prático:** a Helena monta a proposta de R$ 18.000,00 com entrada de R$ 5.400,00 em 10/12/2026 e 5 parcelas de R$ 2.520,00, e manda o link com validade de 30 dias. O casal abre no celular e aceita.
- **Passo a passo completo:** [capítulo 10, Orçamento e proposta por link](#cap-10).

### `tela-tarefas-funil` · Tarefas do Funil

- **Onde:** Funil de Vendas › Tarefas do Funil. **Quem vê:** o Dono e os grupos com o módulo Funil.
- **Para que serve:** lembrar dos contatos com os interessados (ligações, reuniões, e-mails) antes de existir evento.
- **O que dá para fazer:**
  - 'Nova tarefa': título, oportunidade, tipo ('Reunião', 'Ligação', 'E-mail' ou 'Tarefa'), responsáveis, prazo e observação.
  - Abas 'Incompletas' e 'Completas'. O ícone ✓ conclui; uma tarefa concluída por engano pode ser reaberta em Completas.
  - Filtros 'Tipo', 'Responsável' e 'Prazo de' / 'Prazo até'. As tarefas aparecem também na Minha Agenda e, no dia, na Hoje.
- **Exemplo prático:** a Helena cria "Ligar para confirmar a reunião" para 26/11/2026 e "Reunião de apresentação com Beatriz e Gustavo" para 27/11/2026. No dia 27, a reunião aparece na Hoje.
- **Passo a passo completo:** [8.3, Tarefas do funil](#cap-08-3).

---

## Relatórios (`guia-relatorios`)

### `tela-relatorios-tarefas` · Relatório de tarefas

- **Onde:** Relatórios › Relatório de tarefas, ou 'Relatório para a cliente' no Resumo do evento. **Quem vê:** o Dono e os grupos com o módulo Tarefas. Enviar para a cliente pede também a permissão de editar Tarefas.
- **Para que serve:** mostrar à cliente, toda semana ou todo mês, como anda o planejamento: o que foi feito, o que vem a seguir e o que depende dela. No uso interno, reunir as tarefas de um evento, ou de todos, para a equipe.
- **O que dá para fazer:**
  - 'Evento', com busca, ou 'Todos os eventos (uso interno)'.
  - 'Para quem': 'Para a cliente' (só tarefas com visibilidade Cliente ou Compartilhada; o responsável aparece como "Equipe da assessoria" ou "Cliente") ou 'Uso interno' (todas as tarefas, com o nome de quem faz).
  - 'Período': 'Semana' (segunda a domingo) e 'Mês', com setas para voltar e avançar; 'Evento inteiro'; 'Personalizado'.
  - 'Mostrar': 'Em atraso', 'Descrição' e 'Lista completa'.
  - A prévia: progresso do evento, os números do período e os blocos Precisamos de você, Feito no período, Próximos passos, Em atraso e Todas as tarefas do período.
  - 'Enviar para a cliente': escolhe, entre os clientes do evento, quem recebe por e-mail e por WhatsApp, com recado opcional. O e-mail vai para o endereço do cadastro do cliente.
  - 'Copiar para WhatsApp', 'Salvar em PDF' e 'Exportar planilha'.
- **Exemplo prático:** na semana de 30/11 a 06/12/2026, a Helena abre o relatório do casamento da Beatriz: "Enviar a lista de convidados" aparece em Precisamos de você, a degustação em Feito no período e a reunião com a decoração em Próximos passos. Ela manda por e-mail e pelo WhatsApp.
- **Passo a passo completo:** [16.4, Relatório da semana para a cliente](#cap-16-4).

### `tela-relatorios-funil` · Relatório do funil

- **Onde:** Relatórios › Relatório do funil. **Quem vê:** o Dono e os grupos com o módulo Funil.
- **Para que serve:** entender de onde vêm os clientes, quanto se fecha e por que se perde, num período.
- **O que dá para fazer:**
  - Abas no topo, uma por relatório: Negócios fechados x perdidos, Por fonte, Por serviço/produto, Por estágio, Por região, Por responsável, Por data prevista, Por motivos de descarte e Oportunidades de RSVP. O endereço da página guarda a aba escolhida.
  - 'Início' e 'Fim' do período, e 'Atualizar'.
  - 'Exportar' baixa a planilha com todos os relatórios.
- **Exemplo prático:** no fim do ano, a Helena abre o relatório do período e vê 1 negócio fechado (Beatriz, R$ 18.000,00) e 1 perdido (Larissa, motivo "Preço").
- **Passo a passo completo:** [23.4, Relatórios e estatísticas](#cap-23-4).

---

## Modelos (`guia-modelos`)

### `tela-modelos-evento` · Modelos de Evento

- **Onde:** Modelos › Modelos de Evento. **Quem vê:** o Dono e os grupos com o módulo Modelos.
- **Para que serve:** guardar o que se repete em todo evento do mesmo tipo (serviços, valores estimados, tarefas com prazo e os outros modelos), para aplicar num clique.
- **O que dá para fazer:**
  - 'Novo Modelo de Evento': nome e tipo; o editor abre em seguida. O modelo do tipo 'Outro' vale para todos os eventos do tipo Outro, qualquer que seja o nome.
  - 'Importar modelo' traz um modelo pronto de um arquivo.
  - 'Clonar' reaproveita um modelo com pequenas mudanças. Editar e excluir em cada linha.
  - Um evento pronto também vira modelo pelo Resumo ('Mais' › 'Salvar como modelo').
- **Exemplo prático:** a lista mostra "Casamento completo · 7 tarefas · 5 serviços". Depois do casamento da Beatriz, a Helena salva o evento como "Casamento completo v2", com o que aprendeu.
- **Passo a passo completo:** [capítulo 5, O modelo de evento](#cap-05) e [23.2, Salvar como modelo](#cap-23-2).

### `tela-modelo-evento-editor` · Função: editor do modelo de evento

- **Para que serve:** montar o modelo: os serviços com valor estimado, as tarefas com prazo contado a partir da data do evento e os modelos de apoio.
- **O que dá para fazer:**
  - Aba 'Serviços e tarefas': 'Adicionar serviços', 'Adicionar tarefa' dentro de cada serviço, 'Nova tarefa' sem serviço e 'Adicionar em massa'. No menu ⋮ do serviço, 'Valor estimado'.
  - 'Adicionar etapa' cria um grupo de tarefas com nome livre (por exemplo, "Reta final"), ao lado dos serviços: um bloco com a etiqueta "Etapa", '+ Tarefa' e, no menu ⋮, 'Renomear' e 'Remover'. As tarefas da etapa removida ficam em "Sem serviço". Cada tarefa fica em um serviço ou em uma etapa, nunca nos dois.
  - O seletor 'Por serviço' | 'Por tempo faltante' troca a visão; por tempo faltante, o nome do serviço ou da etapa aparece embaixo da tarefa.
  - Abas 'Briefings', 'Roteiros', 'Inspirações e RSVP' e 'Mensagens': 'Adicionar…' vincula os modelos.
  - Não há botão de salvar: cada alteração é gravada na hora e o cabeçalho mostra "Alterações salvas". 'Clonar' e 'Excluir' ficam no cabeçalho.
- **Exemplo prático:** em "Casamento completo", a Helena põe o Buffet com R$ 45.000,00 estimados e a tarefa "Fechar buffet" para 10 meses antes do evento. Ela cola "Confirmar horários com fornecedores" e "Montar mapa de mesas" de uma vez em 'Adicionar em massa'.
- **Passo a passo completo:** [capítulo 5, O modelo de evento](#cap-05).

### `tela-modelos-contrato` · Modelos de Contrato

- **Onde:** Modelos › Modelos de Contrato. **Quem vê:** só o Dono.
- **Para que serve:** deixar pronto o texto do contrato com o cliente, com tags que a Aralu troca pelos dados de cada oportunidade.
- **O que dá para fazer:**
  - 'Novo modelo': 'Escrever na plataforma' ou 'Enviar meu documento Word'.
  - 'Como funciona' e 'Usar este exemplo no texto', para começar de um contrato pronto.
  - 'Inserir tag no cursor' e o '?' com a tabela de tags.
  - 'Logo' e 'Imagem de fundo' (JPG, PNG ou WebP, até 5 MB).
  - 'Live Preview' mostra "Como chega ao cliente"; 'Tela cheia' dá mais espaço.
- **Exemplo prático:** a Helena cria "Contrato de assessoria de casamento" a partir do exemplo, põe a logo do Ateliê e o fundo, e confere no Live Preview. No capítulo 12, o contrato da Beatriz sai deste modelo sem nada digitado.
- **Passo a passo completo:** [3.3, Modelo de Contrato](#cap-03-3).

### `tela-modelos-briefing` · Modelos de Briefing

- **Onde:** Modelos › Modelos de Briefing. **Quem vê:** o Dono e os grupos com o módulo Modelos.
- **Para que serve:** ter pronto o questionário da primeira conversa, para aplicar em cada oportunidade ou mandar para o cliente responder.
- **O que dá para fazer:** 'Novo Modelo de Briefing', '+ Seção', perguntas em lista (Enter cria a próxima, a alça reordena) e 'Importar planilha'.
- **Exemplo prático:** a Helena monta "Primeira conversa", com a seção "Sobre o casamento" e cinco perguntas, como "Qual o estilo da festa?". Ela aplica esse briefing na ligação com a Beatriz.
- **Passo a passo completo:** [4.3, Modelo de Briefing](#cap-04-3).

### `tela-modelos-roteiro` · Modelos de Roteiro

- **Onde:** Modelos › Modelos de Roteiro. **Quem vê:** o Dono e os grupos com o módulo Modelos.
- **Para que serve:** guardar a ordem dos momentos da cerimônia ou da festa, com horário e música, para a equipe seguir no dia.
- **O que dá para fazer:** 'Novo Modelo de Roteiro', '+ Momento' (título, 'Horário' e 'Música'), os itens de cada momento e 'Importar planilha'.
- **Exemplo prático:** no "Roteiro da cerimônia", a Entrada do cortejo é às 16:30, com Canon em Ré, e a Entrada da noiva, às 16:40. No dia, o roteiro vai para a equipe de apoio pelo link.
- **Passo a passo completo:** [4.4, Modelo de Roteiro](#cap-04-4).

### `tela-modelos-cronograma` · Modelos de Cronograma

- **Onde:** Modelos › Modelos de Cronograma. **Quem vê:** o Dono e os grupos com o módulo Modelos.
- **Para que serve:** organizar os horários do dia do evento, da montagem à festa, com quem é responsável e o recado para os fornecedores.
- **O que dá para fazer:** 'Novo Modelo de Cronograma', '+ Item' (rótulo, 'Descrição', 'Hora', 'Responsável', 'Recado aos fornecedores' e 'Data' opcional) e 'Importar planilha'.
- **Exemplo prático:** no "Cronograma do grande dia", a Chegada da decoração é às 09:00, com o recado "Montagem liberada a partir das 9h", e a Cerimônia, às 16:30.
- **Passo a passo completo:** [4.5, Modelo de Cronograma](#cap-04-5).

### `tela-modelos-inspiracoes` · Modelos de Inspirações

- **Onde:** Modelos › Modelos de Inspirações. **Quem vê:** o Dono e os grupos com o módulo Modelos.
- **Para que serve:** reunir links de referência (Pinterest, Instagram) por estilo de evento, para mostrar ao casal.
- **O que dá para fazer:** 'Novo Modelo de Inspirações' e a lista 'Imagens (URL)' (Enter ou '+ Adicionar URL' cria o próximo).
- **Exemplo prático:** a Helena guarda "Casamento clássico no jardim", com a pasta do Ateliê no Pinterest e o Instagram, e vincula ao modelo "Casamento completo".
- **Passo a passo completo:** [4.6, Modelo de Inspirações](#cap-04-6).

### `tela-modelos-mensagens` · Modelos de Mensagens

- **Onde:** Modelos › Modelos de Mensagens. **Quem vê:** o Dono e os grupos com o módulo Modelos.
- **Para que serve:** escrever uma vez as mensagens que se mandam sempre, com tags que trocam pelo nome, pela data e pelo link de cada convidado ou evento.
- **O que dá para fazer:** 'Novo Modelo de Mensagem', 'Inserir tags no cursor' e o '?' com o que cada tag traz.
- **Exemplo prático:** "Convite para confirmar presença" usa {{nome_convidados}}, {{data_evento}} e {{link_convite}}. Cada família recebe a mensagem com o próprio nome e o próprio link.
- **Passo a passo completo:** [4.7, Modelo de Mensagens](#cap-04-7).

### `tela-modelos-servicos` · Modelos de Serviços

- **Onde:** Modelos › Modelos de Serviços. **Quem vê:** o Dono e os grupos com o módulo Funil.
- **Para que serve:** cadastrar os pacotes que a assessoria vende, com descrição e valor, para escolher na oportunidade e no orçamento.
- **O que dá para fazer:** 'Novo Modelo de Serviço/Produto' (nome, descrição de até 200 caracteres e valor), editar, clonar e excluir.
- **Exemplo prático:** a Helena vende "Assessoria completa", por R$ 18.000,00, e "Assessoria do dia", por R$ 6.500,00. A Beatriz e o Gustavo escolhem a completa.
- **Passo a passo completo:** [3.1, Modelos de Serviços](#cap-03-1).

### `tela-modelo-orcamento` · Modelo de Orçamento

- **Onde:** Modelos › Modelo de Orçamento. **Quem vê:** o Dono e os grupos com o módulo Orçamentos e contratos.
- **Para que serve:** deixar pronto o texto que o casal lê ao abrir a proposta, com as tags trocadas pelos dados da oportunidade.
- **O que dá para fazer:** 'Novo Modelo de Orçamento', as tags abaixo do editor (como {{valor}} e {{validade}}), 'Cor primária' e 'Cor secundária', e 'Tela de aceite (opcional)' com a apresentação da empresa.
- **Exemplo prático:** em "Proposta de casamento", a Helena começa com "Olá, {{nome_oportunidade}}!", e a Beatriz lê "Olá, Casamento Beatriz e Gustavo!". A tela de aceite mostra "Por que a Flor de Lis?".
- **Passo a passo completo:** [3.2, Modelo de Orçamento](#cap-03-2).

---

## Configurações e conta (`guia-configuracoes`)

### `tela-perfil` · Perfil da assessoria

- **Onde:** Configurações › Perfil, ou o menu da conta › 'Perfil da assessoria'. **Quem vê:** só o Dono.
- **Para que serve:** os dados da empresa que aparecem nas propostas, nos contratos e nas cobranças.
- **O que dá para fazer:** 'Informações pessoais', 'Endereço' (o CEP completa a rua, o bairro e a cidade), 'Recebimentos' com a 'Chave Pix' e 'Enviar foto' para a logo.
- **Exemplo prático:** a Helena preenche o Ateliê Flor de Lis Cerimonial, na Avenida Paulista, e a chave Pix contato@atelieflordelis.test. A chave vai junto em cada 'Cobrar' da Gestão Financeira.
- **Passo a passo completo:** [capítulo 2, O perfil da assessoria](#cap-02).

### `tela-assinatura` · Assinatura

- **Onde:** Configurações › Assinatura, ou 'Assinar' na barra do topo durante o teste. **Quem vê:** só o Dono.
- **Para que serve:** assinar a Aralu, pagar e acompanhar as faturas, trocar de plano ou cancelar.
- **O que dá para fazer:**
  - 'Assinar': 'Nome de cobrança', 'CPF ou CNPJ' e 'Forma de pagamento' (Pix ou cartão de crédito).
  - 'Faturas', com 'Abrir fatura'; 'Pagar fatura em aberto' quando há atraso.
  - 'Trocar de plano': upgrade (paga a diferença dos dias que faltam, 'Desistir do upgrade') ou downgrade (vale no próximo vencimento, 'Manter plano atual').
  - 'Cancelar assinatura': a janela mostra antes o estorno, o acesso e os dados. Até 7 dias depois do pagamento da 1ª mensalidade, a Aralu devolve o valor ('Cancelar e receber estorno') e o acesso é bloqueado na hora (no teste, segue até o fim do teste); o estorno vale só para a primeira contratação da conta. Depois desse prazo, a cobrança mensal para e a conta segue liberada até o fim do período pago. 'Manter assinatura' fecha sem cancelar.
  - Em 'Faturas', o estorno aparece como 'Estorno em andamento' e, depois, 'Estornada'.
  - 'Reativar assinatura', quando o cancelamento foi sem estorno.
  - **Conta bloqueada:** quando o teste acaba sem assinatura, o atraso passa de 5 dias ou o cancelamento vence, o Dono vê a tela de bloqueio com 'Assinar' ("Assinatura cancelada" e 'Assinar de novo', depois de um estorno), e a equipe vê "Fale com o responsável pela conta". Nenhum dado é apagado e os links dos clientes continuam funcionando.
  - Dúvidas sobre a cobrança: suporte@aralu.com.br, escrito na própria tela.
- **Exemplo prático:** o teste da Helena está acabando. Ela assina pelo Pix e, como assinou durante o teste, a 1ª cobrança vence no último dia dele: ela não perde os dias que faltam.
- **Passo a passo completo:** [capítulo complementar D, Plano e assinatura](#comp-d).

### `tela-propostas` · Propostas

- **Onde:** Configurações › Propostas. **Quem vê:** só o Dono.
- **Para que serve:** definir por quantos dias a proposta enviada por link vale, sem ter que escolher a cada envio.
- **O que dá para fazer:** 'Validade padrão', de 1 a 180 dias corridos. Cada orçamento já vem com esse prazo e pode ter outro só para ele.
- **Exemplo prático:** a Helena deixa 30 dias. A proposta da Beatriz, enviada no fim de novembro, mostra no link até que dia vale; depois disso, a página não aceita mais resposta e mostra o contato do Ateliê.
- **Passo a passo completo:** [10.3, Enviar a proposta](#cap-10-3) (quadro "Validade da proposta").

### `tela-assistentes` · Assistentes

- **Onde:** Configurações › Assistentes. **Quem vê:** só o Dono.
- **Para que serve:** chamar pessoas para a equipe, cada uma com o próprio e-mail e senha, e tirar o acesso de quem sai.
- **O que dá para fazer:**
  - 'Convidar pessoa': nome, e-mail, celular, tipo (Membro, pelo grupo, ou Dono, com acesso total) e grupo.
  - A pessoa aparece como 'Convite enviado' até aceitar.
  - Desativar a pessoa leva para Inativos; o que ela criou continua na conta.
- **Exemplo prático:** a Helena convida a Bianca Souza como Membro do grupo Assistentes. Para a Bianca ver o casamento da Beatriz, a Helena escolhe o nome dela em 'Assistentes do evento'.
- **Passo a passo completo:** [A.2, Convidar para a equipe](#comp-a-2).

### `tela-grupos` · Grupos de acesso

- **Onde:** Configurações › Grupos de acesso. **Quem vê:** só o Dono.
- **Para que serve:** decidir o que cada pessoa da equipe vê e faz, por módulo, e se ela vê todos os eventos ou só os dela.
- **O que dá para fazer:**
  - A conta já vem com os grupos Organizadores e Assistentes.
  - 'Editar': para cada módulo, 'Ver', 'Editar' e 'Excluir' (Editar e Excluir marcam Ver). Sem Ver, o módulo some do menu.
  - 'Eventos que o grupo vê': só os eventos em que a pessoa está atribuída ou todos os eventos da conta.
  - 'Novo grupo' para um perfil diferente. As mudanças valem no próximo clique de quem está no grupo.
- **Exemplo prático:** no grupo Assistentes, a Bianca vê e edita Eventos, Convidados, Tarefas e Agenda, não vê o Financeiro e só enxerga os eventos em que está atribuída.
- **Passo a passo completo:** [A.1, Grupos de acesso](#comp-a-1).

### `tela-minha-conta` · Minha conta, senha e aparência

(No início desta seção entra o `<span id="comp-b"></span>`, ver SPEC-080 §5.6 item 4.)

- **Onde:** menu da conta, no canto superior direito › 'Minha conta'. **Quem vê:** todas as pessoas da conta.
- **Para que serve:** ver com qual e-mail você entrou, cuidar da senha e deixar a Aralu do jeito que você prefere ler.
- **O que dá para fazer:**
  - Ver o e-mail de acesso. Quem é membro da equipe também edita nome, celular e nascimento e troca a senha aqui, com o indicador de força (fraca, média ou forte) e a lista do que falta. O Dono troca a senha por 'Esqueci a senha', na tela de entrada.
  - O botão de lua e sol, ao lado do menu da conta, alterna entre o modo escuro e o claro.
  - 'Falar com o suporte', no menu da conta, abre um e-mail para suporte@aralu.com.br. Quem responde é uma pessoa da equipe da Aralu.
  - 'Sair de todos os dispositivos', no menu da conta ou no rodapé do menu lateral, encerra a sessão em todos os aparelhos.
  - 'Recolher menu', ao lado do logo, deixa o menu lateral só com os ícones (o nome aparece ao passar o mouse); 'Expandir menu' volta. Em telas de computador menores, o menu já abre recolhido, e a sua escolha fica guardada neste navegador.
  - No menu lateral, o nome de um grupo recolhe ou abre os itens; a Aralu lembra a escolha neste navegador.
  - No celular, o menu abre pelo ícone ☰ e a barra inferior leva a Hoje, Eventos, Novo evento (+), Honorários e Mais.
- **Exemplo prático:** a Helena trabalha à noite no notebook e liga o modo escuro. Para a lista de tarefas ganhar espaço, ela usa 'Recolher menu'.
- **Passo a passo completo:** sem capítulo próprio.

---

## O que o cliente, o convidado e a equipe veem (`guia-publicas`)

Abertura do grupo:

> Estas telas não pedem login. Elas mostram o que a outra pessoa recebe, sempre com o nome e a logo da assessoria. Links que não valem mais mostram "Este link não está mais disponível".

### `tela-acesso` · Criar conta, entrar e recuperar a senha

- **Onde:** a tela de entrada da Aralu. **Quem vê:** qualquer pessoa.
- **Para que serve:** criar a conta da assessoria, entrar e voltar a entrar quando a senha some da memória.
- **O que dá para fazer:**
  - 'Criar conta': e-mail, senha e aceite dos termos. Abre um teste grátis de 14 dias, sem cartão.
  - Ao digitar a senha, a tela mostra se ela está fraca, média ou forte e marca a lista da regra: pelo menos 10 caracteres, uma letra minúscula, letras e não só números e símbolos, diferente do seu e-mail e não fácil de adivinhar. Senha fraca não pode ser usada. Dica da tela: junte três ou mais palavras, como ceu-de-junho-42.
  - Confirmar o e-mail pelo link; 'Reenviar e-mail', se não chegou.
  - 'Esqueci a senha' › 'Enviar link' para criar uma senha nova; 'Voltar para entrar' volta à entrada. A tela da senha nova mostra a conta a que ela se refere e avisa se o link não vale mais ('Pedir novo link').
  - Quem é convidado para a equipe cria a senha pelo link do e-mail do convite, com o mesmo indicador.
- **Exemplo prático:** a Helena cria a conta com helena@atelieflordelis.test e confirma o e-mail. Mais tarde, a Bianca recebe o convite e cria a própria senha.
- **Passo a passo completo:** [capítulo 1, Primeiro acesso](#cap-01) e [A.2, Convidar para a equipe](#comp-a-2).

### `tela-publica-lead` · Formulário de contato

- **Onde:** o endereço de 'Link do lead', em Oportunidades. **Quem vê:** qualquer pessoa com o link.
- **Para que serve:** deixar o interessado pedir orçamento sozinho, pelo Instagram, pelo site ou pelo WhatsApp, e já cair no funil.
- **O que dá para fazer (quem preenche):** 'Seu nome', 'Telefone', 'E-mail', 'Tipo de evento' (com 'Outro' e 'Qual tipo de evento?' para o que não está na lista), 'Convidados', 'Cidade' e 'UF', e 'Enviar'.
- **Exemplo prático:** a Beatriz preenche o formulário pela bio do Instagram e vê "Recebemos o seu contato. Em breve a assessoria retorna.". O cartão dela aparece em Contato inicial, com a origem "Formulário do site".
- **Passo a passo completo:** [7.1, O formulário público](#cap-07-1).

### `tela-publica-proposta` · Proposta por link

- **Onde:** o link de 'Enviar proposta', em Orçamentos. **Quem vê:** quem recebeu o link.
- **Para que serve:** mostrar a proposta ao casal no celular, com a logo da assessoria, e deixar aceitar ali mesmo.
- **O que dá para fazer (quem recebe):**
  - Ler o texto, a apresentação da empresa, o valor e a forma de pagamento.
  - 'Aceitar' pede os dados para o contrato; 'Tenho dúvidas' manda a dúvida; 'Não vou seguir' recusa.
  - Depois da validade, a página não aceita resposta e mostra o contato da assessoria.
- **Exemplo prático:** a Beatriz abre a proposta no celular, toca em 'Aceitar' e preenche CPF, endereço e estado civil. A Helena vê o selo 'Aceitou' no cartão.
- **Passo a passo completo:** [10.4, O casal abre e aceita](#cap-10-4).

### `tela-publica-briefing` · Briefing preenchido pelo cliente

- **Onde:** o link de 'Liberar e enviar pelo WhatsApp', no briefing da oportunidade. **Quem vê:** o cliente com e-mail cadastrado na oportunidade, depois de digitar o código.
- **Para que serve:** deixar o cliente responder o briefing sozinho, com calma, em vez de responder tudo numa ligação.
- **O que dá para fazer (quem responde):** escolher o e-mail, digitar o código de 6 dígitos, responder, salvar para voltar depois e concluir.
- **Exemplo prático:** se a Helena preferir, ela libera o briefing "Primeira conversa" para a Beatriz, que responde à noite, no celular. As respostas aparecem no briefing da oportunidade.
- **Passo a passo completo:** a história mostra o briefing aplicado na ligação: [8.2, Aplicar o briefing](#cap-08-2).

### `tela-publica-cliente` · Link do cliente

- **Onde:** o link gerado em 'Mais' › 'Link do cliente', no Resumo do evento. **Quem vê:** os clientes do evento, depois de digitar o código enviado ao e-mail deles.
- **Para que serve:** a área da cliente: acompanhar o evento e ajudar no que a assessoria liberou, sem login e sem senha.
- **O que dá para fazer (quem recebe):**
  - Entrar com o código, que vale 10 minutos. Depois, o navegador fica liberado por 7 dias, renovados a cada uso.
  - 'Financeiro' (se liberado): contratado, pago e a pagar, marcar parcelas como pagas e enviar comprovantes e contratos.
  - 'Convidados' (se liberado): 'Novo convite'.
  - Não aparecem a Gestão Financeira da assessoria, o contrato com a assessoria, as tarefas nem os valores estimados.
- **Exemplo prático:** a Beatriz abre o link, escolhe o e-mail dela, que aparece em parte (be***@email.test), e digita o código. Na aba Convidados, ela cadastra os "Tios do Gustavo".
- **Passo a passo completo:** [capítulo 20, Como a cliente vê](#cap-20).

### `tela-publica-rsvp` · Confirmação de presença (RSVP)

- **Onde:** o link de RSVP de cada convite. **Quem vê:** quem recebeu o convite.
- **Para que serve:** deixar cada família confirmar quem vai, pelo celular, e receber o QR code de entrada.
- **O que dá para fazer (quem recebe):** marcar 'Vou' ou 'Não vou' para cada pessoa do convite, marcar 'Pretendo realizar um evento nos próximos dois anos', 'Enviar resposta' e ver 'Seu QR code de entrada'. Depois da data limite, o link mostra que expirou.
- **Exemplo prático:** a Família Monteiro abre o convite: Ricardo e Cláudia vão, Lucas não vai. Eles marcam que pretendem fazer um evento, e a família aparece para a Helena em Oportunidades de RSVP.
- **Passo a passo completo:** [21.4, O convidado confirma](#cap-21-4).

### `tela-publica-equipe` · Link da equipe de apoio e portaria

- **Onde:** o link de cada pessoa da 'Equipe de apoio' do evento. **Quem vê:** a pessoa cadastrada, depois de digitar o código enviado ao e-mail dela.
- **Para que serve:** mostrar a quem trabalha no dia só o que ela precisa: a portaria, o cronograma ou o roteiro do evento.
- **O que dá para fazer (na portaria):**
  - Totais 'Confirmados', 'Já entraram' e 'Faltam', e 'Buscar convite ou convidado'.
  - 'Escanear QR code' ou 'Abrir' o convite pela lista; 'Confirmar presença' para quem chegou. Quem não confirmou não pode entrar.
  - Se a câmera for negada, a portaria avisa e o convite é achado pela lista. O link vale até o dia seguinte ao evento.
- **Exemplo prático:** no dia 15/05/2027, o Pedro escaneia o QR da Família Monteiro, desmarca quem não veio e toca em 'Confirmar presença'. A Helena vê "Entrou às HH:mm" na Lista de presença.
- **Passo a passo completo:** [capítulo 22, A portaria no dia do casamento](#cap-22).

---

## O que veio de cada card do lote (já aplicado)

Desde 29/11/2026 (aprovação do dono), o Guia e os capítulos já usam os nomes dos cards abaixo, que ainda estão em PR. Quando cada card entrar na staging, o qa confere a seção indicada contra a tela real (critério 4 da SPEC-080) e o `pendencias.md` registra a conferência.

| Card | Seção do Guia | Capítulo da história | O que entrou |
|---|---|---|---|
| #84 Hoje com filtros | `tela-hoje`, `tela-tarefas` | 1 (A tela Hoje), 16.3, 18 | "Tarefas dos próximos 7 dias"; cartões abrem a lista no período; bloco "Pagar a fornecedores" na Hoje; atalhos de período em Tarefas; evento e "Atrasada" no Quadro por dia |
| #85 Tipo Outro | `tela-evento-cadastro`, `tela-oportunidade-cadastro`, `tela-publica-lead`, `tela-modelos-evento` | 15.1 | Tipo "Outro" com "Qual tipo de evento?" |
| #86 Nome do evento | `tela-evento-cadastro` | 15.3 | "Nome do evento" obrigatório no topo e "Nomes do casal" (Nome 1 e Nome 2); o cabeçalho do evento fica com o nome dado |
| #87 Nova cobrança | `tela-gestao-financeira`, `tela-minha-conta` | Como a tela é organizada, 14, 18, B | "Nova cobrança" e "Lançar cobrança"; na barra do celular, "Honorários"; Gestão Financeira x Financeiro do evento |
| #90 Tarefas | `tela-tarefas`, `tela-tarefa-cadastro`, `tela-evento-resumo` | 5, 16.1, 16.3 | Atalhos de prazo e de responsável, "Criar tarefa", troca de visibilidade com Cliente, "Nova tarefa" no topo de Tarefas, barra fixa no Resumo |
| #91 Menu recolhível | `tela-minha-conta` | Como a tela é organizada | "Recolher menu" / "Expandir menu" |
| #92 Força da senha | `tela-acesso`, `tela-minha-conta` | 1, A.2 | Indicador fraca/média/forte e a lista da regra |
| #93 Contrato em PDF | `tela-contratos-funil` | 12 | "Salvar em PDF" no contrato escrito na plataforma e no de modelo Word |
| #94 Estorno | `tela-assinatura` | D.3 | Estorno no prazo de arrependimento, só na primeira contratação; "Cancelar e receber estorno", "Manter assinatura", "Estorno em andamento", "Assinar de novo" |
| #95 Ajuda | Textos fora das seções | Como a tela é organizada | (?) no topo, que abre a seção do manual numa janela (modal) |
| #98 Suporte | `tela-assinatura`, `tela-minha-conta` | Como a tela é organizada, D.3 | "Falar com o suporte" no menu da conta; suporte@aralu.com.br na Assinatura e na conta bloqueada |
| Padronização de interface | várias | 1, 4.1, 8.3, 21.1, 21.4, B | "Criar conta", "Reenviar e-mail", "Enviar link", "Voltar para entrar", "Novo serviço", "Nova tarefa" no funil, "Importar planilha", "Vou" / "Não vou", "Enviar resposta", "Sair de todos os dispositivos" |
| SPEC-082 Relatórios | `tela-relatorios-tarefas` (nova), `tela-relatorios-funil`, `tela-evento-resumo` | Como a tela é organizada, 16.4 (novo), 23.4 | Grupo "Relatórios" no menu, "Relatório para a cliente" no Resumo, envio por e-mail e WhatsApp, abas do funil no topo e sem números |
