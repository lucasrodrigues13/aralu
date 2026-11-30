/**
 * Regra do card #90 (SPEC-075 §5.1): com Cliente entre os responsáveis da tarefa ou de um item da checklist, a
 * visibilidade não pode ser "Só eu" (o servidor responde 400). A tela troca para "Cliente" à vista e trava "Só eu".
 */

/** `Cliente` está entre os responsáveis da tarefa ou é o responsável de algum item. Recebe chaves (`Cliente`, `Organizer`...). */
export function clienteResponsavel(responsaveis: readonly string[], responsaveisDosItens: readonly (string | null | undefined)[]): boolean {
  return responsaveis.includes('Cliente') || responsaveisDosItens.some((chave) => chave === 'Cliente');
}

/** Troca "Só eu" por "Cliente" quando a Cliente é responsável. Qualquer outra escolha fica como está (tirar a Cliente não volta). */
export function ajustarVisibilidade(atual: string, cliente: boolean): { visibilidade: string; trocou: boolean } {
  return cliente && atual === 'SoEu' ? { visibilidade: 'Cliente', trocou: true } : { visibilidade: atual, trocou: false };
}

export const DICA_VISIBILIDADE_TROCOU = 'Trocamos para Cliente: com Cliente entre os responsáveis, não dá para usar Só eu.';
export const DICA_VISIBILIDADE_TRAVA = 'Com Cliente entre os responsáveis, não dá para usar Só eu.';
