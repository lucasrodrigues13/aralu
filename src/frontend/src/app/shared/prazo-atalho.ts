import { somarDiasIso } from './data';
import { TipoPrazo } from './prazo-modelo';

/** Atalhos do prazo da tarefa (SPEC-075 §5.2 e Design D3). Hoje e Amanhã gravam data exata, em Brasília. */
export type AtalhoPrazo = 'semPrazo' | 'hoje' | 'amanha' | 'outraData' | 'relativo';

export const ATALHOS_PRAZO: { valor: AtalhoPrazo; rotulo: string }[] = [
  { valor: 'semPrazo', rotulo: 'Sem prazo' },
  { valor: 'hoje', rotulo: 'Hoje' },
  { valor: 'amanha', rotulo: 'Amanhã' },
  { valor: 'outraData', rotulo: 'Outra data' },
  { valor: 'relativo', rotulo: 'Relativo ao evento' },
];

/** Atalho marcado ao abrir a tarefa: relativo, hoje, amanhã ou outra data (`hoje` = `yyyy-MM-dd` de Brasília). */
export function atalhoDoPrazo(tipo: TipoPrazo, prazoIso: string | null, hoje: string): AtalhoPrazo {
  if (tipo === 'relativo') return 'relativo';
  if (tipo !== 'dataExata' || !prazoIso) return 'semPrazo';
  const dia = prazoIso.slice(0, 10);
  if (dia === hoje) return 'hoje';
  if (dia === somarDiasIso(hoje, 1)) return 'amanha';
  return 'outraData';
}

/** Data exata (`yyyy-MM-dd`) que Hoje e Amanhã gravam. Os outros atalhos não têm data própria. */
export function dataDoAtalho(atalho: AtalhoPrazo, hoje: string): string | null {
  if (atalho === 'hoje') return hoje;
  if (atalho === 'amanha') return somarDiasIso(hoje, 1);
  return null;
}

/** Tipo de prazo do formulário que cada atalho usa. */
export function tipoDoAtalho(atalho: AtalhoPrazo): TipoPrazo {
  return atalho === 'relativo' ? 'relativo' : atalho === 'semPrazo' ? 'semPrazo' : 'dataExata';
}
