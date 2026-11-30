import { SENHAS_COMUNS } from './senhas-comuns';

/**
 * Avaliação da senha no navegador (SPEC-076 §5.1, §5.2 e §5.4). Repete, regra por regra, o que o servidor recusa
 * (`OpcoesDeConta`: 10 caracteres e minúscula; `SenhaComumValidador`: R3a a R3e). A senha não sai daqui: quem
 * decide é sempre o servidor, e esta função só mostra antes o que ele vai dizer.
 *
 * Mantenha igual ao `SenhaComumValidador.cs`. A tabela de casos de `avaliar-senha.spec.ts` é a do backend.
 */

export type NivelSenha = 'vazia' | 'fraca' | 'media' | 'forte';

/** Por que a senha é "comum" (R3a, R3d, R3e). O e-mail (R3b) e a falta de letras (R3c) têm item próprio na legenda. */
export type MotivoFacil = 'maisUsadas' | 'palavraComNumeros' | 'sequencia';

export type EstadoItem = 'neutro' | 'ok' | 'falta';

export interface AvaliacaoSenha {
  nivel: NivelSenha;
  /** Itens da legenda: `neutro` enquanto o campo está vazio. `email` só vale quando a tela conhece o e-mail. */
  itens: {
    tamanho: EstadoItem;
    minuscula: EstadoItem;
    letras: EstadoItem;
    email: EstadoItem;
    facil: EstadoItem;
  };
  /** Quantos caracteres faltam para os 10 mínimos. */
  faltam: number;
  /** Motivo exato do item "não ser fácil de adivinhar", quando falha. */
  motivoFacil: MotivoFacil | null;
}

export const TAMANHO_MINIMO = 10;
const TAMANHO_FORTE = 16;
const TAMANHO_FORTE_COM_TIPOS = 12;

/** Termos do domínio (`SenhaComumValidador.TermosDoDominio`). */
const TERMOS_DO_DOMINIO = [
  'aralu', 'casamento', 'casamentos', 'cerimonial', 'cerimonialista', 'assessoria', 'assessora',
  'organizadora', 'organizador', 'noiva', 'noivo', 'noivos', 'wedding',
];

/** Minúsculas, sem acento: o mesmo `Normalizar` do servidor (minúsculas, FormD, sem marcas, FormC). */
export function normalizarSenha(texto: string): string {
  return texto.toLowerCase().normalize('NFD').replace(/\p{Mn}/gu, '').normalize('NFC');
}

let lista: ReadonlySet<string> | null = null;
function listaComum(): ReadonlySet<string> {
  return (lista ??= new Set(SENHAS_COMUNS.map((item) => normalizarSenha(item.trim())).filter((item) => item.length > 0)));
}

// O servidor olha cada unidade UTF-16 (`char.IsLetter`, `char.IsDigit`); aqui também, para dar o mesmo resultado.
const ehLetra = (unidade: string) => /^\p{L}$/u.test(unidade);
const ehDigito = (unidade: string) => /^\p{Nd}$/u.test(unidade);

function ehSequencia(digitos: string): boolean {
  return '01234567890'.includes(digitos) || '09876543210'.includes(digitos);
}

/** Tira do começo e do fim tudo o que não é letra (`Trim` com os não letras da própria senha). */
function semNaoLetrasNasPontas(unidades: string[]): string {
  let inicio = 0;
  let fim = unidades.length;
  while (inicio < fim && !ehLetra(unidades[inicio])) inicio++;
  while (fim > inicio && !ehLetra(unidades[fim - 1])) fim--;
  return unidades.slice(inicio, fim).join('');
}

/**
 * Regras R3a a R3e. Cada uma é avaliada à parte (o servidor devolve só a primeira, mas recusa quando qualquer uma
 * vale). Devolve o que falhou e, se for o caso, o motivo do item "fácil de adivinhar" na ordem do servidor.
 */
function regrasComuns(senha: string, email: string | null | undefined) {
  const normalizada = normalizarSenha(senha);
  const unidades = normalizada.split('');
  const letras = unidades.filter(ehLetra).join('');
  const digitos = unidades.filter(ehDigito).join('');

  const maisUsadas = listaComum().has(normalizada);

  let igualAoEmail = false;
  if (email && email.trim()) {
    const emailNormalizado = normalizarSenha(email.trim());
    const arroba = emailNormalizado.indexOf('@');
    const local = arroba > 0 ? emailNormalizado.slice(0, arroba) : emailNormalizado;
    igualAoEmail = normalizada === emailNormalizado || normalizada === local;
  }

  const semLetras = letras.length === 0;
  const palavraComNumeros = !semLetras
    && semNaoLetrasNasPontas(unidades) === letras
    && (listaComum().has(letras) || TERMOS_DO_DOMINIO.includes(letras));
  const sequencia = letras.length <= 3
    && digitos.length >= 4
    && (ehSequencia(digitos) || new Set(digitos.split('')).size === 1);

  return { maisUsadas, igualAoEmail, semLetras, palavraComNumeros, sequencia };
}

function nivelDe(senha: string): 'media' | 'forte' {
  const tamanho = senha.length;
  if (tamanho >= TAMANHO_FORTE) return 'forte';
  const tipos = [/\p{Ll}/u, /\p{Lu}/u, /\p{Nd}/u, /[^\p{L}\p{Nd}]/u].filter((tipo) => tipo.test(senha)).length;
  return tamanho >= TAMANHO_FORTE_COM_TIPOS && tipos >= 3 ? 'forte' : 'media';
}

/**
 * Nível e itens da legenda. `fraca` é exatamente "o servidor recusaria": menos de 10 caracteres, sem minúscula
 * `a` a `z` (como o Identity), ou qualquer das regras R3a a R3e.
 */
export function avaliarSenha(senha: string, email?: string | null): AvaliacaoSenha {
  const faltam = Math.max(0, TAMANHO_MINIMO - senha.length);
  if (senha.length === 0) {
    return {
      nivel: 'vazia',
      itens: { tamanho: 'neutro', minuscula: 'neutro', letras: 'neutro', email: 'neutro', facil: 'neutro' },
      faltam,
      motivoFacil: null,
    };
  }

  const regras = regrasComuns(senha, email);
  const estado = (cumprido: boolean): EstadoItem => (cumprido ? 'ok' : 'falta');
  const motivoFacil: MotivoFacil | null = regras.maisUsadas ? 'maisUsadas'
    : regras.palavraComNumeros ? 'palavraComNumeros'
      : regras.sequencia ? 'sequencia'
        : null;
  const itens = {
    tamanho: estado(senha.length >= TAMANHO_MINIMO),
    minuscula: estado(/[a-z]/.test(senha)),
    letras: estado(!regras.semLetras),
    email: estado(!regras.igualAoEmail),
    facil: estado(motivoFacil === null),
  };
  const fraca = Object.values(itens).includes('falta');
  return { nivel: fraca ? 'fraca' : nivelDe(senha), itens, faltam, motivoFacil };
}
