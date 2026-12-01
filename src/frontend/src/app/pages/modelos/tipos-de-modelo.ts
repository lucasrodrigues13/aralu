import type { Modulo } from '../../core/auth.service';

/** Um tipo de modelo: o item que ficava no menu e agora é um atalho na tela Modelos. */
export interface TipoDeModelo {
  rotulo: string;
  icone: string;
  rota: string;
  /** Para que serve, em uma frase (a mesma ideia da seção do manual). */
  descricao: string;
  /** Só o Dono vê. */
  soDona?: boolean;
  /** Módulo do grupo de acesso; sem a permissão de ver, o tipo some. */
  modulo?: Modulo;
}

/** Os 9 tipos de modelo, na ordem em que apareciam no menu (card #138). */
export const TIPOS_DE_MODELO: readonly TipoDeModelo[] = [
  { rotulo: 'Modelos de Evento', icone: 'content_copy', rota: '/modelos-evento', modulo: 'Modelos', descricao: 'Serviços, tarefas com prazo e modelos de apoio que se repetem em todo evento do mesmo tipo.' },
  { rotulo: 'Modelos de Contrato', icone: 'gavel', rota: '/contratos', soDona: true, descricao: 'O texto do contrato com o cliente, com tags trocadas pelos dados de cada oportunidade.' },
  { rotulo: 'Modelos de Briefing', icone: 'quiz', rota: '/modelos-briefing', modulo: 'Modelos', descricao: 'O questionário da primeira conversa, para aplicar na oportunidade ou mandar ao cliente.' },
  { rotulo: 'Modelos de Roteiro', icone: 'schedule', rota: '/modelos-roteiro', modulo: 'Modelos', descricao: 'A ordem dos momentos da cerimônia ou da festa, com horário e música.' },
  { rotulo: 'Modelos de Cronograma', icone: 'view_timeline', rota: '/modelos-cronograma', modulo: 'Modelos', descricao: 'Os horários do dia do evento, com responsável e recado aos fornecedores.' },
  { rotulo: 'Modelos de Inspirações', icone: 'photo_library', rota: '/modelos-inspiracoes', modulo: 'Modelos', descricao: 'Referências de estilo, com fotos e links, para mostrar ao cliente.' },
  { rotulo: 'Modelos de Mensagens', icone: 'sms', rota: '/modelos-mensagens', modulo: 'Modelos', descricao: 'Mensagens prontas, com tags para o nome, a data e o link de cada convidado.' },
  { rotulo: 'Modelos de Serviços', icone: 'category', rota: '/modelos-servicos-funil', modulo: 'Funil', descricao: 'Os pacotes que a assessoria vende, com descrição e valor.' },
  { rotulo: 'Modelo de Orçamento', icone: 'receipt_long', rota: '/modelos-orcamento-funil', modulo: 'OrcamentosContratos', descricao: 'O texto que o cliente lê ao abrir a proposta.' },
];
