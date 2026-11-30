import { describe, expect, it } from 'vitest';
import type { ActivatedRouteSnapshot } from '@angular/router';
import { routes } from '../../app.routes';
import { AJUDA_POR_MODAL, AJUDA_POR_ROTA, ROTAS_SEM_AJUDA, secaoDaRota } from './ajuda-por-tela';
import { SECOES_MANUAL } from './secoes-manual';

/** Filhos da casca (rota `''` com `canActivate` e `children`) em `app.routes.ts`. */
const filhosDaCasca = routes.find((r) => r.path === '' && r.children)?.children ?? [];
const caminhos = filhosDaCasca.map((r) => r.path as string);
const comTela = filhosDaCasca.filter((r) => r.loadComponent).map((r) => r.path as string);

/** Monta só o que `secaoDaRota` lê: a cadeia de filhos e o `routeConfig.path` da mais funda. */
function snapshot(...paths: (string | undefined)[]): ActivatedRouteSnapshot {
  let filho: unknown = null;
  for (const path of [...paths].reverse()) {
    filho = { firstChild: filho, routeConfig: path === undefined ? null : { path } };
  }
  return filho as ActivatedRouteSnapshot;
}

describe('mapa tela → seção do manual (SPEC-081 §5.4)', () => {
  it('acha a casca e os filhos em app.routes.ts', () => {
    expect(filhosDaCasca.length).toBeGreaterThan(30);
  });

  it('toda chave de AJUDA_POR_ROTA e de ROTAS_SEM_AJUDA existe como path dos filhos da casca', () => {
    const faltando = [...Object.keys(AJUDA_POR_ROTA), ...ROTAS_SEM_AJUDA].filter((p) => !caminhos.includes(p));
    expect(faltando).toEqual([]);
  });

  it('todo filho da casca com tela está no mapa ou em ROTAS_SEM_AJUDA, nunca nos dois', () => {
    const semDecisao = comTela.filter((p) => !(p in AJUDA_POR_ROTA) && !ROTAS_SEM_AJUDA.includes(p));
    expect(semDecisao).toEqual([]);

    const nosDois = ROTAS_SEM_AJUDA.filter((p) => p in AJUDA_POR_ROTA);
    expect(nosDois).toEqual([]);
  });

  it('rota só com redirectTo não entra em nenhum dos dois', () => {
    const redirecionadas = filhosDaCasca.filter((r) => r.redirectTo !== undefined).map((r) => r.path as string);
    expect(redirecionadas.length).toBeGreaterThan(0);
    for (const p of redirecionadas) {
      expect(p in AJUDA_POR_ROTA).toBe(false);
      expect(ROTAS_SEM_AJUDA.includes(p)).toBe(false);
    }
  });

  it('todo id do mapa de rotas e do mapa de modais está em SECOES_MANUAL', () => {
    const ids = [...Object.values(AJUDA_POR_ROTA), ...Object.values(AJUDA_POR_MODAL)];
    const fora = ids.filter((id) => !(id in SECOES_MANUAL));
    expect(fora).toEqual([]);
  });

  it('cobre os 7 modais da tabela 5.5 e o formulário da tarefa (ajuste A1)', () => {
    expect(Object.keys(AJUDA_POR_MODAL).sort()).toEqual(
      ['AplicarModeloDialog', 'EquipeEventoDialog', 'EventoFormPage', 'LinkClienteDialog', 'NovoEventoDialog', 'OportunidadeDialog', 'TarefaFormDialog'].sort(),
    );
    expect(AJUDA_POR_MODAL.TarefaFormDialog).toBe('tela-tarefa-cadastro');
    expect(AJUDA_POR_MODAL.NovoEventoDialog).toBe('tela-evento-cadastro');
  });

  it('o ajuste A1 coloca tela-tarefa-cadastro na lista oficial', () => {
    expect('tela-tarefa-cadastro' in SECOES_MANUAL).toBe(true);
  });
});

describe('secaoDaRota', () => {
  it('lê o padrão da rota mais funda', () => {
    expect(secaoDaRota(snapshot('', 'eventos'))).toBe('tela-eventos');
    expect(secaoDaRota(snapshot('', 'eventos/:id/convidados'))).toBe('tela-evento-convidados');
  });

  it('rota fora do mapa, sem path ou só a casca não tem seção', () => {
    expect(secaoDaRota(snapshot('', 'sem-acesso'))).toBeNull();
    expect(secaoDaRota(snapshot('', 'ajuda'))).toBeNull();
    expect(secaoDaRota(snapshot('', 'admin/contas/:contaId'))).toBeNull();
    expect(secaoDaRota(snapshot(''))).toBeNull();
    expect(secaoDaRota(snapshot(undefined))).toBeNull();
  });

  it('não confunde chave herdada do objeto (constructor, toString) com rota', () => {
    expect(secaoDaRota(snapshot('', 'constructor'))).toBeNull();
    expect(secaoDaRota(snapshot('', 'toString'))).toBeNull();
    expect(secaoDaRota(snapshot('', '__proto__'))).toBeNull();
  });

  it('a URL real não conta: só o padrão', () => {
    expect(secaoDaRota(snapshot('', 'eventos/123/convidados'))).toBeNull();
  });
});
