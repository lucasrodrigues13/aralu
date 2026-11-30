import { TestBed } from '@angular/core/testing';
import { provideNativeDateAdapter } from '@angular/material/core';
import { MatDialog } from '@angular/material/dialog';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { of } from 'rxjs';
import { EventoResumo, NegocioClient } from '../../core/negocio.client';
import { ToastService } from '../../core/toast.service';
import { EventosPage } from './eventos.page';

const texto = (el: Element) => (el.textContent ?? '').replace(/\s+/g, ' ').trim();

describe('EventosPage: ?respostas=pendentes (SPEC-074 §5.6)', () => {
  const evento = (id: string, nome: string, semResposta: number) =>
    ({
      id, nome, situacao: 'EmAndamento', tipo: 'Casamento', tipoOutro: null, data: '2030-06-20', diasRestantes: 100, tags: [],
      tarefasConcluidas: 0, tarefas: 0, convidadosConfirmados: 1, convidados: 10, convidadosSemResposta: semResposta,
    }) as EventoResumo;

  const eventosDaApi = vi.fn();
  const navegar = vi.fn();

  function montar(consulta: Record<string, string>, lista: EventoResumo[]) {
    eventosDaApi.mockReset();
    eventosDaApi.mockReturnValue(of(lista));
    navegar.mockReset();
    navegar.mockResolvedValue(true);
    TestBed.configureTestingModule({
      imports: [EventosPage],
      providers: [
        provideNoopAnimations(),
        provideNativeDateAdapter(),
        provideRouter([]),
        { provide: NegocioClient, useValue: { eventos: eventosDaApi, estatisticas: () => of(null) } },
        { provide: MatDialog, useValue: { open: vi.fn() } },
        { provide: ToastService, useValue: { erro: vi.fn(), sucesso: vi.fn() } },
        { provide: ActivatedRoute, useValue: { queryParamMap: of(convertToParamMap(consulta)), snapshot: { queryParamMap: convertToParamMap(consulta) } } },
      ],
    });
    const roteador = TestBed.inject(Router);
    vi.spyOn(roteador, 'navigate').mockImplementation(navegar);
    const fixture = TestBed.createComponent(EventosPage);
    fixture.detectChanges();
    return { fixture, raiz: fixture.nativeElement as HTMLElement };
  }

  it('o cartão da Hoje pede só eventos em andamento com convidado sem resposta ao servidor', () => {
    montar({ situacao: 'EmAndamento', respostas: 'pendentes' }, [evento('e1', 'Casamento A', 12)]);

    expect(eventosDaApi).toHaveBeenCalledWith(expect.objectContaining({ situacao: 'EmAndamento', respostas: 'pendentes' }));
  });

  it('mostra o aviso com a contagem e a coluna "Sem resposta" cuja soma é o número do cartão (critério 9)', () => {
    const { raiz } = montar({ situacao: 'EmAndamento', respostas: 'pendentes' }, [evento('e1', 'Casamento A', 12), evento('e2', 'Debut B', 30)]);

    expect(texto(raiz.querySelector('div.bg-light-info[role="status"]')!)).toContain('Mostrando 2 eventos com 42 convidados sem resposta.');
    expect(Array.from(raiz.querySelectorAll('th')).some((th) => texto(th) === 'Sem resposta')).toBe(true);
    const numeros = Array.from(raiz.querySelectorAll('td a[aria-label$="convidados sem resposta"]')).map((a) => Number(texto(a)));
    expect(numeros.reduce((soma, n) => soma + n, 0)).toBe(42);
  });

  it('o número da linha leva aos convidados do evento já filtrados em Pendente', () => {
    const { raiz } = montar({ situacao: 'EmAndamento', respostas: 'pendentes' }, [evento('e1', 'Casamento A', 12)]);

    const link = raiz.querySelector('td a[aria-label="12 convidados sem resposta"]') as HTMLAnchorElement;
    expect(link.getAttribute('href')).toBe('/eventos/e1/convidados?situacao=Pendente');
  });

  it('"Ver todos os eventos" tira o filtro e fica em Em andamento', () => {
    const { raiz } = montar({ situacao: 'EmAndamento', respostas: 'pendentes' }, [evento('e1', 'Casamento A', 12)]);

    (Array.from(raiz.querySelectorAll('button')).find((b) => texto(b) === 'Ver todos os eventos') as HTMLButtonElement).click();

    expect(navegar).toHaveBeenCalledWith(['/eventos'], { queryParams: { situacao: 'EmAndamento' } });
  });

  it('com o filtro e nenhum evento: "Nenhum convidado sem resposta"', () => {
    const { raiz } = montar({ situacao: 'EmAndamento', respostas: 'pendentes' }, []);

    expect(texto(raiz)).toContain('Nenhum convidado sem resposta');
    expect(texto(raiz)).toContain('Todos os convidados dos eventos em andamento já responderam.');
  });

  it('sem o filtro, a tela fica como estava: sem aviso, sem a coluna e sem mandar respostas ao servidor', () => {
    const { raiz } = montar({}, [evento('e1', 'Casamento A', 12)]);

    expect(raiz.querySelector('div.bg-light-info[role="status"]')).toBeNull();
    expect(Array.from(raiz.querySelectorAll('th')).some((th) => texto(th) === 'Sem resposta')).toBe(false);
    expect(eventosDaApi).toHaveBeenCalledWith(expect.objectContaining({ respostas: '' }));
  });
});
