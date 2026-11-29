import { avaliarSenha, normalizarSenha } from './avaliar-senha';
import { SENHAS_COMUNS } from './senhas-comuns';

/**
 * Critério 5 da SPEC-076: o frontend dá "fraca" exatamente quando o servidor recusa. As tabelas abaixo são as de
 * `SenhaComumValidadorTests` (backend), caso a caso. Se uma mudar lá, mude aqui.
 */
const EMAIL = 'pessoa@exemplo.com';

describe('avaliarSenha: mesma tabela de casos do backend (SenhaComumValidadorTests)', () => {
  // Recusa_senha_comum_ou_do_dominio: o servidor recusa pela regra de senha comum.
  it.each(['12345678ab', 'aralu2026!', 'Casamento2026', 'senha123!', 'PASSWORD123', '1234567890', 'flamengo@2025', 'cerimônial10'])(
    'recusa a senha comum ou do domínio: %s',
    (senha) => {
      const avaliacao = avaliarSenha(senha, EMAIL);
      expect(avaliacao.itens.facil === 'falta' || avaliacao.itens.letras === 'falta', senha).toBe(true);
      expect(avaliacao.nivel).toBe('fraca');
    },
  );

  // Recusa_senha_igual_ao_email_ou_a_parte_local
  it.each([
    ['maria.souza', 'maria.souza@exemplo.com'],
    ['Maria.Souza@Exemplo.com', 'maria.souza@exemplo.com'],
  ])('recusa a senha igual ao e-mail ou à parte antes do @: %s', (senha, email) => {
    const avaliacao = avaliarSenha(senha, email);
    expect(avaliacao.itens.email).toBe('falta');
    expect(avaliacao.nivel).toBe('fraca');
  });

  // Aceita_senha_boa
  it.each(['ceu-de-junho-42', 'tucano azul na janela', 'aralu-mesa-de-vidro'])('aceita a senha boa: %s', (senha) => {
    const avaliacao = avaliarSenha(senha, EMAIL);
    expect(avaliacao.itens).toEqual({ tamanho: 'ok', minuscula: 'ok', letras: 'ok', email: 'ok', facil: 'ok' });
    expect(avaliacao.nivel).not.toBe('fraca');
  });

  // Avaliar_devolve_o_motivo_de_cada_regra
  it.each([
    ['1234567890', EMAIL, 'maisUsadas'],
    ['password123', EMAIL, 'maisUsadas'],
    ['aralu2026!', EMAIL, 'palavraComNumeros'],
    ['Casamento2026', EMAIL, 'palavraComNumeros'],
    ['2026noivo!', EMAIL, 'palavraComNumeros'],
    ['senha123!', EMAIL, 'palavraComNumeros'],
    ['cerimônial10', EMAIL, 'palavraComNumeros'],
    ['12345678ab', EMAIL, 'sequencia'],
    ['98765432xy', EMAIL, 'sequencia'],
    ['1111111a11', EMAIL, 'sequencia'],
  ] as const)('o motivo de %s é %s', (senha, email, motivo) => {
    const avaliacao = avaliarSenha(senha, email);
    expect(avaliacao.motivoFacil).toBe(motivo);
    expect(avaliacao.itens.facil).toBe('falta');
  });

  it.each([
    ['maria.souza', 'maria.souza@exemplo.com'],
    ['Maria.Souza@Exemplo.com', 'maria.souza@exemplo.com'],
  ])('o motivo de %s é o e-mail (R3b)', (senha, email) => {
    expect(avaliarSenha(senha, email).itens.email).toBe('falta');
  });

  it.each(['!@#$%&*()_+', '8429173650'])('o motivo de %s é a falta de letras (R3c)', (senha) => {
    expect(avaliarSenha(senha, EMAIL).itens.letras).toBe('falta');
  });

  // Avaliar_nao_acha_motivo_na_senha_aceita
  it.each(['ceu-de-junho-42', 'tucano azul na janela', 'aralu-mesa-de-vidro', 'minhacasaazul', 'ABCDEFGHIJK1'])(
    'a regra de senha comum não acha motivo em %s',
    (senha) => {
      const avaliacao = avaliarSenha(senha, EMAIL);
      expect(avaliacao.motivoFacil).toBeNull();
      expect(avaliacao.itens.letras).toBe('ok');
      expect(avaliacao.itens.email).toBe('ok');
    },
  );

  it('campo vazio: tudo neutro e sem nível', () => {
    const avaliacao = avaliarSenha('', EMAIL);
    expect(avaliacao.nivel).toBe('vazia');
    expect(Object.values(avaliacao.itens).every((estado) => estado === 'neutro')).toBe(true);
  });
});

describe('avaliarSenha: fraca exatamente quando o servidor recusa (R1, R2 e R3)', () => {
  // [senha, e-mail, o servidor recusa?] O servidor recusa com menos de 10 caracteres, sem minúscula a-z ou senha comum.
  it.each([
    ['ceu-de-junho-42', EMAIL, false],
    ['tucano azul na janela', EMAIL, false],
    ['aralu-mesa-de-vidro', EMAIL, false],
    ['minhacasaazul', EMAIL, false],
    ['Aralu2026!', EMAIL, true], // R3d
    ['12345678ab', EMAIL, true], // R3e
    ['maria.souza', 'maria.souza@exemplo.com', true], // R3b
    ['abc', EMAIL, true], // R1
    ['abcdefghi', EMAIL, true], // R1: 9 caracteres
    ['ABCDEFGHIJK1', EMAIL, true], // R2: sem minúscula
    ['ÁÉÍÓÚÇÃÕÂÊ-1', EMAIL, true], // R2: o Identity só conta a-z
    ['!@#$%&*()_+', EMAIL, true], // R2 e R3c
  ] as const)('%s (e-mail %s): servidor recusa = %s', (senha, email, recusa) => {
    expect(avaliarSenha(senha, email).nivel === 'fraca', senha).toBe(recusa);
  });

  it('toda a lista de senhas comuns que tem 10 caracteres ou mais e minúscula é fraca', () => {
    const longas = SENHAS_COMUNS.filter((item) => item.length >= 10 && /[a-z]/.test(item));
    expect(longas.length).toBeGreaterThan(0);
    for (const item of longas) {
      expect(avaliarSenha(item, EMAIL).nivel, item).toBe('fraca');
    }
  });

  it('a lista casa com a senha sem acento e em maiúsculas', () => {
    const exemplo = SENHAS_COMUNS.find((item) => item.length >= 10 && /[a-z]/.test(item)) ?? 'qwertyuiop';
    expect(avaliarSenha(exemplo.toUpperCase(), EMAIL).itens.facil).toBe('falta');
  });
});

describe('avaliarSenha: níveis (SPEC-076 §5.2)', () => {
  it.each([
    ['Aralu2026!', 'fraca'],
    ['aralu2026!', 'fraca'],
    ['12345678ab', 'fraca'],
    ['minhacasaazul', 'media'],
    ['ceu-de-junho-42', 'forte'], // 15 caracteres, mas 3 tipos (minúscula, número, símbolo) e mais de 12
    ['tucano azul na janela', 'forte'], // 16 ou mais
    ['umadasminhasfavoritas', 'forte'], // 21 caracteres
    ['abcdefghijkl', 'media'], // 12, só 1 tipo
    ['Tucanoazul12', 'forte'], // 12 com 3 tipos
    ['Tucanoazulx', 'media'], // 11 com 2 tipos
  ] as const)('%s é %s', (senha, nivel) => {
    expect(avaliarSenha(senha, EMAIL).nivel).toBe(nivel);
  });

  it('conta quantos caracteres faltam para 10', () => {
    expect(avaliarSenha('abcdefg', EMAIL).faltam).toBe(3);
    expect(avaliarSenha('abcdefghij', EMAIL).faltam).toBe(0);
  });

  it('sem e-mail conhecido, a senha igual à parte antes do @ não é barrada pelo item do e-mail', () => {
    expect(avaliarSenha('maria.souza', null).itens.email).toBe('ok');
  });
});

describe('normalizarSenha', () => {
  it('minúsculas e sem acento, como o servidor', () => {
    expect(normalizarSenha('Cerimônial')).toBe('cerimonial');
    expect(normalizarSenha('AÇÃO')).toBe('acao');
  });
});
