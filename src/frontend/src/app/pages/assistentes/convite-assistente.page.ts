import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { HttpErrorResponse } from '@angular/common/http';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { AssistentesClient } from '../../core/assistentes.client';
import { mensagemDeErro } from '../../core/mensagem-erro';
import { ToastService } from '../../core/toast.service';
import { ERRO_SENHA_FRACA, mensagemDeSenhaRecusada, senhaNaoFraca } from '../../core/senha/senha-formulario';
import { CascaAcesso } from '../../shared/casca-acesso';
import { Estado } from '../../shared/estado';
import { ForcaSenha } from '../../shared/forca-senha';

/** Aceite do convite para a equipe (SPEC-062 §13): cria a senha pelo link do convite. */
@Component({
  selector: 'app-convite-assistente',
  imports: [ReactiveFormsModule, RouterLink, MatFormFieldModule, MatInputModule, MatButtonModule, CascaAcesso, Estado, ForcaSenha],
  template: `
    <app-casca-acesso titulo="Criar sua senha" [subtitulo]="subtitulo()">
      @if (situacaoDoLink() === 'verificando') {
        <app-estado titulo="Carregando…" />
      } @else if (situacaoDoLink() === 'invalido') {
        <app-estado icone="link_off" titulo="Este convite não vale mais" texto="Este convite expirou. Peça um novo ao responsável pela conta." />
      } @else if (pronto()) {
        <app-estado icone="check_circle" titulo="Senha criada">
          <a mat-flat-button routerLink="/entrar">Entrar</a>
        </app-estado>
      } @else {
        <form class="grid grid-cols-1 gap-4" [formGroup]="formulario" (ngSubmit)="enviar()">
          <div class="campo">
            <mat-label class="font-semibold mb-2 block">Senha</mat-label>
            <mat-form-field appearance="outline" class="w-full">
              <input aria-label="Senha" matInput type="password" formControlName="senha" autocomplete="new-password" aria-describedby="forca-senha-legenda" />
              @if (formulario.controls.senha.hasError('required')) {
                <mat-error>Preencha este campo.</mat-error>
              } @else if (formulario.controls.senha.hasError('fraca')) {
                <mat-error>{{ erroSenhaFraca }}</mat-error>
              } @else if (formulario.controls.senha.hasError('servidor')) {
                <mat-error>{{ formulario.controls.senha.getError('servidor') }}</mat-error>
              }
            </mat-form-field>
            <app-forca-senha [senha]="senhaDigitada()" [email]="email()" />
          </div>
          <div class="campo">
            <mat-label class="font-semibold mb-2 block">Confirme a senha</mat-label>
            <mat-form-field appearance="outline" class="w-full">
              <input aria-label="Confirme a senha" matInput type="password" formControlName="confirmacao" autocomplete="new-password" />
              @if (formulario.controls.confirmacao.hasError('required')) {
                <mat-error>Preencha este campo.</mat-error>
              } @else if (formulario.controls.confirmacao.hasError('diferente')) {
                <mat-error>As senhas não conferem.</mat-error>
              }
            </mat-form-field>
          </div>
          <button mat-flat-button class="w-full" type="submit" [disabled]="enviando()">Criar senha</button>
        </form>
      }
      <p class="text-center mt-6"><a class="text-primary font-semibold no-underline" routerLink="/entrar">Voltar para entrar</a></p>
    </app-casca-acesso>
  `,
})
export class ConviteAssistentePage implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly cliente = inject(AssistentesClient);
  private readonly rota = inject(ActivatedRoute);
  private readonly toast = inject(ToastService);
  protected readonly enviando = signal(false);
  protected readonly pronto = signal(false);
  protected readonly erroSenhaFraca = ERRO_SENHA_FRACA;
  /** E-mail do convite, vindo de `.../verificar`; sem ele (falha de rede), o item do e-mail some da legenda. */
  protected readonly email = signal<string | null>(null);
  protected readonly situacaoDoLink = signal<'verificando' | 'valido' | 'invalido'>('verificando');
  protected readonly subtitulo = computed(() => (this.email() ? `Crie sua senha para entrar com ${this.email()}.` : undefined));
  protected readonly formulario = this.fb.nonNullable.group({
    senha: ['', [Validators.required, senhaNaoFraca(() => this.email())]],
    confirmacao: ['', Validators.required],
  });
  protected readonly senhaDigitada = toSignal(this.formulario.controls.senha.valueChanges, { initialValue: '' });

  ngOnInit(): void {
    const usuarioId = this.rota.snapshot.queryParamMap.get('usuarioId');
    const token = this.rota.snapshot.queryParamMap.get('token');
    if (!usuarioId || !token) {
      this.situacaoDoLink.set('invalido');
      return;
    }

    // O convite não é aceito aqui: só devolve o e-mail, para a legenda conferir "diferente do seu e-mail".
    this.cliente.verificarConvite(usuarioId, token).subscribe({
      next: (resposta) => {
        this.email.set(resposta.email);
        this.formulario.controls.senha.updateValueAndValidity();
        this.situacaoDoLink.set('valido');
      },
      error: (erro: unknown) => {
        if (erro instanceof HttpErrorResponse && erro.status === 400) {
          this.situacaoDoLink.set('invalido');
          return;
        }
        if (erro instanceof HttpErrorResponse && erro.status === 429) {
          this.toast.erro(mensagemDeErro(erro));
        }
        this.situacaoDoLink.set('valido');
      },
    });
  }

  protected enviar(): void {
    if (this.formulario.invalid) {
      this.formulario.markAllAsTouched();
      return;
    }

    const usuarioId = this.rota.snapshot.queryParamMap.get('usuarioId');
    const token = this.rota.snapshot.queryParamMap.get('token');
    const { senha, confirmacao } = this.formulario.getRawValue();
    if (!usuarioId || !token) {
      this.toast.erro('Este convite expirou. Peça um novo ao responsável pela conta.');
      return;
    }

    if (senha !== confirmacao) {
      const campo = this.formulario.controls.confirmacao;
      campo.setErrors({ diferente: true });
      campo.markAsTouched();
      return;
    }

    this.enviando.set(true);
    this.cliente.aceitarConvite(usuarioId, token, senha, confirmacao).subscribe({
      next: () => {
        this.enviando.set(false);
        this.pronto.set(true);
      },
      error: (erro: unknown) => {
        this.enviando.set(false);
        const recusada = mensagemDeSenhaRecusada(erro);
        if (recusada) {
          this.formulario.controls.senha.setErrors({ servidor: recusada });
          this.formulario.controls.senha.markAsTouched();
          return;
        }
        this.toast.erro(mensagemDeErro(erro));
      },
    });
  }
}
