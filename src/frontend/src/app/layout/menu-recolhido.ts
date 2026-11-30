/**
 * Menu lateral recolhível (SPEC-077 §5.3). A escolha da pessoa fica só neste navegador, no `localStorage`, com a
 * chave abaixo e só os valores "sim" ou "nao": não guarda dado pessoal e não vai para o servidor.
 */
export const CHAVE_MENU_RECOLHIDO = 'aralu.menu.recolhido';

export type PreferenciaMenu = 'sim' | 'nao' | null;

/** Preferência salva; qualquer outro valor (ou armazenamento indisponível) conta como "sem preferência". */
export function lerPreferenciaMenu(): PreferenciaMenu {
  try {
    const valor = localStorage.getItem(CHAVE_MENU_RECOLHIDO);
    return valor === 'sim' || valor === 'nao' ? valor : null;
  } catch {
    return null;
  }
}

/** Grava a escolha. Sem armazenamento, devolve `false` e a escolha vale até recarregar a página. */
export function gravarPreferenciaMenu(recolhido: boolean): boolean {
  try {
    localStorage.setItem(CHAVE_MENU_RECOLHIDO, recolhido ? 'sim' : 'nao');
    return true;
  } catch {
    return false;
  }
}

/**
 * Tabela da §5.3: até 959 px o menu é sobreposto e a preferência é ignorada; de 960 a 1279 px começa recolhido e de
 * 1280 px em diante começa expandido, e a preferência salva vence nos dois casos.
 */
export function menuRecolhido(estado: { estreito: boolean; abaixoDe1280: boolean; preferencia: PreferenciaMenu }): boolean {
  if (estado.estreito) return false;
  if (estado.preferencia) return estado.preferencia === 'sim';
  return estado.abaixoDe1280;
}
