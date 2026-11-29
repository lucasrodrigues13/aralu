import { Cliente } from '../../core/negocio.client';

export interface NomesDoCasal {
  nome1: string;
  nome2: string;
  /** Algum dos dois veio do cadastro de clientes (e não do que está gravado no evento). */
  deClientes: boolean;
}

const PAPEIS_DO_CASAL = ['Noiva', 'Noivo'];

const normalizar = (texto: string) =>
  texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

/** Mesma pessoa: nomes iguais, ou um é o primeiro nome do outro ("Ana" e "Ana Souza"). */
function mesmaPessoa(a: string, b: string): boolean {
  const x = normalizar(a);
  const y = normalizar(b);
  return x === y || x.startsWith(`${y} `) || y.startsWith(`${x} `);
}

/**
 * Nome 1 e Nome 2 de um casamento (SPEC-073 §5.1.4), sem presumir quem é quem:
 * 1. o valor gravado (`primeiroNome` / `segundoNome`), quando não é igual ao nome do evento;
 * 2. campo ainda vazio: os clientes com papel Noiva ou Noivo, na ordem da lista, sem repetir pessoa;
 *    o primeiro vai para o Nome 1 livre, o seguinte para o Nome 2 livre.
 */
export function nomesDoCasal(
  clientes: Pick<Cliente, 'nome' | 'papel'>[],
  gravados: { primeiroNome: string | null; segundoNome: string | null; nomeDoEvento: string },
): NomesDoCasal {
  const gravado = (valor: string | null) => {
    const texto = (valor ?? '').trim();
    return texto && texto !== gravados.nomeDoEvento.trim() ? texto : '';
  };
  const nomes = [gravado(gravados.primeiroNome), gravado(gravados.segundoNome)];
  let deClientes = false;

  const candidatos: string[] = [];
  for (const cliente of clientes) {
    const nome = cliente.nome.trim();
    if (PAPEIS_DO_CASAL.includes(cliente.papel ?? '') && nome && !nomes.concat(candidatos).some((outro) => outro && mesmaPessoa(outro, nome))) {
      candidatos.push(nome);
    }
  }
  for (const candidato of candidatos) {
    const livre = nomes.indexOf('');
    if (livre < 0) {
      break;
    }
    nomes[livre] = candidato;
    deClientes = true;
  }
  return { nome1: nomes[0], nome2: nomes[1], deClientes };
}
