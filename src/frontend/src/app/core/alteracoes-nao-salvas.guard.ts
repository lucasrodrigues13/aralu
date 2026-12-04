import { CanDeactivateFn } from '@angular/router';
import { Observable } from 'rxjs';

/** Tela que guarda alterações até um "Salvar": decide se dá para sair dela (pode perguntar antes). */
export interface TelaComAlteracoes {
  podeSair(): boolean | Observable<boolean>;
}

/** Sair da tela por qualquer caminho (menu, busca, voltar do navegador) passa pela pergunta da própria tela. */
export const alteracoesNaoSalvasGuard: CanDeactivateFn<TelaComAlteracoes> = (tela) => tela?.podeSair?.() ?? true;
