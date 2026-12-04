import { Component, inject, OnInit, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatDialog } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '../../shared/icones';
import { MatInputModule } from '@angular/material/input';
import { MatTableModule } from '@angular/material/table';
import { MatTooltipModule } from '@angular/material/tooltip';
import { mensagemDeErro } from '../../core/mensagem-erro';
import { Roteiro, NegocioClient } from '../../core/negocio.client';
import { ToastService } from '../../core/toast.service';
import { ConfirmaDialog } from '../../shared/confirma-dialog';
import { DIALOG, DIALOG_LARGO, DIALOG_PEQUENO } from '../../shared/dialog';
import { Estado } from '../../shared/estado';
import { ImportarRoteiroDialog } from './importar-roteiro.dialog';
import { RoteiroEditorDialog } from './roteiro-editor.dialog';
import { ModelosGlobais } from '../modelos/modelos-globais';

@Component({
  selector: 'app-modelos-roteiro',
  imports: [ModelosGlobais, MatCardModule, MatButtonModule, MatFormFieldModule, MatInputModule, MatIconModule, MatTableModule, MatTooltipModule, Estado],
  template: `
    <mat-card class="cardWithShadow">
      <div class="p-6">
        <div>
        <mat-card-title role="heading" aria-level="2" class="mb-0">Modelos de roteiro</mat-card-title>
        <mat-card-subtitle>Biblioteca de roteiros do dia.</mat-card-subtitle>
        </div>
      </div>
      <mat-card-content class="border-t border-border">
      <app-modelos-globais tipo="roteiro" (clonado)="carregar()" />
      <div class="barra-lista">
        <div class="barra-lista-filtros">
          <div class="campo w-full sm:w-64">
            <mat-label class="font-semibold mb-2 block">Buscar</mat-label>
            <mat-form-field appearance="outline" class="w-full">
            <mat-icon matIconPrefix>search</mat-icon>
            <input matInput aria-label="Buscar" placeholder="Buscar por nome" [value]="busca()" (input)="buscar($event)" />
          </mat-form-field>
          </div>
        </div>
        <div class="barra-lista-acoes">
          <button mat-stroked-button type="button" (click)="importar()"><mat-icon>upload_file</mat-icon> Importar planilha</button>
          <button mat-flat-button type="button" (click)="abrir()">
          <mat-icon>add</mat-icon>
          Novo Modelo de Roteiro
          </button>
        </div>
      </div>
      @if (!carregado()) {
        <app-estado titulo="Carregando" />
      } @else if (lista().length === 0) {
        <app-estado [titulo]="busca() ? 'Nada encontrado' : 'Nenhum modelo ainda'" [texto]="busca() ? 'Mude a busca ou os filtros.' : undefined" />
      } @else {
        <table mat-table class="min-w-full" [dataSource]="lista()">
          <ng-container matColumnDef="nome">
            <th scope="col" mat-header-cell *matHeaderCellDef>Nome</th>
            <td mat-cell *matCellDef="let item"><button type="button" class="link-nome" (click)="abrir(item)">{{ item.nome }}</button></td>
          </ng-container>
          <ng-container matColumnDef="acoes">
            <th scope="col" mat-header-cell *matHeaderCellDef class="text-end! whitespace-nowrap">Ações</th>
            <td mat-cell *matCellDef="let item" class="text-end! whitespace-nowrap">
              <button mat-icon-button type="button" aria-label="Editar" matTooltip="Editar" (click)="abrir(item)"><mat-icon>edit</mat-icon></button>
              <button mat-icon-button type="button" aria-label="Clonar" matTooltip="Clonar" (click)="clonar(item)"><mat-icon>content_copy</mat-icon></button>
              <button mat-icon-button type="button" aria-label="Excluir" matTooltip="Excluir" (click)="excluir(item)"><mat-icon>delete</mat-icon></button>
            </td>
          </ng-container>
          <tr mat-header-row *matHeaderRowDef="colunas"></tr>
          <tr mat-row *matRowDef="let row; columns: colunas"></tr>
        </table>
      }
    </mat-card-content>
    </mat-card>
  `,
})
export class ModelosRoteiroPage implements OnInit {
  private readonly negocio = inject(NegocioClient);
  private readonly dialog = inject(MatDialog);
  private readonly toast = inject(ToastService);
  protected readonly lista = signal<Roteiro[]>([]);
  protected readonly carregado = signal(false);
  protected readonly busca = signal('');
  protected readonly colunas = ['nome', 'acoes'];

  ngOnInit(): void {
    this.carregar();
  }

  protected buscar(evento: Event): void {
    this.busca.set((evento.target as HTMLInputElement).value);
    this.carregar();
  }

  protected importar(): void {
    this.dialog.open(ImportarRoteiroDialog, DIALOG).afterClosed().subscribe((ok) => ok && this.carregar());
  }

  protected abrir(item?: Roteiro): void {
    if (item) {
      this.negocio.roteiro(item.id).subscribe({
        next: (detalhe) => this.dialog.open(RoteiroEditorDialog, { ...DIALOG_LARGO, data: detalhe }).afterClosed().subscribe((ok) => ok && this.carregar()),
        error: (erro: unknown) => this.toast.erro(mensagemDeErro(erro)),
      });
      return;
    }
    this.dialog.open(RoteiroEditorDialog, { ...DIALOG_LARGO, data: null }).afterClosed().subscribe((ok) => ok && this.carregar());
  }

  protected clonar(item: Roteiro): void {
    this.negocio.clonarRoteiro(item.id).subscribe({
      next: () => {
        this.toast.sucesso('Roteiro clonado.');
        this.carregar();
      },
      error: (erro: unknown) => this.toast.erro(mensagemDeErro(erro)),
    });
  }

  protected excluir(item: Roteiro): void {
    this.dialog.open(ConfirmaDialog, {
      ...DIALOG_PEQUENO,
      data: { titulo: 'Excluir roteiro', texto: `Confirma a exclusão de "${item.nome}"?`, confirmar: 'Excluir', destrutivo: true },
    }).afterClosed().subscribe((confirmou) => {
      if (!confirmou) {
        return;
      }
      this.negocio.excluirRoteiro(item.id).subscribe({
        next: () => {
          this.toast.sucesso('Roteiro excluído.');
          this.carregar();
        },
        error: (erro: unknown) => this.toast.erro(mensagemDeErro(erro)),
      });
    });
  }

  protected carregar(): void {
    this.negocio.roteiros(this.busca()).subscribe({
      next: (lista) => { this.lista.set(lista); this.carregado.set(true); },
      error: (erro: unknown) => { this.carregado.set(true); this.toast.erro(mensagemDeErro(erro)); },
    });
  }
}
