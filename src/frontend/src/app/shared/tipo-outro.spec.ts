import { FormControl } from '@angular/forms';
import { TIPOS, textoDoTipo } from '../core/negocio.client';
import { camposDoTipo } from './campos-por-tipo';
import { MENSAGEM_TIPO_CONTROLE, MENSAGEM_TIPO_LONGO, MENSAGEM_TIPO_VAZIO, tipoOutroValido, validarTipoOutro } from './tipo-outro';

describe('tipo "Outro" com nome livre (SPEC-072)', () => {
  it('"Outro" é a última opção da lista de tipos', () => {
    expect(TIPOS.at(-1)).toEqual({ valor: 'Outro', rotulo: 'Outro' });
    expect(TIPOS.map((item) => item.valor)).toEqual(['Casamento', 'QuinzeAnos', 'Aniversario', 'Corporativo', 'Formatura', 'Outro']);
  });

  describe('texto do tipo (§5.1.3)', () => {
    it('tipo comum usa o rótulo, não o valor cru (critério 8: "15 anos", não "QuinzeAnos")', () => {
      expect(textoDoTipo('QuinzeAnos')).toBe('15 anos');
      expect(textoDoTipo('Aniversario')).toBe('Aniversário');
      expect(textoDoTipo('Casamento')).toBe('Casamento');
    });

    it('tipo comum ignora o nome livre que vier junto', () => {
      expect(textoDoTipo('Casamento', 'Bodas de prata')).toBe('Casamento');
    });

    it('"Outro" usa o nome livre, sem os espaços das pontas', () => {
      expect(textoDoTipo('Outro', '  Bodas de prata ')).toBe('Bodas de prata');
    });

    it('"Outro" sem nome livre (dado antigo) mostra "Outro"', () => {
      expect(textoDoTipo('Outro', null)).toBe('Outro');
      expect(textoDoTipo('Outro', '   ')).toBe('Outro');
      expect(textoDoTipo('Outro')).toBe('Outro');
    });

    it('sem tipo, vazio; tipo desconhecido volta como veio', () => {
      expect(textoDoTipo(null)).toBe('');
      expect(textoDoTipo('')).toBe('');
      expect(textoDoTipo('Qualquer')).toBe('Qualquer');
    });
  });

  describe('campos padrão do "Outro" (§5.3, critério 4)', () => {
    it('um local só, sem padrinhos e damas, com rótulos neutros', () => {
      const campos = camposDoTipo('Outro');
      expect(campos.doisLocais).toBe(false);
      expect(campos.padrinhosEDamas).toBe(false);
      expect(campos.rotuloNome).toBe('Nome do evento');
      expect(campos.rotuloLocal).toBe('Local do evento');
      expect(campos.rotuloInicio).toBe('Início do evento');
    });

    it('é diferente de "tipo não escolhido", que mostra tudo', () => {
      expect(camposDoTipo(null).doisLocais).toBe(true);
      expect(camposDoTipo('Outro').doisLocais).toBe(false);
    });
  });

  describe('validação do nome livre (§5.2)', () => {
    it('vazio ou só espaços: "Informe o tipo do evento."', () => {
      expect(validarTipoOutro('')).toBe(MENSAGEM_TIPO_VAZIO);
      expect(validarTipoOutro('   ')).toBe(MENSAGEM_TIPO_VAZIO);
      expect(validarTipoOutro(null)).toBe(MENSAGEM_TIPO_VAZIO);
    });

    it('40 caracteres vale; 41 não (critério 3)', () => {
      expect(validarTipoOutro('a'.repeat(40))).toBeNull();
      expect(validarTipoOutro('a'.repeat(41))).toBe(MENSAGEM_TIPO_LONGO);
    });

    it('os 40 contam depois de tirar os espaços das pontas', () => {
      expect(validarTipoOutro(`  ${'a'.repeat(40)}  `)).toBeNull();
    });

    it('quebra de linha ou tab: uma linha só', () => {
      expect(validarTipoOutro('Bodas\nde prata')).toBe(MENSAGEM_TIPO_CONTROLE);
      expect(validarTipoOutro('Bodas\tde prata')).toBe(MENSAGEM_TIPO_CONTROLE);
    });

    it('pode repetir o nome de um tipo existente e ter acento e pontuação', () => {
      expect(validarTipoOutro('Casamento')).toBeNull();
      expect(validarTipoOutro('Chá revelação (2ª edição)')).toBeNull();
    });

    it('o validador de campo leva a mensagem no erro', () => {
      expect(tipoOutroValido(new FormControl(''))).toEqual({ tipoOutro: MENSAGEM_TIPO_VAZIO });
      expect(tipoOutroValido(new FormControl('Bodas de prata'))).toBeNull();
    });
  });
});
