import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { afterEach, describe, expect, it } from 'vitest';
import { ManualTelaPage } from './manual-tela.page';

describe('ManualTelaPage', () => {
  afterEach(() => TestBed.resetTestingModule());

  async function abrir(url: string): Promise<string> {
    TestBed.configureTestingModule({
      providers: [provideRouter([{ path: 'ajuda/:grupo/:tela', component: ManualTelaPage }]), provideHttpClient(), provideHttpClientTesting()],
    });
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl(url);
    harness.detectChanges();
    await harness.fixture.whenStable();
    return TestBed.inject(Router).url;
  }

  it('endereço antigo de uma tela que mudou de área leva para a área certa (SPEC-082)', async () => {
    expect(await abrir('/ajuda/guia-funil/tela-relatorios-funil')).toBe('/ajuda/guia-relatorios/tela-relatorios-funil');
  });

  it('tela na área certa, ou id fora da lista, fica onde está', async () => {
    expect(await abrir('/ajuda/guia-relatorios/tela-relatorios-tarefas')).toBe('/ajuda/guia-relatorios/tela-relatorios-tarefas');
    TestBed.resetTestingModule();
    expect(await abrir('/ajuda/guia-funil/nao-existe')).toBe('/ajuda/guia-funil/nao-existe');
  });
});
