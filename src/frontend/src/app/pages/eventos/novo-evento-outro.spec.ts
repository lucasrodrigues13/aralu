import { TestBed } from '@angular/core/testing';
import { provideNativeDateAdapter } from '@angular/material/core';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { Router } from '@angular/router';
import { of } from 'rxjs';
import { NegocioClient } from '../../core/negocio.client';
import { ToastService } from '../../core/toast.service';
import { NovoEventoDados, NovoEventoDialog } from './novo-evento.dialog';

const texto = (el: HTMLElement) => (el.textContent ?? '').replace(/\s+/g, ' ');

describe('NovoEventoDialog: tipo "Outro" (SPEC-072)', () => {
  const criarEvento = vi.fn();
  const erro = vi.fn();

  function montar(dados: NovoEventoDados | null = null) {
    criarEvento.mockReset();
    erro.mockReset();
    TestBed.configureTestingModule({
      imports: [NovoEventoDialog],
      providers: [
        provideNoopAnimations(),
        provideNativeDateAdapter(),
        { provide: Router, useValue: { navigate: vi.fn() } },
        { provide: MAT_DIALOG_DATA, useValue: dados },
        { provide: MatDialogRef, useValue: { close: vi.fn() } },
        { provide: ToastService, useValue: { erro, sucesso: vi.fn() } },
        { provide: NegocioClient, useValue: { clientes: () => of([]), criarEvento } },
      ],
    });
    const fixture = TestBed.createComponent(NovoEventoDialog);
    fixture.detectChanges();
    const c = fixture.componentInstance as unknown as {
      escolherTipo(tipo: string): void;
      form: import('@angular/forms').FormGroup;
    };
    const raiz = fixture.nativeElement as HTMLElement;
    const enviar = () => {
      raiz.querySelector('form')!.dispatchEvent(new Event('submit'));
      fixture.detectChanges();
    };
    return { fixture, raiz, c, enviar };
  }

  it('"Outro" é a última opção de tipo, com o ícone de evento', () => {
    const { raiz } = montar();
    const chips = Array.from(raiz.querySelectorAll('mat-chip-option')).map((chip) => texto(chip as HTMLElement));

    expect(chips).toHaveLength(6);
    expect(chips.at(-1)).toContain('Outro');
    expect(Array.from(raiz.querySelectorAll('mat-chip-option')).at(-1)?.querySelector('mat-icon')?.getAttribute('data-icone')).toBe('event');
  });

  it('com "Outro" aparece "Qual tipo de evento?" antes do nome, com contador, e só um local, sem padrinhos', () => {
    const { fixture, raiz, c } = montar();
    expect(raiz.querySelector('input[aria-label="Qual tipo de evento?"]')).toBeNull();

    c.escolherTipo('Outro');
    fixture.detectChanges();

    const campoTipo = raiz.querySelector('input[aria-label="Qual tipo de evento?"]') as HTMLInputElement;
    expect(campoTipo.maxLength).toBe(40);
    expect(texto(raiz)).toContain('0/40');
    const rotulos = Array.from(raiz.querySelectorAll('mat-label')).map((l) => texto(l as HTMLElement));
    expect(rotulos.findIndex((r) => r.includes('Qual tipo de evento?'))).toBeLessThan(rotulos.findIndex((r) => r.includes('Nome do evento')));
    expect(rotulos.some((r) => r.includes('Local do evento'))).toBe(true);
    expect(rotulos.some((r) => r.includes('Local da cerimônia'))).toBe(false);
  });

  it('sem o tipo digitado, não envia e avisa "Informe o tipo do evento." (critério 2)', () => {
    const { fixture, c, enviar } = montar();
    c.escolherTipo('Outro');
    fixture.detectChanges();
    c.form.patchValue({ primeiroNome: 'Bodas de prata de Rosa e Luís' });

    enviar();

    expect(criarEvento).not.toHaveBeenCalled();
    expect(erro).toHaveBeenCalledWith('Informe o tipo do evento.');
  });

  it('com o tipo digitado, envia tipo Outro e o nome livre sem os espaços das pontas (critério 1)', () => {
    const { fixture, c, enviar } = montar();
    criarEvento.mockReturnValue(of({ id: 'e1' }));
    c.escolherTipo('Outro');
    fixture.detectChanges();
    c.form.patchValue({ tipoOutro: '  Bodas de prata ', primeiroNome: 'Bodas de prata de Rosa e Luís' });

    enviar();

    expect(criarEvento).toHaveBeenCalledTimes(1);
    expect(criarEvento.mock.calls[0][0]).toMatchObject({ tipo: 'Outro', tipoOutro: 'Bodas de prata', primeiroNome: 'Bodas de prata de Rosa e Luís' });
  });

  it('trocar para outro tipo não envia o nome livre (o texto fica na tela, caso a pessoa volte)', () => {
    const { fixture, c, enviar } = montar();
    criarEvento.mockReturnValue(of({ id: 'e1' }));
    c.escolherTipo('Outro');
    c.form.patchValue({ tipoOutro: 'Bodas de prata', primeiroNome: 'Ana & Bia' });
    c.escolherTipo('Casamento');
    fixture.detectChanges();

    enviar();

    expect(criarEvento.mock.calls[0][0]).toMatchObject({ tipo: 'Casamento', tipoOutro: null });
    expect(c.form.controls['tipoOutro'].value).toBe('Bodas de prata');
  });

  it('a oportunidade que vira evento traz o nome livre já preenchido (card #66)', () => {
    const { fixture, raiz, c } = montar({
      oportunidadeId: 'o1', tipo: 'Outro', tipoOutro: 'Bodas de ouro', nome: 'Bodas de ouro Marina', data: null, hora: null, convidados: null,
      localCerimonia: null, localRecepcao: null, clienteId: null,
    });
    fixture.detectChanges();

    expect((raiz.querySelector('input[aria-label="Qual tipo de evento?"]') as HTMLInputElement).value).toBe('Bodas de ouro');
    expect(c.form.controls['tipoOutro'].value).toBe('Bodas de ouro');
  });
});
