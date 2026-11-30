import { Component, computed, ElementRef, inject, OnInit, signal, viewChild } from '@angular/core';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatTabsModule } from '@angular/material/tabs';
import { MatDialog, MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { mensagemDeErro } from '../../core/mensagem-erro';
import { AssistentesClient, Assistente } from '../../core/assistentes.client';
import { AuthService } from '../../core/auth.service';
import { MudancaEvento, NegocioClient, PreviaAvisoMudanca, TIPO_OUTRO_MAXIMO } from '../../core/negocio.client';
import { ToastService } from '../../core/toast.service';
import { CampoDataComponent } from '../../shared/campo-data';
import { camposDoTipo } from '../../shared/campos-por-tipo';
import { CampoDinheiroComponent } from '../../shared/campo-dinheiro';
import { CampoHoraComponent } from '../../shared/campo-hora';
import { deDataParaIso, deIsoParaData } from '../../shared/data';
import { DIALOG, DIALOG_PEQUENO } from '../../shared/dialog';
import { grupoLocal, localPedido, LocalCamposComponent } from '../../shared/local-campos';
import { aplicarMascara, horaParaApi } from '../../shared/mascaras';
import { AvisoMudancaDados, AvisoMudancaDialog, AvisoMudancaEscolha } from './aviso-mudanca.dialog';
import { DESFECHO_SALVO, DesfechoDoEvento, desfechoDoEnvio, desfechoDoErroDeEnvio } from './desfecho-aviso-mudanca';
import { MoverPrazosDialog } from './mover-prazos.dialog';
import { NOME_DO_CASAL_MAXIMO, NOME_DO_EVENTO_MAXIMO, nomeObrigatorio, nomesDoPedido } from './nome-do-evento';
import { nomesDoCasal } from './noivos-do-evento';
import { AJUDA_POR_MODAL } from '../../shared/ajuda/ajuda-por-tela';
import { BotaoAjuda } from '../../shared/ajuda/botao-ajuda';
import { FecharModal } from '../../shared/fechar-modal';
import { tipoOutroValido } from '../../shared/tipo-outro';

type AvisoConfirmado = { mudancas: MudancaEvento[]; recado: string | null };

type LocalDoEvento ={ nome: string | null; pais: string | null; cep: string | null; endereco: string | null; numero: string | null; estado: string | null; cidade: string | null; bairro: string | null };

export interface EventoFormDados {
  id?: string;
}

@Component({
  selector: 'app-evento-form',
  imports: [BotaoAjuda, FecharModal, ReactiveFormsModule, MatButtonModule, MatFormFieldModule, MatInputModule, MatSelectModule, MatCheckboxModule, MatTabsModule, MatDialogModule, CampoDataComponent, CampoHoraComponent, CampoDinheiroComponent, LocalCamposComponent],
  template: `
    <h2 mat-dialog-title>Editar evento <span class="flex items-center gap-1"><app-botao-ajuda [secao]="ajuda" origem="modal" /><app-fechar-modal /></span></h2>
    <p class="text-muted text-sm px-6 -mt-2 mb-4">Informações, detalhes e locais do evento.</p>
    <mat-dialog-content>
      <form id="evento-form" [formGroup]="formulario" (ngSubmit)="salvar()">
          <mat-tab-group [(selectedIndex)]="abaAtiva">
            <mat-tab label="Informações gerais">
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-4">
                <div class="campo sm:col-span-2">
                  <mat-label class="font-semibold mb-2 block">{{ campos().rotuloNome }} <span class="text-error" aria-hidden="true">*</span></mat-label>
                  <mat-form-field appearance="outline" class="w-full">
                    <input #campoNome [attr.aria-label]="campos().rotuloNome" matInput required [attr.maxlength]="nomeMaximo" formControlName="nome"
                      [placeholder]="tipo() === 'Casamento' ? 'Ex.: Casamento Ana e Bia' : ''" />
                    <mat-hint>Aparece na lista, na agenda e nos links dos clientes.</mat-hint>
                    <mat-error>Informe o nome do evento.</mat-error>
                  </mat-form-field>
                </div>
                @if (tipo() === 'Outro') {
                  <div class="campo">
                    <mat-label class="font-semibold mb-2 block">Tipo do evento <span class="text-error" aria-hidden="true">*</span></mat-label>
                    <mat-form-field appearance="outline" class="w-full">
                      <input #campoTipoOutro [attr.aria-label]="'Tipo do evento'" matInput required [attr.maxlength]="tipoOutroMaximo" formControlName="tipoOutro" placeholder="Ex.: Bodas de prata, chá revelação" />
                      <mat-hint>Aparece no lugar de "Outro" na lista e no evento.</mat-hint>
                      <mat-hint align="end">{{ formulario.controls.tipoOutro.value.length }}/{{ tipoOutroMaximo }}</mat-hint>
                      @if (formulario.controls.tipoOutro.invalid) { <mat-error>{{ formulario.controls.tipoOutro.getError('tipoOutro') }}</mat-error> }
                    </mat-form-field>
                  </div>
                }
                @if (tipo() === 'Casamento') {
                  <fieldset class="sm:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-4 border-0 p-0 m-0 min-w-0">
                    <legend class="font-semibold sm:col-span-2">Nomes do casal</legend>
                    <p class="text-sm text-muted sm:col-span-2 m-0">{{ nomesDeClientes() ? 'Preenchidos com os clientes do evento. Confira antes de salvar.' : 'Opcional. Não mudam o nome do evento.' }}</p>
                    <div class="campo">
                      <mat-label class="font-semibold mb-2 block">Nome 1</mat-label>
                      <mat-form-field appearance="outline" class="w-full"><input [attr.aria-label]="'Nome 1'" matInput [attr.maxlength]="casalMaximo" placeholder="Nome e sobrenome" formControlName="primeiroNome" /></mat-form-field>
                    </div>
                    <div class="campo">
                      <mat-label class="font-semibold mb-2 block">Nome 2</mat-label>
                      <mat-form-field appearance="outline" class="w-full"><input [attr.aria-label]="'Nome 2'" matInput [attr.maxlength]="casalMaximo" placeholder="Nome e sobrenome" formControlName="segundoNome" /></mat-form-field>
                    </div>
                  </fieldset>
                }
                <label class="arquivo flex flex-col gap-2 font-semibold sm:col-span-2">Foto
                  <input type="file" accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp" (change)="escolherFoto($event)" />
                </label>
                <app-campo-data rotulo="Data" formControlName="data" />
                <app-campo-hora rotulo="Horário do convite" formControlName="hora" />
                <app-campo-dinheiro rotulo="Orçamento" formControlName="orcamentoEstimado" />
                <div class="campo">
                  <mat-label class="font-semibold mb-2 block">Convidados estimados</mat-label>
                  <mat-form-field appearance="outline" class="w-full"><input [attr.aria-label]="'Convidados estimados'" matInput type="number" min="0" formControlName="convidadosEstimados" /></mat-form-field>
                </div>
                <div class="campo">
                  <mat-label class="font-semibold mb-2 block">URL do site</mat-label>
                  <mat-form-field appearance="outline" class="w-full"><input [attr.aria-label]="'URL do site'" matInput [value]="urlSite()" readonly /></mat-form-field>
                </div>
                @if (!auth.ehAssistente() && assistentesAtivas().length > 0) {
                  <div class="campo sm:col-span-2">
                    <mat-label class="font-semibold mb-2 block">Assistentes do evento</mat-label>
                    <mat-form-field appearance="outline" class="w-full">
                      <mat-select [attr.aria-label]="'Assistentes do evento'" multiple [value]="assistentesDoEvento() ?? []" (valueChange)="assistentesDoEvento.set($event)">
                        @for (assistente of assistentesAtivas(); track assistente.id) { <mat-option [value]="assistente.id">{{ assistente.nome }}</mat-option> }
                      </mat-select>
                    </mat-form-field>
                  </div>
                }
                <div class="campo sm:col-span-2">
                  <mat-label class="font-semibold mb-2 block">Tags</mat-label>
                  <mat-form-field appearance="outline" class="w-full"><input [attr.aria-label]="'Tags'" matInput formControlName="tags" placeholder="Assessoria completa" /></mat-form-field>
                </div>
                <div class="sm:col-span-2 flex flex-wrap gap-x-4 gap-y-1">
                  <mat-checkbox formControlName="salvarNaAgenda">Salvar na agenda</mat-checkbox>
                </div>
                @if (formulario.controls.salvarNaAgenda.value) { <p class="text-muted sm:col-span-2">O vínculo com o Google fica vazio.</p> }
              </div>
            </mat-tab>
            <mat-tab label="Detalhes">
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-4">
                <app-campo-hora rotulo="Tempo de festa" formControlName="tempoFesta" />
                @if (campos().doisLocais) {
                  <app-campo-hora [rotulo]="campos().rotuloInicioPrimeiro" formControlName="inicioCerimonia" />
                }
                <app-campo-hora [rotulo]="campos().rotuloInicio" formControlName="inicioRecepcao" />
                @if (campos().padrinhosEDamas) {
                <div class="campo">
                  <mat-label class="font-semibold mb-2 block">Padrinhos</mat-label>
                  <mat-form-field appearance="outline" class="w-full"><input [attr.aria-label]="'Padrinhos'" matInput type="number" min="0" formControlName="quantidadePadrinhos" /></mat-form-field>
                </div>
                <div class="campo">
                  <mat-label class="font-semibold mb-2 block">Damas e pajens</mat-label>
                  <mat-form-field appearance="outline" class="w-full"><input [attr.aria-label]="'Damas e pajens'" matInput type="number" min="0" formControlName="quantidadeDamas" /></mat-form-field>
                </div>
                }
              </div>
            </mat-tab>
            @if (campos().doisLocais) {
            <mat-tab [label]="campos().rotuloPrimeiroLocal">
              <app-local-campos [grupo]="formulario.controls.cerimonia" />
            </mat-tab>
            }
            <mat-tab [label]="campos().rotuloLocal">
              <app-local-campos [grupo]="formulario.controls.recepcao" />
            </mat-tab>
          </mat-tab-group>
      </form>
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button mat-stroked-button type="button" mat-dialog-close>Cancelar</button>
      <button mat-flat-button type="submit" form="evento-form">Salvar evento</button>
    </mat-dialog-actions>
  `,
})
/** Modal de edição do evento. A criação curta fica em NovoEventoDialog (SPEC-008 v2). */
export class EventoFormPage implements OnInit {
  protected readonly ajuda = AJUDA_POR_MODAL.EventoFormPage;

  private readonly fb = inject(FormBuilder);
  private readonly negocio = inject(NegocioClient);
  private readonly dadosDialogo = inject<EventoFormDados | null>(MAT_DIALOG_DATA, { optional: true });
  private readonly dialogRef = inject(MatDialogRef<EventoFormPage, string>);
  private readonly toast = inject(ToastService);
  private readonly dialog = inject(MatDialog);
  private readonly assistentes = inject(AssistentesClient);
  protected readonly auth = inject(AuthService);
  protected readonly assistentesAtivas = signal<Assistente[]>([]);
  protected readonly assistentesDoEvento = signal<string[] | null>(null);
  protected readonly tipo = signal('');
  protected readonly campos = computed(() => camposDoTipo(this.tipo()));
  protected readonly urlSite = signal('');
  private foto: File | null = null;
  protected id = '';
  private dataOriginal: string | null = null;
  protected readonly nomeMaximo = NOME_DO_EVENTO_MAXIMO;
  protected readonly tipoOutroMaximo = TIPO_OUTRO_MAXIMO;
  protected readonly casalMaximo = NOME_DO_CASAL_MAXIMO;
  protected readonly abaAtiva = signal(0);
  protected readonly nomesDeClientes = signal(false);
  private readonly campoNome = viewChild<ElementRef<HTMLInputElement>>('campoNome');
  private readonly campoTipoOutro = viewChild<ElementRef<HTMLInputElement>>('campoTipoOutro');

  protected readonly formulario = this.fb.group({
    nome: this.fb.nonNullable.control('', nomeObrigatorio),
    // Nome livre do tipo "Outro" (SPEC-072): só vale, e só é validado, quando o evento é "Outro".
    tipoOutro: this.fb.nonNullable.control({ value: '', disabled: true }, tipoOutroValido),
    primeiroNome: '',
    segundoNome: '',
    data: this.fb.control<Date | null>(null),
    hora: '',
    orcamentoEstimado: this.fb.control<number | null>(null),
    convidadosEstimados: '',
    tags: '',
    salvarNaAgenda: false,
    tempoFesta: '',
    inicioCerimonia: '',
    inicioRecepcao: '',
    quantidadePadrinhos: '',
    quantidadeDamas: '',
    cerimonia: grupoLocal(this.fb),
    recepcao: grupoLocal(this.fb),
  });

  ngOnInit(): void {
    this.id = this.dadosDialogo?.id ?? '';
    if (this.id && !this.auth.ehAssistente()) {
      this.assistentes.ativas().subscribe({ next: (lista) => this.assistentesAtivas.set(lista), error: () => undefined });
      this.assistentes.doEvento(this.id).subscribe({ next: (r) => this.assistentesDoEvento.set(r.assistentes), error: () => undefined });
    }
    if (this.id) {
      this.negocio.evento(this.id).subscribe({
        next: (evento) => {
          this.tipo.set(evento.tipo);
          if (evento.tipo === 'Outro') {
            this.formulario.controls.tipoOutro.enable({ emitEvent: false });
            this.formulario.controls.tipoOutro.setValue(evento.tipoOutro ?? '', { emitEvent: false });
          }
          this.urlSite.set(evento.urlSite ?? '');
          this.dataOriginal = evento.data ? evento.data.slice(0, 10) : null;
          // Nome 1 e Nome 2 só mostram o que está gravado quando não é a cópia do nome do evento (SPEC-073 §5.1.4).
          const gravados = evento.tipo === 'Casamento'
            ? nomesDoCasal([], { primeiroNome: evento.primeiroNome, segundoNome: evento.segundoNome, nomeDoEvento: evento.nome })
            : null;
          this.formulario.patchValue({
            nome: evento.nome ?? '',
            primeiroNome: gravados?.nome1 ?? '',
            segundoNome: gravados?.nome2 ?? '',
            data: deIsoParaData(evento.data),
            hora: (evento.hora ?? '').slice(0, 5),
            orcamentoEstimado: evento.orcamentoEstimado,
            convidadosEstimados: evento.convidadosEstimados?.toString() ?? '',
            tags: evento.tags.join(', '),
            salvarNaAgenda: evento.salvarNaAgenda,
            tempoFesta: (evento.tempoFesta ?? '').slice(0, 5),
            inicioCerimonia: (evento.inicioCerimonia ?? '').slice(0, 5),
            inicioRecepcao: (evento.inicioRecepcao ?? '').slice(0, 5),
            quantidadePadrinhos: evento.quantidadePadrinhos?.toString() ?? '',
            quantidadeDamas: evento.quantidadeDamas?.toString() ?? '',
            ...this.locaisParaGrupos(evento.tipo, evento.cerimonia, evento.recepcao),
          });
          if (evento.tipo === 'Casamento') {
            this.preencherNoivos(evento.primeiroNome, evento.segundoNome, evento.nome);
          }
        },
        error: (erro: unknown) => this.toast.erro(mensagemDeErro(erro)),
      });
    }
  }

  protected escolherFoto(evento: Event): void {
    const entrada = evento.target as HTMLInputElement;
    this.foto = entrada.files?.[0] ?? null;
  }

  /** Pergunta, nesta ordem, se move os prazos (data mudou) e se avisa o cliente (card #83); depois grava. */
  protected salvar(): void {
    const { nome, tipoOutro } = this.formulario.controls;
    if (nome.invalid || tipoOutro.invalid) {
      // Nome e tipo moram na primeira aba: sem voltar para ela, quem está em outra aba toca em Salvar e nada parece acontecer.
      nome.markAsTouched();
      tipoOutro.markAsTouched();
      this.abaAtiva.set(0);
      setTimeout(() => (nome.invalid ? this.campoNome() : this.campoTipoOutro())?.nativeElement.focus());
      return;
    }
    const pedido = this.pedido();
    this.decidirPrazos((moverPrazos) =>
      this.negocio.previaAvisoMudanca(this.id, pedido).subscribe({
        next: (previa) => this.decidirAviso(previa, (aviso) => this.gravar(pedido, moverPrazos, aviso)),
        error: (erro: unknown) => this.toast.erro(mensagemDeErro(erro)),
      }));
  }

  private decidirPrazos(seguir: (moverPrazos: boolean | null) => void): void {
    const dataNova = deDataParaIso(this.formulario.controls.data.value);
    const dataMudou = this.dataOriginal != null && dataNova != null && this.dataOriginal !== dataNova;
    if (!dataMudou) {
      seguir(null);
      return;
    }

    this.negocio.tarefasDoEvento(this.id).subscribe({
      next: (tarefas) => {
        // SPEC-012 v3 §6.7: só data exata entra na pergunta; o prazo relativo acompanha a data sozinho.
        const afetadas = tarefas.some(
          (t) => t.situacao !== 'Concluida'
            && ((!!t.prazo && t.prazoRelativo == null)
              || t.checklist.some((item) => !!item.prazo && item.prazoRelativo == null && !item.feito && !item.cancelado)),
        );
        if (!afetadas) {
          seguir(null);
          return;
        }
        this.dialog.open(MoverPrazosDialog, { ...DIALOG_PEQUENO }).afterClosed().subscribe((mover) => {
          if (mover === undefined) {
            return;
          }
          seguir(!!mover);
        });
      },
      error: (erro: unknown) => this.toast.erro(mensagemDeErro(erro)),
    });
  }

  /** Data, horário ou local mudou e há cliente com e-mail: mostra a mensagem e deixa a organizadora decidir. */
  private decidirAviso(previa: PreviaAvisoMudanca, seguir: (aviso: AvisoConfirmado | null) => void): void {
    if (previa.mudancas.length === 0 || previa.destinatarios.length === 0) {
      seguir(null);
      return;
    }
    this.dialog
      .open<AvisoMudancaDialog, AvisoMudancaDados, AvisoMudancaEscolha | undefined>(AvisoMudancaDialog, { ...DIALOG, data: { previa, tipo: this.tipo() } })
      .afterClosed()
      .subscribe((escolha) => {
        if (!escolha) {
          return;
        }
        seguir(escolha.enviar ? { mudancas: previa.mudancas, recado: escolha.recado } : null);
      });
  }

  private gravar(pedidoBase: Record<string, unknown>, moverPrazos: boolean | null, aviso: AvisoConfirmado | null): void {
    const pedido = { ...pedidoBase, moverPrazos };
    this.negocio.atualizarEvento(this.id, pedido).subscribe({
      next: (evento) => {
        // Um único aviso ao final: abrir outro snackbar derruba o anterior, e o erro sumia em ms (card #83).
        let desfecho: DesfechoDoEvento = DESFECHO_SALVO;
        const problema = (mensagem: string) => {
          if (desfecho.tipo === 'erro') {
            return;
          }
          // Se parte dos e-mails já tinha falhado, esse aviso continua na mensagem.
          desfecho = { tipo: 'erro', mensagem: desfecho.tipo === 'aviso' ? `${mensagem} ${desfecho.mensagem}` : mensagem };
        };
        const fechar = () => {
          if (desfecho.tipo === 'erro') {
            this.toast.erro(desfecho.mensagem);
          } else if (desfecho.tipo === 'aviso') {
            this.toast.aviso(desfecho.mensagem);
          } else {
            this.toast.sucesso(desfecho.mensagem);
          }
          this.dialogRef.close(evento.id);
        };
        // SPEC-032 §6.4: só a dona escolhe as assistentes do evento.
        const seguir = () => {
          const escolhidas = this.assistentesDoEvento();
          if (this.auth.ehAssistente() || escolhidas === null) {
            fechar();
            return;
          }
          this.assistentes.definirDoEvento(evento.id, escolhidas).subscribe({
            next: fechar,
            error: (erro: unknown) => {
              problema(mensagemDeErro(erro));
              fechar();
            },
          });
        };
        const foto = () => {
          if (!this.foto) {
            seguir();
            return;
          }
          this.negocio.imagemEvento(evento.id, this.foto).subscribe({
            next: seguir,
            error: (erro: unknown) => {
              problema(mensagemDeErro(erro));
              seguir();
            },
          });
        };
        if (!aviso) {
          foto();
          return;
        }
        // O evento já está salvo: falha no envio só avisa, não desfaz a edição.
        this.negocio.enviarAvisoMudanca(evento.id, aviso.mudancas, aviso.recado).subscribe({
          next: (r) => {
            desfecho = desfechoDoEnvio(r);
            foto();
          },
          error: (erro: unknown) => {
            problema(desfechoDoErroDeEnvio(erro).mensagem);
            foto();
          },
        });
      },
      error: (erro: unknown) => this.toast.erro(mensagemDeErro(erro)),
    });
  }

  /** Noiva e noivo vêm dos clientes do evento, pelo papel cadastrado (noiva ou noivo). */
  private preencherNoivos(primeiroNome: string | null, segundoNome: string | null, nomeDoEvento: string): void {
    this.negocio.clientesDoEvento(this.id).subscribe({
      next: (clientes) => {
        const nomes = nomesDoCasal(clientes, { primeiroNome, segundoNome, nomeDoEvento });
        // Só completa o campo vazio e sem toque: nunca apaga o que a organizadora já começou a digitar.
        const { primeiroNome: nome1, segundoNome: nome2 } = this.formulario.controls;
        let preencheu = false;
        for (const [controle, valor] of [[nome1, nomes.nome1], [nome2, nomes.nome2]] as const) {
          if (valor && !controle.value && controle.pristine) {
            controle.setValue(valor);
            preencheu = true;
          }
        }
        this.nomesDeClientes.set(preencheu && nomes.deClientes);
      },
      error: () => undefined,
    });
  }

  private pedido() {
    const valor = this.formulario.getRawValue();
    return {
      ...nomesDoPedido(this.tipo(), valor),
      // Só o "Outro" leva o nome livre; o tipo em si não muda na edição.
      tipoOutro: this.tipo() === 'Outro' ? (valor.tipoOutro ?? '').trim() : null,
      data: deDataParaIso(valor.data),
      hora: horaParaApi(valor.hora),
      orcamentoEstimado: valor.orcamentoEstimado,
      convidadosEstimados: this.numero(valor.convidadosEstimados ?? ''),
      tags: (valor.tags ?? '').split(',').map((item) => item.trim()).filter(Boolean),
      salvarNaAgenda: !!valor.salvarNaAgenda,
      tempoFesta: horaParaApi(valor.tempoFesta),
      inicioCerimonia: horaParaApi(valor.inicioCerimonia),
      inicioRecepcao: horaParaApi(valor.inicioRecepcao),
      quantidadePadrinhos: this.numero(valor.quantidadePadrinhos ?? ''),
      quantidadeDamas: this.numero(valor.quantidadeDamas ?? ''),
      cerimonia: localPedido(valor.cerimonia),
      recepcao: localPedido(valor.recepcao),
    };
  }

  /**
   * Tipo com um local só mostra apenas a recepção. Evento antigo desse tipo que tinha só a
   * cerimônia preenchida passa esse local para a recepção, para não ficar escondido.
   */
  private locaisParaGrupos(tipo: string, cerimonia: LocalDoEvento, recepcao: LocalDoEvento) {
    const vazio = (local: LocalDoEvento) => !local.nome && !local.endereco && !local.cep;
    if (!camposDoTipo(tipo).doisLocais && vazio(recepcao) && !vazio(cerimonia)) {
      return { cerimonia: this.localParaGrupo(recepcao), recepcao: this.localParaGrupo(cerimonia) };
    }
    return { cerimonia: this.localParaGrupo(cerimonia), recepcao: this.localParaGrupo(recepcao) };
  }

  private localParaGrupo(local: LocalDoEvento) {
    return {
      nome: local.nome ?? '',
      pais: local.pais ?? '',
      cep: aplicarMascara(local.cep ?? '', 'cep'),
      endereco: local.endereco ?? '',
      numero: local.numero ?? '',
      estado: local.estado ?? '',
      cidade: local.cidade ?? '',
      bairro: local.bairro ?? '',
    };
  }

  private numero(valor: string): number | null {
    if (valor === '') {
      return null;
    }
    const numero = Number(valor);
    return Number.isFinite(numero) ? numero : null;
  }
}
