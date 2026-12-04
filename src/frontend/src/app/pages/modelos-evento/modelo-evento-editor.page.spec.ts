import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { Observable, Subject, firstValueFrom, isObservable, of, throwError } from 'rxjs';
import { NegocioClient } from '../../core/negocio.client';
import { ToastService } from '../../core/toast.service';
import { ModeloEventoEditorPage } from './modelo-evento-editor.page';

const MODELO = {
  id: 'm1',
  nome: 'Padrão casamento',
  tipo: 'Casamento',
  permissoes: null,
  servicos: [{ id: 's1', servicoContaId: 'c1', nome: 'Buffet', valorEstimado: null, noCadastro: true }],
  etapas: [{ id: 'e1', nome: 'Reta final', ordem: 0 }],
  tarefas: [
    { id: 't1', servicoModeloId: 's1', etapaModeloId: null, titulo: 'Contratar buffet', descricao: null, prazoRelativo: null, prioridade: 'Media', visibilidade: 'SoEu', responsaveis: ['Organizer'], checklist: [] },
    { id: 't2', servicoModeloId: null, etapaModeloId: 'e1', titulo: 'Conferir lista', descricao: null, prazoRelativo: null, prioridade: 'Media', visibilidade: 'SoEu', responsaveis: ['Organizer'], checklist: [] },
  ],
  vinculos: [],
};

interface Pedido { nome: string; etapas: { chave: string; nome: string }[]; tarefas: { titulo: string; etapaChave: string | null; servicoChave: string | null }[] }

describe('Editor do modelo de evento: salvamento automático', () => {
  let pedidos: Pedido[];
  let resposta: () => Observable<unknown>;
  let desfazer: (() => void) | null;
  let confirmacoes: number;

  function montar(): ComponentFixture<ModeloEventoEditorPage> {
    pedidos = [];
    resposta = () => of(MODELO);
    desfazer = null;
    confirmacoes = 0;
    TestBed.configureTestingModule({
      imports: [ModeloEventoEditorPage],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: { get: () => 'm1' } } } },
        {
          provide: NegocioClient,
          useValue: {
            briefings: () => of([]),
            roteiros: () => of([]),
            inspiracoes: () => of([]),
            mensagens: () => of([]),
            servicosConta: () => of([{ id: 'c1', nome: 'Buffet' }]),
            modelo: () => of(MODELO),
            atualizarModelo: (_id: string, pedido: Pedido) => {
              pedidos.push(pedido);
              return resposta();
            },
          },
        },
        {
          provide: MatDialog,
          useValue: { open: () => { confirmacoes++; return { afterClosed: () => of(false) }; } },
        },
        {
          provide: ToastService,
          useValue: { erro: () => undefined, sucesso: () => undefined, desfazer: (_texto: string, acao: () => void) => { desfazer = acao; } },
        },
      ],
    });
    const fixture = TestBed.createComponent(ModeloEventoEditorPage);
    fixture.detectChanges();
    (fixture.componentInstance as unknown as { alternarTodos(): void }).alternarTodos();
    fixture.detectChanges();
    return fixture;
  }

  function excluirPrimeiraTarefa(fixture: ComponentFixture<ModeloEventoEditorPage>): void {
    (fixture.nativeElement.querySelector('button[aria-label="Excluir tarefa"]') as HTMLButtonElement).click();
    fixture.detectChanges();
  }

  function texto(fixture: ComponentFixture<ModeloEventoEditorPage>): string {
    return (fixture.nativeElement as HTMLElement).textContent ?? '';
  }

  afterEach(() => TestBed.resetTestingModule());

  it('não tem botão Salvar e mostra que as alterações estão salvas', () => {
    const fixture = montar();
    const botoes = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('button')).map((botao) => botao.textContent?.trim());
    expect(botoes).not.toContain('Salvar');
    expect(texto(fixture)).toContain('Alterações salvas');
    expect(pedidos.length).toBe(0);
  });

  it('excluir uma tarefa grava o modelo na hora, mantendo a etapa e a tarefa dela', () => {
    const fixture = montar();
    excluirPrimeiraTarefa(fixture);

    expect(pedidos.length).toBe(1);
    expect(pedidos[0].tarefas.map((tarefa) => tarefa.titulo)).toEqual(['Conferir lista']);
    expect(pedidos[0].etapas).toEqual([{ chave: 'e1', nome: 'Reta final' }]);
    expect(pedidos[0].tarefas[0].etapaChave).toBe('e1');
    expect(texto(fixture)).toContain('Alterações salvas');
    expect(fixture.componentInstance.podeSair()).toBe(true);
  });

  it('desfazer a exclusão devolve a tarefa e grava de novo', () => {
    const fixture = montar();
    excluirPrimeiraTarefa(fixture);
    desfazer?.();
    fixture.detectChanges();

    expect(pedidos.length).toBe(2);
    expect(pedidos[1].tarefas.map((tarefa) => tarefa.titulo).sort()).toEqual(['Conferir lista', 'Contratar buffet']);
  });

  it('o que muda durante um envio vai na gravação seguinte', () => {
    const fixture = montar();
    const envio = new Subject<unknown>();
    resposta = () => envio;
    excluirPrimeiraTarefa(fixture);
    expect(texto(fixture)).toContain('Salvando');
    resposta = () => of(MODELO);
    excluirPrimeiraTarefa(fixture);
    expect(pedidos.length).toBe(1);

    envio.next(MODELO);
    envio.complete();
    fixture.detectChanges();

    expect(pedidos.length).toBe(2);
    expect(pedidos[1].tarefas).toEqual([]);
    expect(texto(fixture)).toContain('Alterações salvas');
  });

  it('se a gravação falha, avisa, oferece tentar de novo e pergunta antes de sair', async () => {
    const fixture = montar();
    resposta = () => throwError(() => new Error('rede'));
    excluirPrimeiraTarefa(fixture);

    expect(texto(fixture)).toContain('Não foi possível salvar');
    expect(texto(fixture)).toContain('Tentar de novo');
    const saida = fixture.componentInstance.podeSair();
    expect(isObservable(saida)).toBe(true);
    expect(await firstValueFrom(saida as Observable<boolean>)).toBe(false);
    expect(confirmacoes).toBe(1);
  });

  it('sem nome não grava e avisa', () => {
    const fixture = montar();
    const nome = fixture.nativeElement.querySelector('input[aria-label="Nome"]') as HTMLInputElement;
    nome.value = '';
    nome.dispatchEvent(new Event('input'));
    excluirPrimeiraTarefa(fixture);

    expect(pedidos.length).toBe(0);
    expect(texto(fixture)).toContain('Informe o nome do modelo para salvar');
  });
});
