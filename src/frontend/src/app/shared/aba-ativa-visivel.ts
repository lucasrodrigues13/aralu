import { afterNextRender, ChangeDetectorRef, Directive, inject } from '@angular/core';
import { MatTabNav } from '@angular/material/tabs';

/**
 * Barra de abas com rolagem (`nav[mat-tab-nav-bar]`): ao abrir a tela já numa aba do fim da lista, o Material rola
 * até ela antes de a fonte carregar, com a largura das abas medida na fonte reserva, e a aba fica cortada. Depois que
 * a fonte carrega, rola de novo até a aba ativa. Usada nas seções do evento e nos relatórios (design-system 5.4).
 */
@Directive({ selector: 'nav[mat-tab-nav-bar][appAbaAtivaVisivel]' })
export class AbaAtivaVisivelDirective {
  private readonly nav = inject(MatTabNav);
  private readonly cdr = inject(ChangeDetectorRef);

  constructor() {
    afterNextRender(() => {
      const fontes = typeof document !== 'undefined' ? document.fonts?.ready : undefined;
      void (fontes ?? Promise.resolve()).then(() => {
        if (this.nav.selectedIndex < 0) return;
        this.nav._scrollToLabel(this.nav.selectedIndex);
        // A posição nova só vai para a tela na próxima verificação da barra (app sem zone.js).
        this.cdr.markForCheck();
      });
    });
  }
}
