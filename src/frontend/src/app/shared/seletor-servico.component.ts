import { Component, computed, effect, forwardRef, inject, input, OnInit, output, signal, untracked } from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';
import { MatAutocompleteModule } from '@angular/material/autocomplete';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from './icones';
import { MatInputModule } from '@angular/material/input';
import { MatTooltipModule } from '@angular/material/tooltip';
import { NegocioClient, ServicoConta } from '../core/negocio.client';
import { NOVO_SERVICO, incluirServico, servicoCombina } from '../pages/fornecedores/busca-servico';
import { NovoServicoDialog } from '../pages/fornecedores/novo-servico.dialog';
import { DIALOG_PEQUENO } from './dialog';
import { EtapaNomeDados, EtapaNomeDialog } from '../pages/tarefas/etapa-nome.dialog';
import { etapaDoValor, normalizarTexto, valorDaEtapa } from '../pages/tarefas/grupo-tarefa';

const SEM_SERVICO = '__sem-servico__';
const NOVA_ETAPA = '__nova-etapa__';

/**
 * Seletor de serviço do cadastro da conta (SPEC-012 v3 §8.4): lista com busca e "+ Adicionar serviço", como na tela
 * de fornecedor (SPEC-018, card #27). O valor é o id do serviço do cadastro ('' = sem serviço). Os serviços de
 * `destaque` (os que já estão no modelo ou no evento) aparecem primeiro. Com `etapas` (SPEC-083), lista também as
 * etapas do modelo ou do evento; o valor de uma etapa é `valorDaEtapa(id)`. Com `permiteEtapa`, oferece também
 * "+ Adicionar etapa": pede o nome e avisa por `etapaPedida`; quem usa cria a etapa e a põe no valor.
 */
@Component({
  selector: 'app-seletor-servico',
  imports: [MatAutocompleteModule, MatButtonModule, MatFormFieldModule, MatIconModule, MatInputModule, MatTooltipModule],
  providers: [{ provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => SeletorServicoComponent), multi: true }],
  template: `
    <mat-form-field appearance="outline" class="w-full" [subscriptSizing]="compacto() ? 'dynamic' : 'fixed'">
      <mat-icon matIconPrefix>search</mat-icon>
      <input
        #busca
        matInput
        [attr.aria-label]="rotulo()"
        [placeholder]="valor() ? '' : 'Sem serviço'"
        [value]="texto()"
        [disabled]="desligado()"
        (input)="termo.set($any($event.target).value); texto.set($any($event.target).value)"
        (focus)="focado = true; termo.set('')"
        (blur)="aoSair()"
        [matAutocomplete]="lista"
      />
      @if (valor() && !desligado()) {
        <button matIconSuffix mat-icon-button type="button" aria-label="Remover serviço" matTooltip="Remover serviço" (click)="escolher(semServico)"><mat-icon>close</mat-icon></button>
      }
      <mat-autocomplete #lista="matAutocomplete" class="painel-com-criar" [displayWith]="exibir" (optionSelected)="escolher($event.option.value); busca.blur()">
        <mat-option class="opcao-criar" [value]="novoServico"><mat-icon>add</mat-icon> Adicionar serviço</mat-option>
        @if (permiteEtapa()) {
          <mat-option class="opcao-criar-etapa" [value]="novaEtapa"><mat-icon>flag</mat-icon> Adicionar etapa</mat-option>
        }
        <mat-option [value]="semServico"><em>Sem serviço</em></mat-option>
        @for (grupo of grupos(); track grupo.rotulo) {
          @if (grupo.servicos.length > 0) {
            <mat-optgroup [label]="grupo.rotulo">
              @for (servico of grupo.servicos; track servico.id) {
                <mat-option [value]="servico.id">{{ servico.nome }}</mat-option>
              }
            </mat-optgroup>
          }
          @if ($first && etapasVisiveis().length > 0) {
            <mat-optgroup label="Etapas">
              @for (etapa of etapasVisiveis(); track etapa.id) {
                <mat-option [value]="valorEtapa(etapa.id)">{{ etapa.nome }}</mat-option>
              }
            </mat-optgroup>
          }
        }
        @if (vazio()) {
          <mat-option disabled>Nenhum serviço encontrado</mat-option>
        }
      </mat-autocomplete>
    </mat-form-field>
  `,
})
export class SeletorServicoComponent implements ControlValueAccessor, OnInit {
  private readonly negocio = inject(NegocioClient);
  private readonly dialog = inject(MatDialog);

  /** Ids do cadastro que já estão no modelo ou no evento: aparecem primeiro. */
  readonly destaque = input<string[]>([]);
  readonly rotuloDestaque = input('Já incluídos');
  readonly rotulo = input('Serviço');
  /** Sem a reserva de espaço da mensagem embaixo (para linhas de grade). */
  readonly compacto = input(false);
  /** Catálogo já carregado por quem usa (evita uma chamada por linha da grade). Sem ele, o seletor carrega. */
  readonly catalogo = input<ServicoConta[] | null>(null);
  /** Etapas do modelo ou do evento (SPEC-083), listadas junto com os serviços. */
  readonly etapas = input<{ id: string; nome: string }[]>([]);
  /** Mostra "+ Adicionar etapa" na lista (formulário da tarefa, SPEC-083). */
  readonly permiteEtapa = input(false);
  /** Nome da etapa pedida pelo "+ Adicionar etapa": quem usa o seletor cria a etapa e a escolhe. */
  readonly etapaPedida = output<string>();
  /** Avisa quando um serviço novo foi cadastrado pelo "+ Adicionar serviço". */
  readonly criado = output<ServicoConta>();

  protected readonly novoServico = NOVO_SERVICO;
  protected readonly semServico = SEM_SERVICO;
  protected readonly novaEtapa = NOVA_ETAPA;
  private readonly carregados = signal<ServicoConta[]>([]);
  private readonly extras = signal<ServicoConta[]>([]);
  protected readonly valor = signal('');
  protected readonly termo = signal('');
  protected readonly texto = signal('');
  protected readonly desligado = signal(false);

  private readonly todos = computed(() => {
    let lista = this.catalogo() ?? this.carregados();
    for (const extra of this.extras()) lista = incluirServico(lista, extra);
    return lista;
  });

  protected readonly grupos = computed(() => {
    const destaque = new Set(this.destaque());
    const termo = this.termo();
    const visiveis = this.todos().filter((servico) => servicoCombina(servico, termo));
    return [
      { rotulo: this.rotuloDestaque(), servicos: visiveis.filter((servico) => destaque.has(servico.id)) },
      { rotulo: 'Cadastro de serviços', servicos: visiveis.filter((servico) => !destaque.has(servico.id)) },
    ];
  });

  protected readonly etapasVisiveis = computed(() => {
    const termo = normalizarTexto(this.termo());
    return this.etapas().filter((etapa) => !termo || normalizarTexto(etapa.nome).includes(termo));
  });

  protected readonly valorEtapa = valorDaEtapa;

  /**
   * Texto que a lista escreve no campo ao escolher uma opção. Sem isto ela escreve o valor da opção (o id), e
   * reescolher o serviço que já estava no campo deixava o id à mostra, porque o nome não mudava.
   */
  protected readonly exibir = (valor: string | null): string =>
    this.nomeDe(valor === NOVO_SERVICO || valor === NOVA_ETAPA ? this.valor() : valor ?? '');

  protected readonly vazio = computed(() => this.grupos().every((grupo) => grupo.servicos.length === 0) && this.etapasVisiveis().length === 0);

  protected focado = false;

  constructor() {
    // Cadastro que chega depois do valor: o nome aparece assim que a lista existir (sem atrapalhar quem está digitando).
    effect(() => {
      this.todos();
      this.etapas();
      untracked(() => {
        // Com o foco no campo mas sem nada digitado (voltando de um modal), o nome também é atualizado.
        if (!this.focado || !this.termo()) this.texto.set(this.nomeDe(this.valor()));
      });
    });
  }

  private aoMudar: (valor: string) => void = () => undefined;
  private aoTocar: () => void = () => undefined;

  ngOnInit(): void {
    if (this.catalogo() === null) {
      this.negocio.servicosConta().subscribe({
        next: (lista) => {
          this.carregados.set(lista);
          this.texto.set(this.nomeDe(this.valor()));
        },
        error: () => this.carregados.set([]),
      });
    }
  }

  writeValue(valor: string | null): void {
    this.valor.set(valor ?? '');
    this.texto.set(this.nomeDe(valor ?? ''));
  }

  registerOnChange(fn: (valor: string) => void): void {
    this.aoMudar = fn;
  }

  registerOnTouched(fn: () => void): void {
    this.aoTocar = fn;
  }

  setDisabledState(desligado: boolean): void {
    this.desligado.set(desligado);
  }

  /** Nome do serviço do cadastro pelo id (para quem usa o seletor mostrar o nome). */
  nomeDe(id: string): string {
    const etapa = etapaDoValor(id);
    if (etapa) return this.etapas().find((item) => item.id === etapa)?.nome ?? '';
    return this.todos().find((servico) => servico.id === id)?.nome ?? '';
  }

  protected escolher(valor: string): void {
    if (valor === NOVO_SERVICO) {
      this.dialog.open(NovoServicoDialog, { ...DIALOG_PEQUENO, data: { nome: this.termo() } }).afterClosed().subscribe((criados?: ServicoConta[]) => {
        const primeiro = criados?.[0];
        for (const servico of criados ?? []) {
          this.extras.update((lista) => incluirServico(lista, servico));
          this.criado.emit(servico);
        }
        if (primeiro) this.definir(primeiro.id);
        else this.texto.set(this.nomeDe(this.valor()));
      });
      return;
    }
    if (valor === NOVA_ETAPA) {
      const dados: EtapaNomeDados = { sugestao: this.termo(), existentes: this.etapas().map((etapa) => etapa.nome) };
      this.termo.set('');
      this.dialog.open(EtapaNomeDialog, { ...DIALOG_PEQUENO, data: dados }).afterClosed().subscribe((nome?: string) => {
        if (nome) this.etapaPedida.emit(nome);
        else this.texto.set(this.nomeDe(this.valor()));
      });
      return;
    }
    this.definir(valor === SEM_SERVICO ? '' : valor);
  }

  protected aoSair(): void {
    this.focado = false;
    this.aoTocar();
    // Texto digitado sem escolher uma opção volta para o serviço escolhido.
    setTimeout(() => this.texto.set(this.nomeDe(this.valor())), 150);
  }

  private definir(id: string): void {
    this.valor.set(id);
    this.texto.set(this.nomeDe(id));
    this.termo.set('');
    this.aoMudar(id);
  }
}
