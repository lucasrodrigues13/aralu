import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MAT_DIALOG_DATA, MatDialog, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { Router } from '@angular/router';
import { AuthService } from '../../core/auth.service';
import { mensagemDeErro } from '../../core/mensagem-erro';
import { ModeloGlobalAdmin, ModelosGlobaisClient, NOME_CONTA_VITRINE, TipoGlobal, TIPOS_GLOBAIS } from '../../core/modelos-globais.client';
import { ToastService } from '../../core/toast.service';
import { ConfirmaDialog } from '../../shared/confirma-dialog';
import { DIALOG, DIALOG_PEQUENO } from '../../shared/dialog';
import { Estado } from '../../shared/estado';
import { FecharModal } from '../../shared/fechar-modal';
import { GdDataPipe } from '../../shared/gd-data.pipe';
import { MatIconModule } from '../../shared/icones';

const DESCRICAO_MAXIMA = 300;

/** Publicar (ou mudar a descrição de) um modelo global. */
@Component({
  selector: 'app-publicar-modelo-global-dialog',
  imports: [FecharModal, FormsModule, MatDialogModule, MatButtonModule, MatFormFieldModule, MatInputModule],
  template: `
    <h2 mat-dialog-title>{{ modelo.publicado ? 'Descrição do modelo' : 'Publicar modelo' }} <app-fechar-modal /></h2>
    <mat-dialog-content>
      <p class="text-sm mb-3">
        @if (modelo.publicado) {
          "{{ modelo.nome }}" já aparece para todas as assinantes.
        } @else {
          "{{ modelo.nome }}" passa a aparecer para todas as assinantes, que podem ver e copiar para a conta delas.
        }
      </p>
      <mat-label class="font-semibold mb-2 block">Descrição (opcional)</mat-label>
      <mat-form-field appearance="outline" class="w-full">
        <textarea matInput aria-label="Descrição" rows="3" [maxlength]="maximo" [(ngModel)]="descricao" placeholder="Para que serve este modelo, em uma frase."></textarea>
        <mat-hint align="end">{{ descricao.length }}/{{ maximo }}</mat-hint>
      </mat-form-field>
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button mat-stroked-button type="button" mat-dialog-close>Cancelar</button>
      <button mat-flat-button type="button" (click)="ref.close({ descricao: descricao.trim() || null })">{{ modelo.publicado ? 'Salvar' : 'Publicar' }}</button>
    </mat-dialog-actions>
  `,
})
export class PublicarModeloGlobalDialog {
  protected readonly modelo = inject<ModeloGlobalAdmin>(MAT_DIALOG_DATA);
  protected readonly ref = inject(MatDialogRef<PublicarModeloGlobalDialog, { descricao: string | null }>);
  protected readonly maximo = DESCRICAO_MAXIMA;
  protected descricao = this.modelo.descricao ?? '';
}

/**
 * Admin → Modelos globais (SPEC-084). Os modelos são criados e editados nas telas comuns, operando a conta vitrine;
 * aqui o Admin escolhe quais ficam publicados para as assinantes.
 */
@Component({
  selector: 'app-modelos-globais-admin',
  imports: [MatCardModule, MatButtonModule, MatIconModule, GdDataPipe, Estado],
  template: `
    <mat-card class="cardWithShadow">
      <div class="p-6">
        <mat-card-title role="heading" aria-level="2" class="mb-0">Modelos globais</mat-card-title>
        <mat-card-subtitle>
          Modelos que toda assinante vê e copia para a conta dela. Crie e edite abrindo o tipo; a assinante só enxerga o que estiver publicado, e nunca altera o original.
        </mat-card-subtitle>
      </div>
      <mat-card-content class="border-t border-border">
        @if (auth.contaSelecionada()?.vitrine) {
          <p class="mb-4 rounded-lg border border-border p-3 text-sm flex flex-wrap items-center justify-between gap-3">
            <span>Você está operando a conta dos modelos globais.</span>
            <button mat-stroked-button type="button" (click)="sairDaVitrine()">Sair da conta dos modelos</button>
          </p>
        }
        @if (!carregado()) {
          <app-estado titulo="Carregando" />
        } @else if (erro()) {
          <app-estado titulo="Não foi possível carregar" [texto]="erro()!" />
        } @else {
          @for (grupo of grupos(); track grupo.tipo.tipo) {
            <section class="mb-6">
              <div class="flex flex-wrap items-center justify-between gap-3 mb-2">
                <h3 class="font-semibold">{{ grupo.tipo.rotulo }}</h3>
                <button mat-stroked-button type="button" (click)="editar(grupo.tipo)"><mat-icon>edit</mat-icon> Criar ou editar</button>
              </div>
              @if (grupo.modelos.length === 0) {
                <p class="text-sm text-muted">Nenhum modelo deste tipo ainda.</p>
              } @else {
                <table class="tabela">
                  <thead>
                    <tr><th scope="col">Nome</th><th scope="col">Situação</th><th scope="col">Descrição</th><th scope="col" class="text-end!">Ações</th></tr>
                  </thead>
                  <tbody>
                    @for (modelo of grupo.modelos; track modelo.id) {
                      <tr>
                        <td>{{ modelo.nome }}</td>
                        <td class="whitespace-nowrap">
                          @if (modelo.publicado) { Publicado em {{ modelo.publicadoEm | gdData }} } @else { Rascunho }
                        </td>
                        <td>{{ modelo.descricao || '—' }}</td>
                        <td class="text-end! whitespace-nowrap">
                          @if (modelo.publicado) {
                            <button mat-button type="button" (click)="publicar(modelo)">Descrição</button>
                            <button mat-stroked-button type="button" (click)="despublicar(modelo)">Despublicar</button>
                          } @else {
                            <button mat-flat-button type="button" (click)="publicar(modelo)">Publicar</button>
                          }
                        </td>
                      </tr>
                    }
                  </tbody>
                </table>
              }
            </section>
          }
        }
      </mat-card-content>
    </mat-card>
  `,
})
export class ModelosGlobaisAdminPage implements OnInit {
  protected readonly auth = inject(AuthService);
  private readonly globais = inject(ModelosGlobaisClient);
  private readonly dialog = inject(MatDialog);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  private readonly contaVitrineId = signal<string | null>(null);
  private readonly modelos = signal<ModeloGlobalAdmin[]>([]);
  protected readonly carregado = signal(false);
  protected readonly erro = signal<string | null>(null);

  protected readonly grupos = computed(() =>
    TIPOS_GLOBAIS.map((tipo) => ({ tipo, modelos: this.modelos().filter((modelo) => modelo.tipo === tipo.tipo) })),
  );

  ngOnInit(): void {
    this.carregar();
  }

  /** Abre a tela comum daquele tipo operando a conta vitrine: é ali que o modelo global é criado e editado. */
  protected editar(tipo: TipoGlobal): void {
    const id = this.contaVitrineId();
    if (!id) {
      return;
    }

    this.auth.selecionarConta({ id, email: NOME_CONTA_VITRINE, vitrine: true });
    void this.router.navigateByUrl(tipo.rota);
  }

  protected sairDaVitrine(): void {
    this.auth.selecionarConta(null);
  }

  protected publicar(modelo: ModeloGlobalAdmin): void {
    this.dialog.open(PublicarModeloGlobalDialog, { ...DIALOG, data: modelo }).afterClosed().subscribe((resposta?: { descricao: string | null }) => {
      if (!resposta) {
        return;
      }

      this.globais.publicar(modelo.tipo, modelo.id, resposta.descricao).subscribe({
        next: () => {
          this.toast.sucesso(modelo.publicado ? 'Descrição salva.' : 'Modelo publicado para todas as assinantes.');
          this.carregar();
        },
        error: (erro: unknown) => this.toast.erro(mensagemDeErro(erro)),
      });
    });
  }

  protected despublicar(modelo: ModeloGlobalAdmin): void {
    this.dialog.open(ConfirmaDialog, {
      ...DIALOG_PEQUENO,
      data: {
        titulo: 'Despublicar modelo',
        texto: `"${modelo.nome}" deixa de aparecer para as assinantes. As cópias que elas já fizeram continuam nas contas delas.`,
        confirmar: 'Despublicar',
        destrutivo: true,
      },
    }).afterClosed().subscribe((confirmou) => {
      if (!confirmou) {
        return;
      }

      this.globais.despublicar(modelo.tipo, modelo.id).subscribe({
        next: () => {
          this.toast.sucesso('Modelo despublicado.');
          this.carregar();
        },
        error: (erro: unknown) => this.toast.erro(mensagemDeErro(erro)),
      });
    });
  }

  private carregar(): void {
    this.globais.listarParaAdmin().subscribe({
      next: (resposta) => {
        this.contaVitrineId.set(resposta.contaVitrineId);
        this.modelos.set(resposta.modelos);
        this.erro.set(null);
        this.carregado.set(true);
      },
      error: (erro: unknown) => {
        this.erro.set(mensagemDeErro(erro));
        this.carregado.set(true);
      },
    });
  }
}
