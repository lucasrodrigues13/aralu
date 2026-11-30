import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { afterEach, describe, expect, it } from 'vitest';
import { ManualPage } from './manual.page';

async function abrir(url: string): Promise<{ raiz: HTMLElement; quadro: HTMLIFrameElement }> {
  TestBed.configureTestingModule({ providers: [provideRouter([{ path: 'ajuda', component: ManualPage }])] });
  const harness = await RouterTestingHarness.create();
  await harness.navigateByUrl(url, ManualPage);
  harness.detectChanges();
  const raiz = harness.routeNativeElement as HTMLElement;
  const quadro = raiz.querySelector('iframe')!;
  return { raiz, quadro };
}

function carregar(quadro: HTMLIFrameElement): void {
  quadro.dispatchEvent(new Event('load'));
}

describe('ManualPage (SPEC-081 §5.7)', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('sem ?secao= abre o manual do início e o link leva ao manual sem hash', async () => {
    const { raiz, quadro } = await abrir('/ajuda');
    carregar(quadro);

    expect(quadro.getAttribute('src')).toBe('/manual/index.html');
    expect(quadro.getAttribute('sandbox')).toBe('allow-same-origin');
    expect(quadro.contentWindow!.location.hash).toBe('');
    const nova = raiz.querySelector('a[target="_blank"]')!;
    expect(nova.getAttribute('href')).toBe('/manual/index.html');
    expect(nova.getAttribute('rel')).toBe('noopener noreferrer');
  });

  it('?secao=tela-eventos aplica o hash no iframe e no "Abrir em nova aba"', async () => {
    const { raiz, quadro } = await abrir('/ajuda?secao=tela-eventos');
    carregar(quadro);

    expect(quadro.getAttribute('src')).toBe('/manual/index.html');
    expect(quadro.contentWindow!.location.hash).toBe('#tela-eventos');
    expect(raiz.querySelector('a[target="_blank"]')!.getAttribute('href')).toBe('/manual/index.html#tela-eventos');
  });

  it.each([
    ['id fora da lista', 'tela-que-nao-existe'],
    ['vazio', ''],
    ['id antigo', 'cap-03'],
    ['injeção de HTML', 'x"><img src=x>'],
    ['javascript:', 'javascript:alert(1)'],
    ['chave herdada do objeto', 'constructor'],
  ])('?secao= inválido (%s) é ignorado: manual do início, sem refletir o valor na página', async (_nome, valor) => {
    const { raiz, quadro } = await abrir('/ajuda?secao=' + encodeURIComponent(valor));
    carregar(quadro);

    expect(quadro.getAttribute('src')).toBe('/manual/index.html');
    expect(quadro.contentWindow!.location.hash).toBe('');
    expect(raiz.querySelector('a[target="_blank"]')!.getAttribute('href')).toBe('/manual/index.html');
    expect(raiz.innerHTML).not.toContain('<img src=x');
    expect(raiz.textContent).not.toContain('alert(1)');
    expect(raiz.querySelector('img')).toBeNull();
    expect(TestBed.inject(Router).url).toContain('/ajuda');
  });
});
