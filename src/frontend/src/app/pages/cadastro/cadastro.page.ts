import { Component, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatInputModule } from '@angular/material/input';
import { ContaClient } from '../../core/conta.client';
import { mensagemDeErro } from '../../core/mensagem-erro';
import { ToastService } from '../../core/toast.service';
import { ERRO_SENHA_FRACA, mensagemDeSenhaRecusada, senhaNaoFraca } from '../../core/senha/senha-formulario';
import { CascaAcesso } from '../../shared/casca-acesso';
import { ForcaSenha } from '../../shared/forca-senha';

@Component({
  selector: 'app-cadastro',
  imports: [ReactiveFormsModule, RouterLink, MatFormFieldModule, MatInputModule, MatButtonModule, MatCheckboxModule, CascaAcesso, ForcaSenha],
  template: `
    <app-casca-acesso titulo="Criar conta" subtitulo="Teste grátis de 14 dias, sem cartão.">
      <form class="grid grid-cols-1 gap-4" [formGroup]="formulario" (ngSubmit)="enviar()">
        <div class="campo">
          <mat-label class="font-semibold mb-2 block">E-mail</mat-label>
          <mat-form-field appearance="outline" class="w-full">
            <input aria-label="E-mail" matInput type="email" formControlName="email" autocomplete="username" />
            @if (formulario.controls.email.hasError('required')) {
              <mat-error>Preencha este campo.</mat-error>
            } @else if (formulario.controls.email.hasError('email')) {
              <mat-error>Informe um e-mail válido.</mat-error>
            }
          </mat-form-field>
        </div>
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
          <app-forca-senha [senha]="senhaDigitada()" [email]="emailDigitado()" />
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
        <div>
          <!-- Os links abrem em outra aba para não perder o que já foi preenchido. -->
          <mat-checkbox formControlName="aceiteTermos">
            Li e aceito os
            <a class="text-primary font-semibold" routerLink="/termos-de-uso" target="_blank" (click)="$event.stopPropagation()">termos de uso</a>
            e a
            <a class="text-primary font-semibold" routerLink="/politica-de-privacidade" target="_blank" (click)="$event.stopPropagation()">política de privacidade</a>
            da Aralu.
          </mat-checkbox>
          @if (formulario.controls.aceiteTermos.touched && formulario.controls.aceiteTermos.invalid) {
            <p class="text-error text-sm m-0">Aceite os termos para continuar.</p>
          }
        </div>
        <button mat-flat-button class="w-full" type="submit" [disabled]="enviando()">Criar conta</button>
      </form>
      <p class="text-center mt-6"><a class="text-primary font-semibold no-underline" routerLink="/entrar">Já tenho conta</a></p>
    </app-casca-acesso>
  `,
})
export class CadastroPage {
  private readonly fb = inject(FormBuilder);
  private readonly conta = inject(ContaClient);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);

  protected readonly enviando = signal(false);
  protected readonly erroSenhaFraca = ERRO_SENHA_FRACA;
  private emailAtual = '';
  protected readonly formulario = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
    senha: ['', [Validators.required, senhaNaoFraca(() => this.emailAtual)]],
    confirmacao: ['', Validators.required],
    aceiteTermos: [false, Validators.requiredTrue],
  });
  protected readonly senhaDigitada = toSignal(this.formulario.controls.senha.valueChanges, { initialValue: '' });
  protected readonly emailDigitado = toSignal(this.formulario.controls.email.valueChanges, { initialValue: '' });

  constructor() {
    // A senha igual ao e-mail é fraca (R3b): quando o e-mail muda, a senha é conferida de novo.
    this.formulario.controls.email.valueChanges.subscribe((valor) => {
      this.emailAtual = valor;
      this.formulario.controls.senha.updateValueAndValidity();
    });
  }

  protected enviar(): void {
    if (this.formulario.invalid) {
      this.formulario.markAllAsTouched();
      return;
    }

    const { email, senha, confirmacao } = this.formulario.getRawValue();
    if (senha !== confirmacao) {
      const campo = this.formulario.controls.confirmacao;
      campo.setErrors({ diferente: true });
      campo.markAsTouched();
      return;
    }

    this.enviando.set(true);
    this.conta.cadastrar(email, senha, confirmacao, true).subscribe({
      next: (resposta) => {
        this.toast.sucesso(resposta.mensagem);
        void this.router.navigateByUrl('/entrar');
      },
      error: (erro: unknown) => {
        this.enviando.set(false);
        const recusada = mensagemDeSenhaRecusada(erro);
        if (recusada) {
          // O servidor é quem decide: a mensagem dele, com o motivo, aparece no campo.
          this.formulario.controls.senha.setErrors({ servidor: recusada });
          this.formulario.controls.senha.markAsTouched();
          return;
        }
        this.toast.erro(mensagemDeErro(erro));
      },
    });
  }
}
