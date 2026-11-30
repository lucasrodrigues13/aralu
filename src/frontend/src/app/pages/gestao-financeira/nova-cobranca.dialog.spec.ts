import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { provideNativeDateAdapter } from '@angular/material/core';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { of, throwError } from 'rxjs';
import { AuthService } from '../../core/auth.service';
import { Cliente, ContratoFunil, EventoResumo, NegocioClient } from '../../core/negocio.client';
import { ToastService } from '../../core/toast.service';
import { NovaCobrancaDados, NovaCobrancaDialog } from './nova-cobranca.dialog';

const texto = (el: HTMLElement) => (el.textContent ?? '').replace(/\s+/g, ' ');

describe('NovaCobrancaDialog (SPEC-071)', () => {
  const ana = { id: 'c1', nome: 'Ana Souza', celular: '11988887777' } as Cliente;
  const evento = { id: 'e1', nome: 'Casamento Ana e Bia', data: '2099-06-20', tipo: 'Casamento' } as EventoResumo;
  const lancarCobranca = vi.fn();
  const fechar = vi.fn();
  const sucesso = vi.fn();

  function montar(opcoes: { pode?: (modulo: string) => boolean; contratos?: ContratoFunil[]; eventoId?: string | null } = {}) {
    lancarCobranca.mockReset();
    fechar.mockReset();
    sucesso.mockReset();
    const dados: NovaCobrancaDados = { contratos: opcoes.contratos ?? [], eventoId: opcoes.eventoId ?? null };
    TestBed.configureTestingModule({
      imports: [NovaCobrancaDialog],
      providers: [
        provideNoopAnimations(),
        provideNativeDateAdapter(),
        { provide: MAT_DIALOG_DATA, useValue: dados },
        { provide: MatDialogRef, useValue: { close: fechar } },
        { provide: AuthService, useValue: { pode: opcoes.pode ?? (() => true) } },
        { provide: ToastService, useValue: { sucesso, erro: vi.fn() } },
        {
          provide: NegocioClient,
          useValue: {
            eventos: () => of([evento]),
            clientes: () => of([ana]),
            clientesDoEvento: () => of([ana]),
            lancarCobranca,
          },
        },
      ],
    });
    const fixture = TestBed.createComponent(NovaCobrancaDialog);
    fixture.detectChanges();
    const componente = fixture.componentInstance as unknown as {
      form: import('@angular/forms').FormGroup;
      aoEscolherEvento(e: EventoResumo): void;
      aoEscolherCliente(c: Cliente): void;
    };
    return { fixture, raiz: fixture.nativeElement as HTMLElement, c: componente };
  }

  function preencherEscolhendoAna(c: ReturnType<typeof montar>['c'], fixture: { detectChanges(): void }): void {
    c.form.controls['cliente'].setValue(ana);
    c.aoEscolherCliente(ana);
    c.form.patchValue({ valor: 10000, quantidade: 1, primeira: new Date(2099, 2, 10) });
    fixture.detectChanges();
  }

  it('mostra a prévia das parcelas e o total quando o pedido fecha', () => {
    const { fixture, raiz, c } = montar();
    expect(texto(raiz)).toContain('Preencha o valor total e o vencimento da 1ª parcela para ver as parcelas.');

    c.form.patchValue({ valor: 10000, quantidade: 1, primeira: new Date(2099, 2, 10), comEntrada: true, baseEntrada: 'Porcentagem', valorEntrada: 30, dataEntrada: new Date(2099, 0, 5) });
    fixture.detectChanges();

    const linhas = Array.from(raiz.querySelectorAll('tbody tr')).map((tr) => texto(tr as HTMLElement));
    expect(linhas[0]).toContain('Entrada');
    expect(linhas[0]).toContain('3.000,00');
    expect(linhas[1]).toContain('Parcela 1');
    expect(linhas[1]).toContain('7.000,00');
    expect(linhas[2]).toContain('Total');
    expect(linhas[2]).toContain('10.000,00');
  });

  it('o campo Evento mostra o rótulo do tipo ("15 anos"), não o valor cru ("QuinzeAnos")', () => {
    const { c } = montar();
    const rotulo = (c as unknown as { rotuloTipo(tipo: string): string }).rotuloTipo.bind(c);
    expect(rotulo('QuinzeAnos')).toBe('15 anos');
    expect(rotulo('Aniversario')).toBe('Aniversário');
    expect(rotulo('TipoQueNaoExiste')).toBe('TipoQueNaoExiste');
  });

  it('entrada que não fecha com o total mostra o aviso e não deixa lançar', () => {
    const { fixture, raiz, c } = montar();
    preencherEscolhendoAna(c, fixture);

    c.form.patchValue({ comEntrada: true, baseEntrada: 'Valor', valorEntrada: 10000, dataEntrada: new Date(2099, 0, 5) });
    fixture.detectChanges();
    raiz.querySelector('form')!.dispatchEvent(new Event('submit'));
    fixture.detectChanges();

    expect(texto(raiz)).toContain('A entrada precisa ser menor que o valor total.');
    expect(lancarCobranca).not.toHaveBeenCalled();
  });

  it('cliente da conta, à vista: envia só o clienteId, o valor e o parcelamento (critério 1)', () => {
    const { fixture, raiz, c } = montar();
    lancarCobranca.mockReturnValue(of({}));
    preencherEscolhendoAna(c, fixture);

    raiz.querySelector('form')!.dispatchEvent(new Event('submit'));

    expect(lancarCobranca).toHaveBeenCalledWith({
      clienteId: 'c1',
      clienteNovo: null,
      eventoId: null,
      valorTotal: 10000,
      parcelamento: { quantidadeParcelas: 1, primeiraParcela: '2099-03-10', comEntrada: false, baseEntrada: null, valorEntrada: null, dataEntrada: null },
    });
    expect(sucesso).toHaveBeenCalledWith('Cobrança lançada. As parcelas já estão na lista.');
    expect(fechar).toHaveBeenCalledWith(true);
  });

  it('cliente novo com evento: envia nome e WhatsApp, sem clienteId (critério 2)', () => {
    const { fixture, raiz, c } = montar();
    lancarCobranca.mockReturnValue(of({}));
    c.form.controls['cliente'].setValue('__novo__');
    c.aoEscolherCliente('__novo__' as unknown as Cliente);
    fixture.detectChanges();
    c.form.controls['evento'].setValue(evento);
    c.aoEscolherEvento(evento);
    c.form.patchValue({ clienteNome: 'Marina Lopes', clienteWhatsApp: '(11) 97777-6666', valor: 5000, quantidade: 2, primeira: new Date(2099, 4, 1) });
    fixture.detectChanges();

    raiz.querySelector('form')!.dispatchEvent(new Event('submit'));

    const pedido = lancarCobranca.mock.calls[0][0];
    expect(pedido.clienteId).toBeNull();
    expect(pedido.clienteNovo).toEqual({ nome: 'Marina Lopes', whatsApp: '(11) 97777-6666' });
    expect(pedido.eventoId).toBe('e1');
    expect(pedido.parcelamento.quantidadeParcelas).toBe(2);
  });

  it('sem cliente, valor ou 1ª parcela: não chama a API e mostra os erros de campo', () => {
    const { fixture, raiz } = montar();

    raiz.querySelector('form')!.dispatchEvent(new Event('submit'));
    fixture.detectChanges();

    expect(lancarCobranca).not.toHaveBeenCalled();
    const t = texto(raiz);
    expect(t).toContain('Escolha um cliente ou crie um novo.');
    expect(t).toContain('Informe o valor total.');
    expect(t).toContain('Informe o vencimento da 1ª parcela.');
  });

  it('o servidor recusou: a mensagem dele aparece no diálogo, que continua aberto com o que foi digitado', () => {
    const { fixture, raiz, c } = montar();
    lancarCobranca.mockReturnValue(
      throwError(() => new HttpErrorResponse({ status: 400, error: { code: 'validacao', message: 'O valor total passa do limite permitido.' } })),
    );
    preencherEscolhendoAna(c, fixture);

    raiz.querySelector('form')!.dispatchEvent(new Event('submit'));
    fixture.detectChanges();

    const alerta = raiz.querySelector('[role="alert"]');
    expect(alerta?.textContent).toContain('O valor total passa do limite permitido.');
    expect(fechar).not.toHaveBeenCalled();
    expect(c.form.controls['valor'].value).toBe(10000);
  });

  it('escolher o evento sugere a 1ª parcela 10 dias antes e preenche o cliente com o primeiro dele', () => {
    const { fixture, raiz, c } = montar();

    c.form.controls['evento'].setValue(evento);
    c.aoEscolherEvento(evento);
    fixture.detectChanges();

    expect(c.form.controls['primeira'].value).toEqual(new Date(2099, 5, 10));
    expect((c.form.controls['cliente'].value as Cliente).id).toBe('c1');
    expect(texto(raiz)).toContain('10 dias antes do evento. Pode mudar.');
    expect(texto(raiz)).toContain('Vinculado: Ana Souza');
  });

  it('vindo da aba Financeiro do evento (?evento=), o evento já abre escolhido', () => {
    const { c } = montar({ eventoId: 'e1' });

    expect((c.form.controls['evento'].value as EventoResumo).id).toBe('e1');
  });

  it('avisa quando o evento já tem cobrança, sem impedir lançar outra', () => {
    const existente = { id: 'k1', eventoId: 'e1', situacao: 'EmAndamento', valorTotal: 10000 } as ContratoFunil;
    const { fixture, raiz, c } = montar({ contratos: [existente] });

    c.form.controls['evento'].setValue(evento);
    c.aoEscolherEvento(evento);
    fixture.detectChanges();

    expect(texto(raiz)).toContain('Este evento já tem uma cobrança de');
    expect(texto(raiz)).toContain('Confira antes de lançar outra.');
    expect(raiz.querySelector('button[type="submit"]')?.hasAttribute('disabled')).toBe(false);
  });

  it('cobrança cancelada não conta no aviso de dobro', () => {
    const cancelada = { id: 'k1', eventoId: 'e1', situacao: 'Cancelado', valorTotal: 10000 } as ContratoFunil;
    const { fixture, raiz, c } = montar({ contratos: [cancelada] });

    c.form.controls['evento'].setValue(evento);
    c.aoEscolherEvento(evento);
    fixture.detectChanges();

    expect(texto(raiz)).not.toContain('Este evento já tem uma cobrança');
  });

  it('sem acesso a Eventos e a Clientes: sem os seletores, só cliente novo com nome e WhatsApp', () => {
    const { raiz } = montar({ pode: () => false });

    expect(raiz.querySelector('input[aria-label="Evento (opcional)"]')).toBeNull();
    expect(raiz.querySelector('input[aria-label="Cliente"]')).toBeNull();
    expect(raiz.querySelector('input[aria-label="Nome do cliente"]')).not.toBeNull();
    expect(raiz.querySelector('input[aria-label="WhatsApp"]')).not.toBeNull();
    expect(texto(raiz)).toContain('Cadastre o cliente com nome e WhatsApp.');
  });
});
