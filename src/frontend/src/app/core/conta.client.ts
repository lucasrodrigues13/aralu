import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { API_BASE_URL } from './api-base-url';
import { Sessao } from './auth.service';

export interface MensagemResposta {
  mensagem: string;
  confirmacaoEnviada?: boolean;
}

export interface AreaResposta {
  email: string;
  papeis: string[];
  usuarioId?: string;
  podeVerFinanceiro?: boolean;
  somenteDela?: boolean;
}

export interface UsuarioAdmin {
  id: string;
  email: string;
  papel: string;
}

/** Condição do link de convite que a tela de cadastro mostra. Sem desconto, `valorComDesconto` e `mesesDeDesconto` vêm nulos. */
export interface ConviteCadastro {
  nome: string;
  plano: string;
  valorDoPlano: number;
  diasDeTrial: number;
  valorComDesconto: number | null;
  mesesDeDesconto: number | null;
}

@Injectable({ providedIn: 'root' })
export class ContaClient {
  private readonly http = inject(HttpClient);
  private readonly base = inject(API_BASE_URL);

  cadastrar(email: string, senha: string, confirmacao: string, aceiteTermos = false, convite: string | null = null) {
    return this.http.post<MensagemResposta>(`${this.base}/api/v1/conta/cadastro`, {
      email,
      senha,
      confirmacao,
      aceiteTermos,
      ...(convite ? { convite } : {}),
    });
  }

  convite(codigo: string) {
    return this.http.get<ConviteCadastro>(`${this.base}/api/v1/conta/convites/${encodeURIComponent(codigo)}`);
  }

  entrar(email: string, senha: string) {
    return this.http.post<Sessao>(`${this.base}/api/v1/conta/entrar`, { email, senha });
  }

  confirmar(usuarioId: string, token: string) {
    return this.http.post<MensagemResposta>(`${this.base}/api/v1/conta/confirmar-email`, { usuarioId, token });
  }

  reenviar(email: string) {
    return this.http.post<MensagemResposta>(`${this.base}/api/v1/conta/reenviar-confirmacao`, { email });
  }

  esqueciSenha(email: string) {
    return this.http.post<MensagemResposta>(`${this.base}/api/v1/conta/esqueci-senha`, { email });
  }

  /** Confere o link de redefinir sem usá-lo e devolve o e-mail da conta. Só vai o link, nunca a senha (SPEC-076 §7). */
  verificarRedefinicao(usuarioId: string, token: string) {
    return this.http.post<{ email: string }>(`${this.base}/api/v1/conta/redefinir-senha/verificar`, { usuarioId, token });
  }

  redefinir(usuarioId: string, token: string, senha: string, confirmacao: string) {
    return this.http.post<MensagemResposta>(`${this.base}/api/v1/conta/redefinir-senha`, {
      usuarioId,
      token,
      senha,
      confirmacao,
    });
  }

  sair() {
    return this.http.post<void>(`${this.base}/api/v1/conta/sair`, null);
  }

  areaUsuario() {
    return this.http.get<AreaResposta>(`${this.base}/api/v1/conta/area`);
  }

  usuariosAdmin() {
    return this.http.get<UsuarioAdmin[]>(`${this.base}/api/v1/admin/usuarios`);
  }

  areaAdmin() {
    return this.http.get<AreaResposta>(`${this.base}/api/v1/admin/area`);
  }
}
