import { Pipe, PipeTransform } from '@angular/core';
import { numeroParaDinheiro } from './mascaras';

@Pipe({ name: 'gdDinheiro' })
export class GdDinheiroPipe implements PipeTransform {
  transform(valor: number | null | undefined): string {
    if (valor === null || valor === undefined || Number.isNaN(Number(valor))) {
      return '—';
    }

    // Sempre com a moeda (docs/marca/regras-de-design.md, 7.9): "R$ 1.200,00"; negativo "-R$ 1.200,00".
    const texto = numeroParaDinheiro(valor);
    return texto.startsWith('-') ? `-R$ ${texto.slice(1)}` : `R$ ${texto}`;
  }
}
