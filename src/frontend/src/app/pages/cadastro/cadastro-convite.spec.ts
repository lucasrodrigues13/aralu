import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { API_BASE_URL } from '../../core/api-base-url';
import { CadastroPage } from './cadastro.page';

const texto = (el: HTMLElement) => (el.textContent ?? '').replace(/\s+/g, ' ');

/** Link de convite: /cadastro?convite=codigo mostra a condição e manda o código junto com o cadastro. */
describe('CadastroPage com convite', () => {
  function preencher(raiz: HTMLElement): void {
    const campoEmail = raiz.querySelector('input[type="email"]') as HTMLInputElement;
    const senhas = raiz.querySelectorAll('input[type="password"]');
    campoEmail.value = 'parceira@aralu.test';
    campoEmail.dispatchEvent(new Event('input'));
    for (const campo of Array.from(senhas) as HTMLInputElement[]) {
      campo.value = 'ceu-de-junho-42';
      campo.dispatchEvent(new Event('input'));
    }
    (raiz.querySelector('input[type="checkbox"]') as HTMLInputElement).click();
  }

  async function abrir(url: string) {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl(url, CadastroPage);
    return harness;
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([{ path: 'cadastro', component: CadastroPage }]),
        provideNoopAnimations(),
        { provide: API_BASE_URL, useValue: 'http://api.teste' },
      ],
    }).compileComponents();
  });

  it('mostra o plano, 30 dias e R$ 100 nos 5 primeiros meses e envia o código no cadastro', async () => {
    const harness = await abrir('/cadastro?convite=parceiras');
    const http = TestBed.inject(HttpTestingController);
    http.expectOne('http://api.teste/api/v1/conta/convites/parceiras').flush({
      nome: 'Parceiras fundadoras',
      plano: 'Parceiras',
      valorDoPlano: 179,
      diasDeTrial: 30,
      valorComDesconto: 100,
      mesesDeDesconto: 5,
    });
    harness.detectChanges();

    const raiz = harness.routeNativeElement as HTMLElement;
    const aviso = texto(raiz.querySelector('[data-testid="convite"]') as HTMLElement);
    expect(aviso).toContain('Convite Parceiras fundadoras');
    expect(aviso).toContain('Plano Parceiras, com 30 dias de teste grátis');
    expect(aviso).toContain('R$100.00/mês nos 5 primeiros meses');
    expect(aviso).toContain('R$179.00/mês a partir daí');
    expect(texto(raiz)).toContain('Teste grátis de 30 dias, sem cartão.');

    vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    preencher(raiz);
    harness.detectChanges();
    raiz.querySelector('form')!.dispatchEvent(new Event('submit'));

    const pedido = http.expectOne('http://api.teste/api/v1/conta/cadastro');
    expect(pedido.request.body.convite).toBe('parceiras');
    pedido.flush({ mensagem: 'Conta criada.', confirmacaoEnviada: true });
    http.verify();
  });

  it('convite esgotado avisa e cadastra sem o código', async () => {
    const harness = await abrir('/cadastro?convite=esgotado');
    const http = TestBed.inject(HttpTestingController);
    http.expectOne('http://api.teste/api/v1/conta/convites/esgotado').flush(
      { code: 'convite-indisponivel', message: 'Este convite não está mais disponível.' },
      { status: 404, statusText: 'Not Found' },
    );
    harness.detectChanges();

    const raiz = harness.routeNativeElement as HTMLElement;
    expect(raiz.querySelector('[data-testid="convite-indisponivel"]')).not.toBeNull();
    expect(texto(raiz)).toContain('Teste grátis de 14 dias, sem cartão.');

    vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    preencher(raiz);
    harness.detectChanges();
    raiz.querySelector('form')!.dispatchEvent(new Event('submit'));

    const pedido = http.expectOne('http://api.teste/api/v1/conta/cadastro');
    expect('convite' in pedido.request.body).toBe(false);
    pedido.flush({ mensagem: 'Conta criada.', confirmacaoEnviada: true });
    http.verify();
  });

  it('convite sem desconto mostra só o valor do plano', async () => {
    const harness = await abrir('/cadastro?convite=so-trial');
    TestBed.inject(HttpTestingController)
      .expectOne('http://api.teste/api/v1/conta/convites/so-trial')
      .flush({ nome: 'Feira', plano: 'Pro', valorDoPlano: 179, diasDeTrial: 21, valorComDesconto: null, mesesDeDesconto: null });
    harness.detectChanges();

    const aviso = texto((harness.routeNativeElement as HTMLElement).querySelector('[data-testid="convite"]') as HTMLElement);
    expect(aviso).toContain('21 dias de teste grátis');
    expect(aviso).toContain('Depois, R$179.00/mês.');
    expect(aviso).not.toContain('primeiros meses');
  });

  it('sem convite no link não consulta nada e mantém os 14 dias', async () => {
    const harness = await abrir('/cadastro');
    TestBed.inject(HttpTestingController).verify();
    expect(texto(harness.routeNativeElement as HTMLElement)).toContain('Teste grátis de 14 dias, sem cartão.');
  });
});
