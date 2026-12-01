import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map, shareReplay } from 'rxjs';
import { URL_MANUAL } from './manual-iframe';
import { SECOES_MANUAL, type SecaoManual } from './secoes-manual';

/** Uma área do Guia das telas (grupo do menu) com as telas dela, na ordem do manual. */
export interface GrupoManual {
  id: SecaoManual;
  titulo: string;
  /** Nome curto, para o menu lateral. */
  menu: string;
  telas: SecaoManual[];
}

const NOME_NO_MENU: Partial<Record<SecaoManual, string>> = {
  'guia-publicas': 'O que o cliente vê',
};

/** As 9 áreas do Guia, tiradas da lista oficial `SECOES_MANUAL`: cada `guia-*` abre um grupo e as `tela-*` seguintes são dele. */
export const GRUPOS_MANUAL: readonly GrupoManual[] = (() => {
  const grupos: GrupoManual[] = [];
  for (const id of Object.keys(SECOES_MANUAL) as SecaoManual[]) {
    if (id.startsWith('guia-')) {
      grupos.push({ id, titulo: SECOES_MANUAL[id], menu: NOME_NO_MENU[id] ?? SECOES_MANUAL[id], telas: [] });
    } else {
      grupos[grupos.length - 1]?.telas.push(id);
    }
  }
  return grupos;
})();

export function grupoDaTela(tela: string): GrupoManual | undefined {
  return GRUPOS_MANUAL.find((grupo) => (grupo.telas as string[]).includes(tela));
}

export function grupoPorId(id: string | null | undefined): GrupoManual | undefined {
  return GRUPOS_MANUAL.find((grupo) => grupo.id === id);
}

/** Endereço da página de uma seção dentro do app: `/ajuda/<grupo>` ou `/ajuda/<grupo>/<tela>`. */
export function rotaDaSecao(secao: SecaoManual): string[] {
  if (secao.startsWith('guia-')) {
    return ['/ajuda', secao];
  }
  const grupo = grupoDaTela(secao);
  return grupo ? ['/ajuda', grupo.id, secao] : ['/ajuda'];
}

/** Âncoras da história (capítulos, complementares e a abertura): só letras minúsculas, números e hífen. */
const ANCORA_HISTORIA = /^(cap|comp|antes)-[a-z0-9-]{1,40}$|^sumario$|^checklist-final$/;

export function ehAncoraDaHistoria(valor: unknown): valor is string {
  return typeof valor === 'string' && ANCORA_HISTORIA.test(valor);
}

/** O que a página de uma tela mostra: o HTML da seção do manual, sem o título, e a frase de "Para que serve". */
export interface TelaManual {
  id: SecaoManual;
  titulo: string;
  html: string;
  resumo: string;
}

/**
 * Lê o manual (`/manual/index.html`, a mesma fonte do PDF e do modal de ajuda) uma vez e separa a seção de cada tela.
 * O HTML vai para a página por `[innerHTML]`, que o Angular sanitiza; nada daqui passa por `bypassSecurityTrust*`.
 */
@Injectable({ providedIn: 'root' })
export class ManualConteudo {
  private readonly http = inject(HttpClient);

  private readonly telas$: Observable<Map<string, TelaManual>> = this.http.get(URL_MANUAL, { responseType: 'text' }).pipe(
    map((html) => separarTelas(html)),
    shareReplay(1),
  );

  tela(id: SecaoManual): Observable<TelaManual | undefined> {
    return this.telas$.pipe(map((telas) => telas.get(id)));
  }

  telasDoGrupo(grupo: GrupoManual): Observable<TelaManual[]> {
    return this.telas$.pipe(map((telas) => grupo.telas.map((id) => telas.get(id)).filter((tela): tela is TelaManual => !!tela)));
  }
}

export function separarTelas(html: string): Map<string, TelaManual> {
  const documento = new DOMParser().parseFromString(html, 'text/html');
  const telas = new Map<string, TelaManual>();
  documento.querySelectorAll<HTMLElement>('section.tela[id]').forEach((secao) => {
    const id = secao.id as SecaoManual;
    if (!(id in SECOES_MANUAL)) {
      return;
    }
    const copia = secao.cloneNode(true) as HTMLElement;
    // O título da seção vira o título da página (h1 na barra de topo); os subtítulos passam a h2.
    copia.querySelector(':scope > h2, :scope > h3:not(.sub)')?.remove();
    copia.querySelectorAll('h3.sub, h4.sub').forEach((sub) => {
      const h2 = documento.createElement('h2');
      h2.className = 'sub';
      h2.textContent = sub.textContent;
      sub.replaceWith(h2);
    });
    copia.querySelectorAll('span[id]').forEach((ancora) => {
      if (!ancora.textContent?.trim()) ancora.remove();
    });
    const paraQueServe = copia.querySelector('.bloco.objetivo');
    const resumo = (paraQueServe?.textContent ?? '').replace(/^\s*Para que serve\s*/, '').trim();
    telas.set(id, { id, titulo: SECOES_MANUAL[id], html: copia.innerHTML, resumo });
  });
  return telas;
}
