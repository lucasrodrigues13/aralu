import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { AssistentesClient } from '../../core/assistentes.client';
import { EtapaEvento, NegocioClient, Tarefa } from '../../core/negocio.client';
import { ToastService } from '../../core/toast.service';
import { EventoTarefasComponent } from './evento-tarefas.component';
import { valorDaEtapa } from './grupo-tarefa';

/** Serviços e etapas do evento que o cliente falso devolve (SPEC-083). */
let servicosDoEvento: { id: string; nome: string }[] = [];
let etapasDoEvento: EtapaEvento[] = [];

function tarefa(parcial: Partial<Tarefa> & Pick<Tarefa, 'id' | 'titulo'>): Tarefa {
  return {
    eventoId: 'evento-1',
    evento: 'Ana & Bruno',
    descricao: null,
    prazoRelativo: null,
    prazo: null,
    situacao: 'Pendente',
    responsavelContaId: 'conta',
    prioridade: 'Media',
    visibilidade: 'SoEu',
    servicoEventoId: null,
    servico: null,
    responsaveis: [{ papel: 'Organizer', referenciaId: 'conta' }],
    checklist: [],
    comentarios: [],
    anexos: [],
    grupoPrazo: null,
    eventoEmAndamento: true,
    tags: [],
    atrasada: false,
    ...parcial,
  };
}

function montar(situacaoEvento: string, tarefas: Tarefa[], dialogo: Pick<MatDialog, 'open'> = {
  open: () => ({ afterClosed: () => of(false) }) as never,
}): ComponentFixture<EventoTarefasComponent> {
  TestBed.configureTestingModule({
    imports: [EventoTarefasComponent],
    providers: [
      provideRouter([]),
      provideNoopAnimations(),
      {
        provide: NegocioClient,
        useValue: {
          evento: () => of({ situacao: situacaoEvento, tipo: 'Casamento', servicos: servicosDoEvento, data: '2026-12-21' }),
          etapasDoEvento: () => of(etapasDoEvento),
          tarefasDoEvento: () => of(tarefas),
        },
      },
      { provide: MatDialog, useValue: dialogo },
      { provide: AssistentesClient, useValue: { nomes: () => of([]) } },
      { provide: ToastService, useValue: { erro: () => undefined, sucesso: () => undefined, desfazer: () => undefined } },
    ],
  });
  const fixture = TestBed.createComponent(EventoTarefasComponent);
  fixture.componentRef.setInput('eventoId', 'evento-1');
  fixture.detectChanges();
  return fixture;
}

describe('Tarefas do evento no Resumo', () => {
  afterEach(() => {
    TestBed.resetTestingModule();
    servicosDoEvento = [];
    etapasDoEvento = [];
    localStorage.removeItem('aralu.tarefas-evento.modo');
  });

  function comEtapas(): Tarefa[] {
    servicosDoEvento = [{ id: 's1', nome: 'Música' }, { id: 's2', nome: 'Buffet' }];
    etapasDoEvento = [{ id: 'e1', nome: 'Reta final', ordem: 0 }, { id: 'e2', nome: 'Pós-evento', ordem: 1 }];
    return [
      tarefa({ id: '1', titulo: 'Contratar banda', servicoEventoId: 's1', servico: 'Música', prazo: '2026-11-18' }),
      tarefa({ id: '2', titulo: 'Conferir lista', etapaEventoId: 'e1', etapa: 'Reta final', prazo: '2026-12-15' }),
      tarefa({ id: '3', titulo: 'Solta' }),
    ];
  }

  const textos = (raiz: HTMLElement, seletor: string) => [...raiz.querySelectorAll(seletor)].map((item) => item.textContent?.trim() ?? '');

  it('começa por tempo faltante e a visão por serviço mostra serviços, etapas e Sem serviço, com os vazios', () => {
    const fixture = montar('EmAndamento', comEtapas());
    const raiz = fixture.nativeElement as HTMLElement;

    expect(raiz.querySelector('.modo-agrupamento [aria-checked="true"]')?.textContent).toContain('Por tempo faltante');
    expect(textos(raiz, '.nome-grupo')).toEqual(['1 mês antes', '6 dias antes', 'Sem prazo']);

    const porServico = [...raiz.querySelectorAll<HTMLButtonElement>('.modo-agrupamento button')].find((botao) => botao.textContent?.includes('Por serviço'))!;
    porServico.click();
    fixture.detectChanges();

    expect(textos(raiz, '.nome-grupo')).toEqual(['Música', 'Buffet', 'Reta final', 'Pós-evento', 'Sem serviço']);
    expect(textos(raiz, '.contagem-grupo')).toEqual(['1 tarefa', '0 tarefas', '1 tarefa', '0 tarefas', '1 tarefa']);
    // Os blocos começam recolhidos, cada um com o seu "+ Tarefa".
    expect(raiz.querySelectorAll('tr.linha-tarefa').length).toBe(0);
    expect(raiz.querySelectorAll('.grupo-acoes').length).toBe(5);
    expect(localStorage.getItem('aralu.tarefas-evento.modo')).toBe('servico');
  });

  it('lembra a visão escolhida no navegador', () => {
    localStorage.setItem('aralu.tarefas-evento.modo', 'servico');
    const raiz = montar('EmAndamento', comEtapas()).nativeElement as HTMLElement;

    expect(raiz.querySelector('.modo-agrupamento [aria-checked="true"]')?.textContent).toContain('Por serviço');
    expect(textos(raiz, '.nome-grupo')[0]).toBe('Música');
  });

  it('o filtro Serviço lista as etapas e filtra por etapa nas duas visões', () => {
    const fixture = montar('EmAndamento', comEtapas());
    const raiz = fixture.nativeElement as HTMLElement;
    const componente = fixture.componentInstance as unknown as {
      servicoEvento: { set(valor: string): void };
      trocarModo(modo: string): void;
    };

    componente.servicoEvento.set(valorDaEtapa('e1'));
    fixture.detectChanges();

    expect(raiz.textContent).toContain('1 tarefa encontrada');
    expect(textos(raiz, 'tr.linha-tarefa .link-nome')).toEqual(['Conferir lista']);

    componente.trocarModo('servico');
    fixture.detectChanges();

    // Filtrando, só fica o bloco com tarefa encontrada, e ele já vem aberto.
    expect(textos(raiz, '.nome-grupo')).toEqual(['Reta final']);
    expect(textos(raiz, 'tr.linha-tarefa .link-nome')).toEqual(['Conferir lista']);
  });

  it('"+ Tarefa" do bloco abre o formulário apontando para a etapa', () => {
    localStorage.setItem('aralu.tarefas-evento.modo', 'servico');
    let dados: unknown;
    const fixture = montar('EmAndamento', comEtapas(), {
      open: ((_componente: unknown, config: { data: unknown }) => {
        dados = config.data;
        return { afterClosed: () => of(false) };
      }) as never,
    });
    const raiz = fixture.nativeElement as HTMLElement;

    (raiz.querySelector('[aria-label="Nova tarefa em Reta final"]') as HTMLButtonElement).click();

    expect(dados).toEqual({ eventoId: 'evento-1', etapaEventoId: 'e1' });
  });

  it('agrupa as tarefas pela distância até o evento', () => {
    const fixture = montar('EmAndamento', [
      tarefa({ id: '1', titulo: 'Depois', prazo: '2026-12-01' }),
      tarefa({ id: '2', titulo: 'Antes', prazo: '2026-11-18' }),
    ]);
    const raiz = fixture.nativeElement as HTMLElement;
    const grupos = [...raiz.querySelectorAll('.nome-grupo')].map((item) => item.textContent?.trim());
    const linhas = [...raiz.querySelectorAll('tr.linha-tarefa')].map((linha) => linha.textContent ?? '');

    expect(raiz.textContent).toContain('Nova tarefa');
    expect(raiz.textContent).toContain('Adicionar em massa');
    expect(raiz.textContent).toContain('2 tarefas encontradas');
    expect(raiz.querySelector('mat-button-toggle-group')).toBeNull();
    expect(grupos).toEqual(['1 mês antes', '2 semanas antes']);
    expect(linhas[0]).toContain('Antes');
    expect(linhas[1]).toContain('Depois');
  });

  it('a barra de ações não é um toolbar: sem role nem aria-label (o teclado não navega por setas nela)', () => {
    const raiz = montar('EmAndamento', [tarefa({ id: '1', titulo: 'Lista' })]).nativeElement as HTMLElement;
    const barra = raiz.querySelector('.barra-lista') as HTMLElement;

    expect(barra).not.toBeNull();
    expect(barra.hasAttribute('role')).toBe(false);
    expect(barra.hasAttribute('aria-label')).toBe(false);
    expect(raiz.querySelector('[role="toolbar"]')).toBeNull();
  });

  it('não mostra Nova tarefa quando o evento não está em andamento', () => {
    const raiz = montar('Concluido', []).nativeElement as HTMLElement;

    expect(raiz.textContent).not.toContain('Nova tarefa');
    expect(raiz.textContent).toContain('Nenhuma tarefa ainda');
  });

  it('Nova tarefa abre o modal de criação', () => {
    let dados: { eventoId?: string; tarefa?: unknown } | undefined;
    const fixture = montar('EmAndamento', [tarefa({ id: '1', titulo: 'Lista' })], {
      open: ((_componente: unknown, config: { data: { eventoId?: string; tarefa?: unknown } }) => {
        dados = config.data;
        return { afterClosed: () => of(false) };
      }) as never,
    });
    const botao = [...fixture.nativeElement.querySelectorAll('button')].find((item) =>
      (item.textContent ?? '').includes('Nova tarefa'),
    ) as HTMLButtonElement;

    botao.click();

    expect(dados).toEqual({ eventoId: 'evento-1' });
  });

  it('mostrarAtrasadas filtra só as atrasadas', () => {
    const fixture = montar('EmAndamento', [
      tarefa({ id: '1', titulo: 'Velha', prazo: '2020-01-01', atrasada: true }),
      tarefa({ id: '2', titulo: 'Concluída velha', prazo: '2020-01-01', situacao: 'Concluida' }),
      tarefa({ id: '3', titulo: 'Futura', prazo: '2099-01-01' }),
    ]);
    fixture.componentInstance.mostrarAtrasadas();
    fixture.detectChanges();
    const linhas = [...(fixture.nativeElement as HTMLElement).querySelectorAll('tr.linha-tarefa')].map((linha) => linha.textContent ?? '');

    expect(linhas.length).toBe(1);
    expect(linhas[0]).toContain('Velha');
  });

  it('marcar a tarefa conclui, risca o título e avisa o Resumo', () => {
    const fixture = montar('EmAndamento', [tarefa({ id: '1', titulo: 'Buffet' })]);
    const pedidos: [string, boolean][] = [];
    const negocio = TestBed.inject(NegocioClient) as unknown as Record<string, unknown>;
    negocio['concluirTarefa'] = (id: string, concluida: boolean) => {
      pedidos.push([id, concluida]);
      return of(tarefa({ id, titulo: 'Buffet', situacao: concluida ? 'Concluida' : 'Pendente' }));
    };
    let avisos = 0;
    fixture.componentInstance.mudou.subscribe(() => avisos++);
    const raiz = fixture.nativeElement as HTMLElement;

    (raiz.querySelector('tr.linha-tarefa .concluir input') as HTMLInputElement).click();
    fixture.detectChanges();

    expect(pedidos).toEqual([['1', true]]);
    expect(avisos).toBe(1);
    expect(raiz.querySelector('tr.linha-tarefa .titulo-tarefa.concluida')).not.toBeNull();
  });
});
