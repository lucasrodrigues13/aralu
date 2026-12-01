import { Injectable } from '@angular/core';

/**
 * Tabelas em cartões no celular (card #139, WCAG 1.4.10): prepara cada tabela da tela para o CSS de `_marca.scss`
 * mostrar um cartão por registro abaixo de 600px, em vez de espremer colunas ou rolar para o lado.
 *
 * A preparação é feita no DOM já montado, então vale para `mat-table` e para tabela escrita à mão e acompanha colunas
 * que aparecem e somem: cada célula ganha `data-rotulo` com o texto do cabeçalho da coluna dela, e a tabela ganha a
 * classe `tabela-cartoes`. Os papéis de tabela (`role`) são escritos de forma explícita, porque o CSS troca o
 * `display` das linhas e das células e, sem eles, o leitor de tela deixaria de anunciar a tabela.
 *
 * Fica de fora: tabela sem cabeçalho, com menos de 3 colunas, dentro de `.lista-tarefas` ou de `app-evento-tarefas`
 * (que já têm o próprio desenho no celular, card #111) e a marcada com a classe `sem-cartoes`.
 */
@Injectable({ providedIn: 'root' })
export class TabelasEmCartoes {
  private observador: MutationObserver | null = null;
  private agendado = false;
  private raiz: HTMLElement | null = null;

  /** Começa a acompanhar as tabelas dentro de `raiz` (o conteúdo da casca). */
  observar(raiz: HTMLElement): void {
    this.parar();
    if (typeof MutationObserver !== 'function') {
      return;
    }
    this.raiz = raiz;
    this.observador = new MutationObserver(() => this.agendar());
    this.observador.observe(raiz, { childList: true, subtree: true });
    this.agendar();
  }

  parar(): void {
    this.observador?.disconnect();
    this.observador = null;
    this.raiz = null;
  }

  private agendar(): void {
    if (this.agendado) {
      return;
    }
    this.agendado = true;
    queueMicrotask(() => {
      this.agendado = false;
      if (this.raiz) {
        prepararTabelas(this.raiz);
      }
    });
  }
}

const FORA = '.lista-tarefas, app-evento-tarefas, .calendario, .sem-cartoes';

/** Escreve os rótulos e os papéis em todas as tabelas de `raiz`. Só mexe no atributo que mudou. */
export function prepararTabelas(raiz: ParentNode): void {
  raiz.querySelectorAll<HTMLTableElement>('table').forEach((tabela) => {
    if (tabela.closest(FORA)) {
      return;
    }
    const linhaCabecalho = tabela.tHead?.rows[tabela.tHead.rows.length - 1];
    const cabecalhos = linhaCabecalho ? Array.from(linhaCabecalho.cells) : [];
    if (cabecalhos.length < 3) {
      return;
    }
    const rotulos = cabecalhos.map((celula) => (celula.textContent ?? '').replace(/\s+/g, ' ').trim());

    definir(tabela, 'role', 'table');
    tabela.classList.add('tabela-cartoes');
    if (tabela.tHead) {
      definir(tabela.tHead, 'role', 'rowgroup');
      Array.from(tabela.tHead.rows).forEach((linha) => {
        definir(linha, 'role', 'row');
        Array.from(linha.cells).forEach((celula) => definir(celula, 'role', 'columnheader'));
      });
    }
    Array.from(tabela.tBodies).forEach((corpo) => {
      definir(corpo, 'role', 'rowgroup');
      Array.from(corpo.rows).forEach((linha) => {
        definir(linha, 'role', 'row');
        let coluna = 0;
        Array.from(linha.cells).forEach((celula) => {
          definir(celula, 'role', 'cell');
          const largura = celula.colSpan || 1;
          // Célula que ocupa várias colunas (detalhe aberto, título de grupo) não tem rótulo: mostra o conteúdo inteiro.
          const rotulo = largura === 1 ? (rotulos[coluna] ?? '') : '';
          definir(celula, 'data-rotulo', rotulo);
          coluna += largura;
        });
      });
    });
  });
}

function definir(elemento: Element, atributo: string, valor: string): void {
  // Papel já escrito pela tela ou pelo Material fica como está.
  if (atributo === 'role' && elemento.hasAttribute('role')) {
    return;
  }
  if (elemento.getAttribute(atributo) !== valor) {
    elemento.setAttribute(atributo, valor);
  }
}
