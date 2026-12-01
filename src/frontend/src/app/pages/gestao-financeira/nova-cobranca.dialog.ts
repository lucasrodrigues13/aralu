import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { AbstractControl, FormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { MatAutocompleteModule } from '@angular/material/autocomplete';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatTooltipModule } from '@angular/material/tooltip';
import { startWith } from 'rxjs';
import { AuthService } from '../../core/auth.service';
import { mensagemDeErro } from '../../core/mensagem-erro';
import { Cliente, ContratoFunil, EventoResumo, NegocioClient, TIPOS } from '../../core/negocio.client';
import { ToastService } from '../../core/toast.service';
import { CampoDataComponent } from '../../shared/campo-data';
import { CampoDinheiroComponent } from '../../shared/campo-dinheiro';
import { deDataParaIso, deIsoParaData, formatarDataBr } from '../../shared/data';
import { FecharModal } from '../../shared/fechar-modal';
import { GdDataPipe } from '../../shared/gd-data.pipe';
import { GdDinheiroPipe } from '../../shared/gd-dinheiro.pipe';
import { MascaraDirective } from '../../shared/mascara.directive';
import { soDigitos } from '../../shared/mascaras';
import { calcularParcelas, parcelasDepoisDoEvento } from '../../shared/parcelas-assessoria';
import { filtrarPorNome, FormularioCobranca, montarPedidoCobranca, NOVO_CLIENTE, sugerirPrimeiraParcela } from './nova-cobranca';

export interface NovaCobrancaDados {
  /** Cobranças já carregadas na lista: servem ao aviso de cobrança em dobro. */
  contratos: ContratoFunil[];
  /** Evento já escolhido (vem de `?nova=1&evento=<id>`, da aba Financeiro do evento). */
  eventoId?: string | null;
}

function hojeLocal(): string {
  return deDataParaIso(new Date()) ?? '';
}

/**
 * Nova cobrança (SPEC-071): lança o que o cliente paga à assessoria, com as parcelas, sem passar pelo funil.
 * É só registro: nada é enviado ao cliente e nada vai ao Asaas. O servidor recalcula as parcelas e é quem vale.
 * Nome, WhatsApp e valor ficam só no corpo do envio: não vão para URL, log nem console.
 */
@Component({
  selector: 'app-nova-cobranca-dialog',
  imports: [
    FecharModal, ReactiveFormsModule, MatDialogModule, MatButtonModule, MatCardModule, MatCheckboxModule, MatFormFieldModule, MatIconModule,
    MatInputModule, MatSelectModule, MatAutocompleteModule, MatTooltipModule, CampoDataComponent, CampoDinheiroComponent, MascaraDirective, GdDataPipe, GdDinheiroPipe,
  ],
  template: `
    <h2 mat-dialog-title>Nova cobrança <app-fechar-modal /></h2>
    <p class="text-muted text-sm px-6 -mt-2 mb-4">Lance o que o cliente paga à assessoria e as parcelas. Nada é enviado ao cliente.</p>
    <mat-dialog-content>
      <form id="nova-cobranca" class="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-4" [formGroup]="form" (ngSubmit)="salvar()">
        @if (podeEventos) {
          <div class="campo sm:col-span-2">
            <mat-label class="font-semibold mb-2 block">Evento (opcional)</mat-label>
            <mat-form-field appearance="outline" class="w-full">
              <mat-icon matIconPrefix>search</mat-icon>
              <input [attr.aria-label]="'Evento (opcional)'" matInput formControlName="evento" [matAutocomplete]="listaEventos" placeholder="Busque pelo nome ou deixe em branco" />
              @if (eventoEscolhido()) {
                <button matIconSuffix mat-icon-button type="button" aria-label="Remover evento" matTooltip="Remover evento" (click)="limparEvento()"><mat-icon>close</mat-icon></button>
              }
              <mat-autocomplete #listaEventos="matAutocomplete" [displayWith]="nomeDoEvento" (optionSelected)="aoEscolherEvento($event.option.value)">
                @if (eventosEstado() === 'carregando') {
                  <mat-option disabled>Carregando…</mat-option>
                } @else if (eventosEstado() === 'erro') {
                  <mat-option disabled>Não foi possível carregar. Feche e abra de novo.</mat-option>
                } @else {
                  @for (evento of eventosFiltrados(); track evento.id) {
                    <mat-option [value]="evento">{{ evento.nome }} <span class="block text-xs text-muted">{{ dataDoEvento(evento) }} · {{ rotuloTipo(evento.tipo) }}</span></mat-option>
                  } @empty {
                    <mat-option disabled>Nenhum evento encontrado</mat-option>
                  }
                }
              </mat-autocomplete>
            </mat-form-field>
          </div>
        }

        @if (podeClientes && !cadastrandoCliente()) {
          <div class="campo sm:col-span-2">
            <mat-label class="font-semibold mb-2 block">Cliente</mat-label>
            <mat-form-field appearance="outline" class="w-full">
              <input [attr.aria-label]="'Cliente'" matInput formControlName="cliente" [matAutocomplete]="listaClientes" placeholder="Busque pelo nome ou crie um novo" />
              <mat-autocomplete #listaClientes="matAutocomplete" class="painel-com-criar" [displayWith]="nomeDoCliente" (optionSelected)="aoEscolherCliente($event.option.value)">
                <mat-option class="opcao-criar" [value]="novoCliente"><mat-icon>person_add</mat-icon> Criar novo cliente{{ buscaCliente() ? ': ' + buscaCliente() : '' }}</mat-option>
                @if (clientesEstado() === 'carregando') {
                  <mat-option disabled>Carregando…</mat-option>
                } @else if (clientesEstado() === 'erro') {
                  <mat-option disabled>Não foi possível carregar. Feche e abra de novo.</mat-option>
                } @else {
                  @for (cliente of clientesFiltrados(); track cliente.id) {
                    <mat-option [value]="cliente">{{ cliente.nome }} <span class="block text-xs text-muted">· {{ cliente.celular }}</span></mat-option>
                  }
                }
              </mat-autocomplete>
              @if (clienteEscolhido(); as cliente) {
                <mat-hint>Vinculado: {{ cliente.nome }}@if (clientesDoEvento() > 1) {. O evento tem {{ clientesDoEvento() }} clientes; troque se for outro.}</mat-hint>
              }
              @if (form.controls.cliente.invalid && (form.controls.cliente.touched || tentou())) { <mat-error>Escolha um cliente ou crie um novo.</mat-error> }
            </mat-form-field>
          </div>
        }
        @if (cadastrandoCliente()) {
          @if (!podeClientes) {
            <p class="text-sm text-muted sm:col-span-2 m-0">Cadastre o cliente com nome e WhatsApp.</p>
          } @else {
            <p class="text-sm text-muted sm:col-span-2 m-0">
              Cliente novo.
              <button type="button" class="text-primary font-semibold bg-transparent border-0 p-0 cursor-pointer" (click)="voltarParaLista()">Escolher um cliente da lista</button>
            </p>
          }
          <div class="campo">
            <mat-label class="font-semibold mb-2 block">Nome do cliente</mat-label>
            <mat-form-field appearance="outline" class="w-full">
              <input [attr.aria-label]="'Nome do cliente'" matInput formControlName="clienteNome" maxlength="150" autocomplete="off" />
              @if (form.controls.clienteNome.invalid && (form.controls.clienteNome.touched || tentou())) { <mat-error>Informe o nome do cliente.</mat-error> }
            </mat-form-field>
          </div>
          <div class="campo">
            <mat-label class="font-semibold mb-2 block">WhatsApp</mat-label>
            <mat-form-field appearance="outline" class="w-full">
              <input [attr.aria-label]="'WhatsApp'" matInput formControlName="clienteWhatsApp" gdMascara="celular" inputmode="tel" placeholder="(00) 00000-0000" autocomplete="off" />
              @if (form.controls.clienteWhatsApp.invalid && (form.controls.clienteWhatsApp.touched || tentou())) { <mat-error>Informe o WhatsApp com DDD.</mat-error> }
            </mat-form-field>
          </div>
        }

        @if (contratoDoEvento(); as existente) {
          <div class="sm:col-span-2 flex items-center gap-3 rounded p-4 bg-light-warning text-warning" role="status">
            <mat-icon>info</mat-icon>
            <span>Este evento já tem uma cobrança de {{ existente.valorTotal | gdDinheiro }}. Confira antes de lançar outra.</span>
          </div>
        }

        <div class="sm:col-span-2">
          <app-campo-dinheiro rotulo="Valor total" formControlName="valor" />
          @if (form.controls.valor.invalid && (form.controls.valor.touched || tentou())) { <p class="text-error text-xs m-0 mt-1">Informe o valor total.</p> }
        </div>

        <div class="campo">
          <mat-label class="font-semibold mb-2 block">Número de parcelas</mat-label>
          <mat-form-field appearance="outline" class="w-full">
            <input [attr.aria-label]="'Número de parcelas'" matInput type="number" min="1" max="120" formControlName="quantidade" />
            <mat-hint>1 = à vista</mat-hint>
            @if (form.controls.quantidade.invalid) { <mat-error>De 1 a 120.</mat-error> }
          </mat-form-field>
        </div>
        <div>
          <app-campo-data rotulo="Vencimento da 1ª parcela" ariaLabel="Vencimento da 1ª parcela" formControlName="primeira" />
          @if (sugestaoAtiva()) { <p class="text-xs text-muted m-0 mt-1">10 dias antes do evento. Pode mudar.</p> }
          @if (form.controls.primeira.invalid && (form.controls.primeira.touched || tentou())) { <p class="text-error text-xs m-0 mt-1">Informe o vencimento da 1ª parcela.</p> }
        </div>

        <mat-checkbox class="sm:col-span-2" formControlName="comEntrada">Tem entrada</mat-checkbox>
        @if (form.controls.comEntrada.value) {
          <div class="campo">
            <mat-label class="font-semibold mb-2 block">Entrada em</mat-label>
            <mat-form-field appearance="outline" class="w-full">
              <mat-select [attr.aria-label]="'Entrada em'" formControlName="baseEntrada">
                <mat-option value="Valor">Valor (R$)</mat-option>
                <mat-option value="Porcentagem">Porcentagem (%)</mat-option>
              </mat-select>
            </mat-form-field>
          </div>
          @if (form.controls.baseEntrada.value === 'Porcentagem') {
            <div class="campo">
              <mat-label class="font-semibold mb-2 block">Entrada (%)</mat-label>
              <mat-form-field appearance="outline" class="w-full">
                <input [attr.aria-label]="'Entrada (%)'" matInput type="number" min="1" max="99" formControlName="valorEntrada" />
                <span matTextSuffix>%</span>
              </mat-form-field>
            </div>
          } @else {
            <app-campo-dinheiro rotulo="Valor da entrada" formControlName="valorEntrada" />
          }
          <app-campo-data rotulo="Data da entrada" ariaLabel="Data da entrada" formControlName="dataEntrada" />
          @if (erroEntrada()) { <p class="text-error text-xs sm:col-span-2 m-0">{{ erroEntrada() }}</p> }
        }

        <mat-card class="sm:col-span-2 border! border-border! shadow-none! mb-0!">
          <div class="p-4 font-semibold">Parcelas</div>
          <mat-card-content>
            @if (parcelas(); as lista) {
              <table class="tabela">
                <thead><tr><th scope="col">Parcela</th><th scope="col">Vencimento</th><th scope="col" class="text-end!">Valor</th></tr></thead>
                <tbody>
                  @for (parcela of lista; track parcela.numero) {
                    <tr>
                      <td>{{ parcela.entrada ? 'Entrada' : 'Parcela ' + parcela.numero }}</td>
                      <td class="whitespace-nowrap">{{ parcela.vencimento | gdData }}</td>
                      <td class="text-end! valor">{{ parcela.valor | gdDinheiro }}</td>
                    </tr>
                  }
                  <tr class="font-semibold">
                    <td colspan="2">Total</td>
                    <td class="text-end! valor">{{ totalDaPrevia() | gdDinheiro }}</td>
                  </tr>
                </tbody>
              </table>
              @if (depoisDoEvento() > 0) {
                <p class="text-xs text-muted mt-2 mb-0">{{ depoisDoEvento() }} {{ depoisDoEvento() === 1 ? 'parcela vence' : 'parcelas vencem' }} depois do evento.</p>
              }
            } @else {
              <p class="text-sm text-muted m-0">Preencha o valor total e o vencimento da 1ª parcela para ver as parcelas.</p>
            }
          </mat-card-content>
        </mat-card>

        @if (erroServidor()) {
          <p class="sm:col-span-2 flex items-center gap-2 text-error text-sm m-0" role="alert">
            <mat-icon>error</mat-icon> {{ erroServidor() }}
          </p>
        }
      </form>
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button mat-stroked-button type="button" (click)="ref.close()">Cancelar</button>
      <button mat-flat-button type="submit" form="nova-cobranca" [disabled]="salvando()">Lançar cobrança</button>
    </mat-dialog-actions>
  `,
  styles: `
    .valor { font-weight: 600; white-space: nowrap; }
    :host ::ng-deep .opcao-criar { color: var(--mat-sys-primary); font-weight: 600; }
  `,
})
export class NovaCobrancaDialog implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly negocio = inject(NegocioClient);
  private readonly toast = inject(ToastService);
  private readonly auth = inject(AuthService);
  protected readonly dados = inject<NovaCobrancaDados>(MAT_DIALOG_DATA);
  protected readonly ref = inject(MatDialogRef<NovaCobrancaDialog, boolean>);

  /** Sem acesso a Eventos ou a Clientes, o seletor some e a assistente lança só com cliente novo (SPEC-071 §4). */
  protected readonly podeEventos = this.auth.pode('Eventos');
  protected readonly podeClientes = this.auth.pode('Clientes');
  protected readonly novoCliente = NOVO_CLIENTE;

  protected readonly eventos = signal<EventoResumo[]>([]);
  protected readonly eventosEstado = signal<'carregando' | 'pronto' | 'erro'>('carregando');
  protected readonly clientes = signal<Cliente[]>([]);
  protected readonly clientesEstado = signal<'carregando' | 'pronto' | 'erro'>('carregando');
  protected readonly cadastrandoCliente = signal(!this.auth.pode('Clientes'));
  protected readonly eventoEscolhido = signal<EventoResumo | null>(null);
  protected readonly clienteEscolhido = signal<Cliente | null>(null);
  protected readonly clientesDoEvento = signal(0);
  protected readonly buscaEvento = signal('');
  protected readonly buscaCliente = signal('');
  protected readonly sugestaoAtiva = signal(false);
  protected readonly tentou = signal(false);
  protected readonly salvando = signal(false);
  protected readonly erroServidor = signal('');

  protected readonly form = this.fb.group({
    evento: this.fb.nonNullable.control<EventoResumo | string>(''),
    cliente: this.fb.nonNullable.control<Cliente | string>('', (controle) => this.validarCliente(controle)),
    clienteNome: this.fb.nonNullable.control('', Validators.pattern(/\S/)),
    clienteWhatsApp: this.fb.nonNullable.control('', (controle) => (soDigitos(controle.value).length >= 10 ? null : { whatsapp: true })),
    valor: this.fb.control<number | null>(null, [Validators.required, Validators.min(0.01)]),
    quantidade: this.fb.control<number | null>(1, [Validators.required, Validators.min(1), Validators.max(120)]),
    primeira: this.fb.control<Date | null>(null, Validators.required),
    comEntrada: this.fb.nonNullable.control(false),
    baseEntrada: this.fb.nonNullable.control<'Valor' | 'Porcentagem'>('Valor'),
    valorEntrada: this.fb.control<number | null>(null),
    dataEntrada: this.fb.control<Date | null>(deIsoParaData(hojeLocal())),
  });

  private readonly valores = toSignal(this.form.valueChanges.pipe(startWith(null)), { initialValue: null });

  protected readonly eventosFiltrados = computed(() => filtrarPorNome(this.eventos(), this.buscaEvento()));
  protected readonly clientesFiltrados = computed(() => filtrarPorNome(this.clientes(), this.buscaCliente()));

  protected readonly contratoDoEvento = computed(() => {
    const evento = this.eventoEscolhido();
    return evento ? this.dados.contratos.find((item) => item.eventoId === evento.id && item.situacao !== 'Cancelado') ?? null : null;
  });

  /** Parcelas que o servidor vai gerar (mesma regra); `null` enquanto o pedido não fecha. */
  protected readonly parcelas = computed(() => {
    this.valores();
    const v = this.form.getRawValue();
    return calcularParcelas(v.valor, {
      quantidade: v.quantidade ?? 0,
      primeiraParcela: deDataParaIso(v.primeira) ?? '',
      comEntrada: v.comEntrada,
      baseEntrada: v.baseEntrada,
      valorEntrada: v.valorEntrada,
      dataEntrada: deDataParaIso(v.dataEntrada),
    });
  });
  protected readonly totalDaPrevia = computed(() => (this.parcelas() ?? []).reduce((soma, parcela) => soma + Math.round(parcela.valor * 100), 0) / 100);
  protected readonly depoisDoEvento = computed(() => parcelasDepoisDoEvento(this.parcelas() ?? [], this.eventoEscolhido()?.data ?? null));

  protected readonly erroEntrada = computed(() => {
    this.valores();
    const v = this.form.getRawValue();
    if (!v.comEntrada) return '';
    if (!v.valorEntrada || v.valorEntrada <= 0) return 'Informe o valor da entrada.';
    if (!v.dataEntrada) return 'Informe a data da entrada.';
    const restoValido = !!v.valor && v.valor > 0 && !!v.primeira && !!v.quantidade && v.quantidade >= 1 && v.quantidade <= 120;
    return restoValido && this.parcelas() === null ? 'A entrada precisa ser menor que o valor total.' : '';
  });

  protected readonly nomeDoEvento = (evento: EventoResumo | string | null): string => (typeof evento === 'string' ? evento : evento?.nome ?? '');
  protected readonly nomeDoCliente = (cliente: Cliente | string | null): string => (typeof cliente === 'string' ? '' : cliente?.nome ?? '');

  ngOnInit(): void {
    this.atualizarCamposDeCliente();
    this.form.controls.evento.valueChanges.subscribe((valor) => {
      if (typeof valor === 'string') {
        this.buscaEvento.set(valor);
        if (this.eventoEscolhido()) this.eventoEscolhido.set(null);
      }
    });
    this.form.controls.cliente.valueChanges.subscribe((valor) => {
      if (valor !== NOVO_CLIENTE && typeof valor === 'string') {
        this.buscaCliente.set(valor);
        if (this.clienteEscolhido()) this.clienteEscolhido.set(null);
      }
    });
    this.form.controls.primeira.valueChanges.subscribe(() => {
      // Quando a pessoa mexe na data, a sugestão deixa de valer e a dica some.
      if (this.form.controls.primeira.dirty) this.sugestaoAtiva.set(false);
    });

    if (this.podeEventos) {
      this.negocio.eventos({ situacao: 'EmAndamento' }).subscribe({
        next: (lista) => {
          this.eventos.set(lista);
          this.eventosEstado.set('pronto');
          const inicial = this.dados.eventoId ? lista.find((evento) => evento.id === this.dados.eventoId) : null;
          if (inicial) {
            this.form.controls.evento.setValue(inicial);
            this.aoEscolherEvento(inicial);
          }
        },
        error: () => this.eventosEstado.set('erro'),
      });
    }
    if (this.podeClientes) {
      this.negocio.clientes().subscribe({
        next: (lista) => {
          this.clientes.set(lista);
          this.clientesEstado.set('pronto');
        },
        error: () => this.clientesEstado.set('erro'),
      });
    }
  }

  /** Rótulo do tipo, como na lista de eventos ("15 anos", não "QuinzeAnos"). */
  protected rotuloTipo(tipo: string): string {
    return TIPOS.find((item) => item.valor === tipo)?.rotulo ?? tipo;
  }

  protected dataDoEvento(evento: EventoResumo): string {
    return evento.data ? formatarDataBr(evento.data) : 'Sem data';
  }

  protected aoEscolherEvento(evento: EventoResumo): void {
    this.eventoEscolhido.set(evento);
    this.erroServidor.set('');
    // A 1ª parcela já vem 10 dias antes do evento, só se ainda estiver vazia (SPEC-071 D3).
    const primeira = this.form.controls.primeira;
    if (!primeira.value) {
      const sugerida = sugerirPrimeiraParcela(evento.data, hojeLocal());
      if (sugerida) {
        primeira.setValue(deIsoParaData(sugerida));
        this.sugestaoAtiva.set(true);
      }
    }
    // O evento preenche o cliente com o primeiro dele, se o campo ainda estiver vazio.
    this.negocio.clientesDoEvento(evento.id).subscribe({
      next: (lista) => {
        this.clientesDoEvento.set(lista.length);
        const primeiro = lista[0];
        const vazio = !this.clienteEscolhido() && !this.cadastrandoCliente();
        if (primeiro && vazio && this.podeClientes) {
          this.form.controls.cliente.setValue(primeiro);
          this.clienteEscolhido.set(primeiro);
        }
      },
      error: () => this.clientesDoEvento.set(0),
    });
  }

  protected limparEvento(): void {
    this.form.controls.evento.setValue('');
    this.eventoEscolhido.set(null);
    this.clientesDoEvento.set(0);
  }

  protected aoEscolherCliente(valor: Cliente | string): void {
    if (valor === NOVO_CLIENTE) {
      this.form.patchValue({ clienteNome: this.buscaCliente(), cliente: '' }, { emitEvent: false });
      this.cadastrandoCliente.set(true);
      this.clienteEscolhido.set(null);
      this.atualizarCamposDeCliente();
      return;
    }
    if (typeof valor !== 'string') this.clienteEscolhido.set(valor);
  }

  protected voltarParaLista(): void {
    this.cadastrandoCliente.set(false);
    this.atualizarCamposDeCliente();
  }

  protected salvar(): void {
    this.tentou.set(true);
    this.erroServidor.set('');
    this.form.markAllAsTouched();
    if (this.form.invalid || this.erroEntrada()) return;

    const v = this.form.getRawValue();
    const cliente = typeof v.cliente === 'string' ? null : v.cliente;
    const evento = typeof v.evento === 'string' ? null : v.evento;
    const formulario: FormularioCobranca = {
      clienteId: cliente?.id ?? null,
      clienteNome: v.clienteNome,
      clienteWhatsApp: v.clienteWhatsApp,
      eventoId: evento?.id ?? null,
      valorTotal: v.valor,
      quantidade: v.quantidade,
      primeira: v.primeira,
      comEntrada: v.comEntrada,
      baseEntrada: v.baseEntrada,
      valorEntrada: v.valorEntrada,
      dataEntrada: v.dataEntrada,
    };
    this.salvando.set(true);
    this.negocio.lancarCobranca(montarPedidoCobranca(formulario, this.cadastrandoCliente())).subscribe({
      next: () => {
        this.toast.sucesso('Cobrança lançada. As parcelas já estão na lista.');
        this.ref.close(true);
      },
      error: (erro: unknown) => {
        // O diálogo fica aberto com o que foi digitado e mostra a mensagem do servidor.
        this.erroServidor.set(mensagemDeErro(erro));
        this.salvando.set(false);
      },
    });
  }

  /** Cliente da conta ou cliente novo: só os campos do modo ativo valem na validação. */
  private atualizarCamposDeCliente(): void {
    const { cliente, clienteNome, clienteWhatsApp } = this.form.controls;
    if (this.cadastrandoCliente()) {
      cliente.disable({ emitEvent: false });
      clienteNome.enable({ emitEvent: false });
      clienteWhatsApp.enable({ emitEvent: false });
      clienteNome.addValidators(Validators.required);
    } else {
      cliente.enable({ emitEvent: false });
      clienteNome.disable({ emitEvent: false });
      clienteWhatsApp.disable({ emitEvent: false });
    }
    clienteNome.updateValueAndValidity({ emitEvent: false });
    cliente.updateValueAndValidity({ emitEvent: false });
  }

  private validarCliente(controle: AbstractControl): ValidationErrors | null {
    const valor = controle.value as Cliente | string;
    return typeof valor === 'object' && valor?.id ? null : { required: true };
  }
}
