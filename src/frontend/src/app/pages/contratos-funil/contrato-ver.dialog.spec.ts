import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { NEVER, of } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ContratoFunil, NegocioClient } from '../../core/negocio.client';
import { ToastService } from '../../core/toast.service';
import { PreviaWordComponent } from '../contratos/previa-word';
import { ContratoFunilVerDialog } from './contratos-funil.page';

const INSTRUCAO = 'Salvar em PDF abre a impressão do navegador. Em Destino, escolha Salvar como PDF.';

function contrato(extra: Partial<ContratoFunil> = {}): ContratoFunil {
  return { id: 'c1', oportunidadeNome: 'Ana e Bia', conteudo: 'Cláusula primeira', ...extra } as ContratoFunil;
}

function janelaFalsa() {
  const escritos: string[] = [];
  const janela = {
    closed: false,
    document: { open: vi.fn(), write: (h: string) => escritos.push(h), close: vi.fn(), images: [] as HTMLImageElement[] },
    addEventListener: vi.fn(),
    close: vi.fn(),
    focus: vi.fn(),
    print: vi.fn(),
  };
  return { janela, html: () => escritos.join('') };
}

describe('ContratoFunilVerDialog: Salvar em PDF (SPEC-079)', () => {
  const toast = { erro: vi.fn(), sucesso: vi.fn() };

  function abrir(dados: ContratoFunil, arquivo: 'nunca' | 'blob' = 'nunca'): ComponentFixture<ContratoFunilVerDialog> {
    TestBed.configureTestingModule({
      providers: [
        provideNoopAnimations(),
        { provide: MAT_DIALOG_DATA, useValue: dados },
        { provide: MatDialogRef, useValue: { close: vi.fn() } },
        { provide: ToastService, useValue: toast },
        { provide: NegocioClient, useValue: { baixarArquivo: () => (arquivo === 'blob' ? of(new Blob(['x'])) : NEVER) } },
      ],
    });
    const fixture = TestBed.createComponent(ContratoFunilVerDialog);
    fixture.detectChanges();
    return fixture;
  }

  const raiz = (f: ComponentFixture<unknown>) => f.nativeElement as HTMLElement;
  const botao = (f: ComponentFixture<unknown>, texto: string) =>
    Array.from(raiz(f).querySelectorAll('button')).find((b) => b.textContent?.includes(texto)) as HTMLButtonElement | undefined;

  beforeEach(() => {
    toast.erro.mockReset();
    vi.restoreAllMocks();
  });
  afterEach(() => {
    TestBed.resetTestingModule();
    vi.restoreAllMocks();
  });

  it('contrato do editor: "Salvar em PDF" no lugar de "Imprimir", com a instrução (critério 2 e D2)', () => {
    const f = abrir(contrato());

    expect(botao(f, 'Salvar em PDF')).toBeTruthy();
    expect(botao(f, 'Imprimir')).toBeUndefined();
    expect(botao(f, 'Baixar Word')).toBeUndefined();
    expect(botao(f, 'Salvar em PDF')!.querySelector('mat-icon')?.textContent?.trim()).toBe('picture_as_pdf');
    expect(raiz(f).querySelector('#contrato-pdf-instrucao')?.textContent?.trim()).toBe(INSTRUCAO);
  });

  it('contrato do editor: o clique abre a janela de impressão com o nome do contrato e sem <script>', () => {
    const { janela, html } = janelaFalsa();
    const abrirJanela = vi.spyOn(window, 'open').mockReturnValue(janela as unknown as Window);
    const f = abrir(contrato());

    botao(f, 'Salvar em PDF')!.click();

    expect(abrirJanela).toHaveBeenCalledTimes(1);
    expect(html()).toContain('<title>Contrato - Ana e Bia</title>');
    expect(html()).not.toMatch(/<script/i);
    expect(toast.erro).not.toHaveBeenCalled();
  });

  it('pop-up bloqueado: aviso do §5.2 e o diálogo continua (critério 13)', () => {
    vi.spyOn(window, 'open').mockReturnValue(null);
    const f = abrir(contrato());

    botao(f, 'Salvar em PDF')!.click();

    expect(toast.erro).toHaveBeenCalledWith('O navegador bloqueou a janela de impressão. Libere pop-ups para este site e tente de novo.');
    expect(botao(f, 'Salvar em PDF')).toBeTruthy();
  });

  it('contrato Word: Baixar Word e Salvar em PDF ficam desabilitados até o documento ser desenhado (critério 3)', () => {
    const f = abrir(contrato({ documentoArquivoId: 'a1' }), 'blob');

    expect(botao(f, 'Baixar Word')!.disabled).toBe(true);
    expect(botao(f, 'Salvar em PDF')!.disabled).toBe(true);
    const previa = f.debugElement.query(By.directive(PreviaWordComponent)).componentInstance as PreviaWordComponent;

    previa.pronto.emit();
    f.detectChanges();

    expect(botao(f, 'Baixar Word')!.disabled).toBe(false);
    expect(botao(f, 'Salvar em PDF')!.disabled).toBe(false);
  });

  it('contrato Word: se o desenho falhar, Salvar em PDF fica desabilitado, Baixar Word continua e o texto muda (critério 14)', () => {
    const f = abrir(contrato({ documentoArquivoId: 'a1' }), 'blob');
    const previa = f.debugElement.query(By.directive(PreviaWordComponent)).componentInstance as PreviaWordComponent;

    previa.falhou.emit();
    f.detectChanges();

    expect(botao(f, 'Salvar em PDF')!.disabled).toBe(true);
    expect(botao(f, 'Baixar Word')!.disabled).toBe(false);
    expect(raiz(f).querySelector('#contrato-pdf-instrucao')?.textContent?.trim()).toBe('Não foi possível mostrar o contrato aqui. Baixe o Word para abrir no computador.');
  });

  it('contrato Word: o clique imprime as folhas desenhadas, com o nome do .docx sem extensão (critério 9)', () => {
    const { janela, html } = janelaFalsa();
    const abrirJanela = vi.spyOn(window, 'open').mockReturnValue(janela as unknown as Window);
    const f = abrir(contrato({ documentoArquivoId: 'a1' }), 'blob');
    const previa = f.debugElement.query(By.directive(PreviaWordComponent)).componentInstance as PreviaWordComponent;
    vi.spyOn(previa, 'folhasParaImpressao').mockReturnValue({ html: '<div class="docx-wrapper"><section class="docx">Folha</section></div>', pagina: '595.3pt 841.9pt' });
    previa.pronto.emit();
    f.detectChanges();

    botao(f, 'Salvar em PDF')!.click();

    expect(abrirJanela).toHaveBeenCalledTimes(1);
    expect(html()).toContain('<title>Contrato - Ana e Bia</title>');
    expect(html()).toContain('@page { size: 595.3pt 841.9pt; margin: 0; }');
    expect(html()).toContain('Folha');
    expect(html()).not.toMatch(/<script/i);
  });

  it('contrato Word sem folha desenhada: o clique não abre janela', () => {
    const abrirJanela = vi.spyOn(window, 'open');
    const f = abrir(contrato({ documentoArquivoId: 'a1' }), 'blob');
    const previa = f.debugElement.query(By.directive(PreviaWordComponent)).componentInstance as PreviaWordComponent;
    vi.spyOn(previa, 'folhasParaImpressao').mockReturnValue(null);
    previa.pronto.emit();
    f.detectChanges();

    botao(f, 'Salvar em PDF')!.click();

    expect(abrirJanela).not.toHaveBeenCalled();
  });
});
