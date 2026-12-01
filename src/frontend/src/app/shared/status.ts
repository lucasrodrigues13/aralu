/**
 * Etiqueta de situação da marca (docs/marca/regras-de-design.md, 4.3 e 8): cor + ícone + palavra, contorno de 1px e
 * cantos de 4px. O ícone vem do CSS (.etiqueta-<tipo>::before, em styles/_marca.scss), então quem usa só põe a palavra.
 */
const BASE = 'etiqueta';

export const STATUS = {
  sucesso: `${BASE} etiqueta-sucesso bg-light-success text-success`,
  alerta: `${BASE} etiqueta-alerta bg-light-warning text-warning`,
  erro: `${BASE} etiqueta-erro bg-light-error text-error`,
  info: `${BASE} etiqueta-info bg-light-info text-info`,
  primario: `${BASE} etiqueta-primario bg-light-primary text-primary`,
  neutro: `${BASE} etiqueta-neutro bg-light text-muted`,
} as const;
