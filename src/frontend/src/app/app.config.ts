import { ApplicationConfig, LOCALE_ID, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { DateAdapter, MAT_DATE_FORMATS, MAT_DATE_LOCALE } from '@angular/material/core';
import { provideAnimationsAsync } from '@angular/platform-browser/animations/async';
import { provideRouter, TitleStrategy } from '@angular/router';
import { TituloDaRota } from './core/titulo-tela';
import { authInterceptor } from './core/auth.interceptor';
import { carregandoInterceptor } from './core/carregando.interceptor';
import { routes } from './app.routes';
import { GD_DATE_FORMATS, GdDateAdapter } from './shared/gd-date-adapter';
import { MAT_FORM_FIELD_DEFAULT_OPTIONS } from '@angular/material/form-field';
import { MAT_DIALOG_DEFAULT_OPTIONS, MatDialogConfig } from '@angular/material/dialog';
import { MAT_BUTTON_TOGGLE_DEFAULT_OPTIONS } from '@angular/material/button-toggle';
import { MAT_TABS_CONFIG } from '@angular/material/tabs';
import { DIALOG } from './shared/dialog';
import { MatPaginatorIntl } from '@angular/material/paginator';
import { PaginadorPtBr } from './shared/paginacao';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideAnimationsAsync(),
    provideRouter(routes),
    // Título da aba por tela (WCAG 2.4.2): "Tela · Aralu".
    { provide: TitleStrategy, useExisting: TituloDaRota },
    provideHttpClient(withInterceptors([carregandoInterceptor, authInterceptor])),
    { provide: LOCALE_ID, useValue: 'pt-BR' },
    { provide: MAT_DATE_LOCALE, useValue: 'pt-BR' },
    { provide: DateAdapter, useClass: GdDateAdapter },
    { provide: MAT_DATE_FORMATS, useValue: GD_DATE_FORMATS },
    // Campo outline do template; o rótulo fica fora, acima da caixa (docs/design-system.md).
    {
      provide: MAT_FORM_FIELD_DEFAULT_OPTIONS,
      useValue: { appearance: 'outline', subscriptSizing: 'dynamic' },
    },
    // Alternância usada como abas de filtro: sem o visto na opção escolhida.
    { provide: MAT_BUTTON_TOGGLE_DEFAULT_OPTIONS, useValue: { hideSingleSelectionIndicator: true, hideMultipleSelectionIndicator: true } },
    // Abas alinhadas à esquerda, sem esticar.
    { provide: MAT_TABS_CONFIG, useValue: { stretchTabs: false, alignTabs: 'start' } },
    // Todo modal usa a mesma casca (docs/design-system.md). O valor substitui os padrões do Material inteiros, por isso
    // parte de new MatDialogConfig(): sem ele o modal perdia role="dialog" e a volta do foco ao fechar (card #119).
    // closeOnNavigation fica desligado como já era: o Voltar do navegador não fecha o modal nem perde o que foi digitado.
    { provide: MAT_DIALOG_DEFAULT_OPTIONS, useValue: { ...new MatDialogConfig(), ...DIALOG, hasBackdrop: true, closeOnNavigation: false } },
    // Paginação padrão em português (docs/design-system.md, "Paginação").
    { provide: MatPaginatorIntl, useClass: PaginadorPtBr },
  ],
};
