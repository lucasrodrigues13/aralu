import { Component, inject, OnInit, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { Router, RouterLink } from '@angular/router';
import { AssinaturaClient } from '../../core/assinatura.client';
import { AuthService } from '../../core/auth.service';
import { EMAIL_SUPORTE, MAILTO_SUPORTE } from '../../core/suporte';
import { Estado } from '../../shared/estado';

/** Tela de conta bloqueada (SPEC-062 §7 e §13): mensagem diferente para Dono e Membro. Nenhum dado é apagado. */
@Component({
  selector: 'app-conta-bloqueada',
  imports: [MatCardModule, MatButtonModule, RouterLink, Estado],
  template: `
    <mat-card class="cardWithShadow">
      <mat-card-content>
        @if (auth.ehAssistente()) {
          <app-estado
            icone="lock"
            [titulo]="titulo()"
            [texto]="canceladaComEstorno() ? 'A assinatura da assessoria foi cancelada. Fale com o responsável pela conta.' : 'A conta da assessoria está bloqueada. Fale com o responsável pela conta.'"
          />
        } @else {
          <app-estado
            icone="lock"
            [titulo]="titulo()"
            [texto]="canceladaComEstorno()
              ? 'Você cancelou a assinatura e pedimos o estorno. Seus dados estão guardados e os links dos seus clientes continuam funcionando. Acompanhe o estorno em Assinatura.'
              : 'Seus dados estão guardados. Assine para voltar a usar a plataforma. Os links dos seus clientes continuam funcionando.'"
          >
            <a mat-flat-button routerLink="/configuracoes/assinatura">{{ canceladaComEstorno() ? 'Assinar de novo' : 'Assinar' }}</a>
            <p class="text-muted text-sm m-0">Dúvidas sobre a cobrança? Escreva para <a class="text-primary underline" [href]="mailtoSuporte">{{ emailSuporte }}</a>.</p>
          </app-estado>
        }
      </mat-card-content>
    </mat-card>
  `,
})
export class ContaBloqueadaPage implements OnInit {
  protected readonly emailSuporte = EMAIL_SUPORTE;
  protected readonly mailtoSuporte = MAILTO_SUPORTE;
  protected readonly auth = inject(AuthService);
  private readonly assinatura = inject(AssinaturaClient);
  private readonly router = inject(Router);
  protected readonly titulo = signal('Sua conta está bloqueada');
  /** SPEC-070 D4: a conta foi bloqueada por um cancelamento com estorno (não por falta de pagamento). */
  protected readonly canceladaComEstorno = signal(false);

  ngOnInit(): void {
    this.assinatura.situacao().subscribe({
      next: (situacao) => {
        if (!situacao || situacao.liberada) {
          void this.router.navigate(['/hoje']);
          return;
        }

        this.canceladaComEstorno.set(situacao.canceladaComEstorno === true);
        this.titulo.set(
          situacao.canceladaComEstorno ? 'Assinatura cancelada' : situacao.situacao === 'Expirada' ? 'Seu teste acabou' : 'Sua conta está bloqueada',
        );
      },
      error: () => undefined,
    });
  }
}
