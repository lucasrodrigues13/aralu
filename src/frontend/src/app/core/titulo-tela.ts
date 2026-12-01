import { Injectable, inject, signal } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { RouterStateSnapshot, TitleStrategy } from '@angular/router';

/**
 * Título da tela atual (WCAG 2.4.2): vem do `title` da rota. A barra de topo mostra o mesmo texto como h1 e a aba do
 * navegador mostra "Tela · Aralu". Uma tela de detalhe pode acrescentar o nome do registro com `definirDetalhe`.
 */
@Injectable({ providedIn: 'root' })
export class TituloTela {
  private readonly aba = inject(Title);
  /** Título da rota, sem o nome do produto. */
  readonly titulo = signal('');
  /** Nome do registro aberto (por exemplo, o evento); some ao trocar de rota. */
  readonly detalhe = signal('');

  definirRota(titulo: string): void {
    this.titulo.set(titulo);
    this.detalhe.set('');
    this.atualizarAba();
  }

  definirDetalhe(detalhe: string): void {
    this.detalhe.set(detalhe.trim());
    this.atualizarAba();
  }

  private atualizarAba(): void {
    const partes = [this.detalhe(), this.titulo(), 'Aralu'].filter((parte) => !!parte);
    this.aba.setTitle(partes.join(' · '));
  }
}

@Injectable({ providedIn: 'root' })
export class TituloDaRota extends TitleStrategy {
  private readonly tela = inject(TituloTela);

  override updateTitle(estado: RouterStateSnapshot): void {
    this.tela.definirRota(this.buildTitle(estado) ?? '');
  }
}
