import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { of } from 'rxjs';
import { NegocioClient } from '../core/negocio.client';
import { EtapaNomeDialog } from '../pages/tarefas/etapa-nome.dialog';
import { valorDaEtapa } from '../pages/tarefas/grupo-tarefa';
import { SeletorServicoComponent } from './seletor-servico.component';

describe('Seletor de serviço ou etapa', () => {
  afterEach(() => TestBed.resetTestingModule());

  function montar(nomeDoModal: string | undefined) {
    const abertos: { componente: unknown; dados: unknown }[] = [];
    TestBed.configureTestingModule({
      imports: [SeletorServicoComponent],
      providers: [
        provideNoopAnimations(),
        { provide: NegocioClient, useValue: { servicosConta: () => of([{ id: 's1', nome: 'Música' }]) } },
        {
          provide: MatDialog,
          useValue: {
            open: (componente: unknown, config: { data: unknown }) => {
              abertos.push({ componente, dados: config.data });
              return { afterClosed: () => of(nomeDoModal) };
            },
          },
        },
      ],
    });
    const fixture = TestBed.createComponent(SeletorServicoComponent);
    fixture.componentRef.setInput('etapas', [{ id: 'e1', nome: 'Reta final' }]);
    fixture.detectChanges();
    return { fixture, abertos };
  }

  /** Abre a lista e devolve o texto das opções. */
  function opcoes(fixture: ReturnType<typeof montar>['fixture']): string[] {
    const campo = fixture.nativeElement.querySelector('input') as HTMLInputElement;
    campo.dispatchEvent(new Event('focusin'));
    campo.click();
    fixture.detectChanges();
    return Array.from(document.querySelectorAll('mat-option')).map((opcao) => opcao.textContent?.trim() ?? '');
  }

  it('só oferece "Adicionar etapa" quando quem usa permite', () => {
    const { fixture } = montar(undefined);
    expect(opcoes(fixture).some((texto) => texto.includes('Adicionar etapa'))).toBe(false);
  });

  it('"Adicionar etapa" pede o nome (com as etapas que já existem) e avisa quem usa', () => {
    const { fixture, abertos } = montar('Pós-evento');
    fixture.componentRef.setInput('permiteEtapa', true);
    fixture.detectChanges();
    const pedidas: string[] = [];
    fixture.componentInstance.etapaPedida.subscribe((nome) => pedidas.push(nome));

    expect(opcoes(fixture).some((texto) => texto.includes('Adicionar etapa'))).toBe(true);
    const opcao = Array.from(document.querySelectorAll<HTMLElement>('mat-option')).find((item) => item.textContent?.includes('Adicionar etapa'));
    opcao?.click();
    fixture.detectChanges();

    expect(abertos.length).toBe(1);
    expect(abertos[0].componente).toBe(EtapaNomeDialog);
    expect(abertos[0].dados).toEqual({ sugestao: '', existentes: ['Reta final'] });
    expect(pedidas).toEqual(['Pós-evento']);
  });

  it('escolher de novo o serviço que já estava no campo mostra o nome, não o id', () => {
    const { fixture } = montar(undefined);
    fixture.componentInstance.writeValue('s1');
    fixture.detectChanges();
    opcoes(fixture);
    const opcao = Array.from(document.querySelectorAll<HTMLElement>('mat-option')).find((item) => item.textContent?.trim() === 'Música');
    opcao?.click();
    fixture.detectChanges();
    expect((fixture.nativeElement.querySelector('input') as HTMLInputElement).value).toBe('Música');
  });

  it('mostra o nome da etapa escolhida', () => {
    const { fixture } = montar(undefined);
    fixture.componentInstance.writeValue(valorDaEtapa('e1'));
    fixture.detectChanges();
    expect((fixture.nativeElement.querySelector('input') as HTMLInputElement).value).toBe('Reta final');
  });
});
