import { ehSecaoManual } from './secoes-manual';

/** Endereço fixo do manual. O iframe nunca recebe outro `src`: a seção entra só pelo hash (SPEC-081 §5.8). */
export const URL_MANUAL = '/manual/index.html';

/**
 * Rola o manual do iframe até a seção. Só aplica id da lista fechada `SECOES_MANUAL`; qualquer outro valor
 * (vazio, id antigo, texto da URL) é ignorado e o manual fica no início. Mesma origem, então o hash vai direto
 * em `contentWindow.location`, sem `bypassSecurityTrust*`.
 */
export function aplicarSecao(quadro: HTMLIFrameElement | null | undefined, secao: unknown): void {
  if (!quadro || !ehSecaoManual(secao)) {
    return;
  }
  try {
    const local = quadro.contentWindow?.location;
    if (!local) {
      return;
    }
    if (local.hash === `#${secao}`) {
      // Mesmo hash não rola de novo; limpa antes para voltar à seção depois de a pessoa ter rolado.
      local.hash = '';
    }
    local.hash = secao;
  } catch {
    // Sem acesso ao documento do iframe: o manual abre do início.
  }
}

/** Link "Abrir em nova aba": o manual inteiro, já na seção quando ela é válida. */
export function urlManual(secao: unknown): string {
  return ehSecaoManual(secao) ? `${URL_MANUAL}#${secao}` : URL_MANUAL;
}
