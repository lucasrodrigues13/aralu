import { TestBed } from '@angular/core/testing';
import { ForcaSenha } from './forca-senha';

describe('ForcaSenha (SPEC-076 D1)', () => {
  function montar(senha: string, email: string | null = null) {
    const fixture = TestBed.createComponent(ForcaSenha);
    fixture.componentRef.setInput('senha', senha);
    fixture.componentRef.setInput('email', email);
    fixture.detectChanges();
    const raiz = fixture.nativeElement as HTMLElement;
    return {
      fixture,
      raiz,
      nivel: () => raiz.querySelector('[aria-live="polite"]')?.textContent?.trim() ?? '',
      // O nome do ícone (ligadura da fonte) é aria-hidden: sai do texto para conferir só o que o leitor de tela lê.
      itens: () =>
        Array.from(raiz.querySelectorAll('li')).map((li) =>
          (li.textContent ?? '').replace(/(radio_button_unchecked|check_circle|cancel)/g, '').replace(/\s+/g, ' ').trim(),
        ),
    };
  }

  it('campo vazio: sem nível e a lista "Regras da senha" neutra (sem "Cumprido" nem "Falta")', () => {
    const { raiz, nivel, itens } = montar('');
    expect(nivel()).toBe('');
    expect(raiz.textContent).toContain('Regras da senha');
    expect(itens()).toEqual([
      'Mínimo de 10 caracteres',
      'Uma letra minúscula',
      'Letras, não só números e símbolos',
      'Não ser fácil de adivinhar',
    ]);
    expect(raiz.querySelectorAll('.sr-only').length).toBe(0);
  });

  it('não há dica nem exemplo de senha em lugar nenhum (decisão do dono)', () => {
    for (const senha of ['', 'abcdefg', 'Aralu2026!', '12345678ab', 'minhacasaazul', 'ceu-de-junho-42']) {
      const texto = montar(senha, 'maria@exemplo.com').raiz.textContent ?? '';
      expect(texto, senha).not.toMatch(/dica|ceu-de-junho|junte|como aralu2026|como 12345678ab|exemplo/i);
    }
  });

  it('a lista é nomeada "Regras da senha" para o leitor de tela', () => {
    const { raiz } = montar('');
    const lista = raiz.querySelector('ul') as HTMLElement;
    const titulo = raiz.querySelector('#' + lista.getAttribute('aria-labelledby')) as HTMLElement;
    expect(titulo.textContent?.trim()).toBe('Regras da senha');
  });

  it('Aralu2026! é fraca; "Não ser fácil de adivinhar" falha sem ✓, só com o nome da regra, em palavra e não só em cor', () => {
    const { raiz, nivel, itens } = montar('Aralu2026!');
    expect(nivel()).toBe('Fraca: ainda não pode ser usada.');
    expect(itens().at(-1)).toBe('Falta: Não ser fácil de adivinhar');
    const facil = Array.from(raiz.querySelectorAll('li')).at(-1) as HTMLElement;
    expect(facil.textContent).not.toContain('check_circle');
    expect(facil.querySelectorAll('p')).toHaveLength(0);
    expect(raiz.querySelector('.text-error')).not.toBeNull();
  });

  it('regra cumprida diz "Cumprido:" e leva ✓ (ícone de marcado)', () => {
    const { raiz, itens } = montar('minhacasaazul');
    expect(itens()[0]).toBe('Cumprido: Mínimo de 10 caracteres');
    expect(itens()[1]).toBe('Cumprido: Uma letra minúscula');
    expect(raiz.querySelectorAll('li mat-icon.text-success').length).toBeGreaterThanOrEqual(3);
  });

  it('só lista regras que o servidor aplica: nada de caractere especial, maiúscula ou número obrigatórios', () => {
    const texto = (montar('abc', 'a@b.com').raiz.textContent ?? '').toLowerCase();
    expect(texto).not.toMatch(/especial|maiúscula|maiuscula|número obrigatório|um número/);
  });

  it('mostra quantos caracteres faltam', () => {
    const { itens } = montar('abcdefg');
    expect(itens()[0]).toContain('Falta: Mínimo de 10 caracteres (faltam 3)');
  });

  it('minhacasaazul é média e ceu-de-junho-42 é forte', () => {
    expect(montar('minhacasaazul').nivel()).toBe('Média: pode ser usada.');
    expect(montar('ceu-de-junho-42').nivel()).toBe('Forte.');
  });

  it('média e forte marcam todos os itens como cumpridos', () => {
    const { itens } = montar('ceu-de-junho-42');
    expect(itens().every((texto) => texto.includes('Cumprido:'))).toBe(true);
  });

  it('o item do e-mail só aparece quando a tela conhece o e-mail', () => {
    expect(montar('maria.souza').itens().some((texto) => texto.includes('Diferente do seu e-mail'))).toBe(false);
    const comEmail = montar('maria.souza', 'maria.souza@exemplo.com');
    expect(comEmail.itens().some((texto) => texto.includes('Falta: Diferente do seu e-mail'))).toBe(true);
    expect(comEmail.nivel()).toBe('Fraca: ainda não pode ser usada.');
  });

  it('o nível é uma região viva que só muda quando o nível muda (não a cada tecla)', () => {
    const { fixture, raiz, nivel } = montar('minhacasaazul');
    const regiao = raiz.querySelector('[aria-live="polite"]') as HTMLElement;
    const noDeTexto = regiao.firstChild;
    expect(raiz.querySelectorAll('[aria-live]').length).toBe(1);

    fixture.componentRef.setInput('senha', 'minhacasaazulb');
    fixture.detectChanges();
    // Mesmo nível (média): o mesmo nó de texto, sem nova leitura.
    expect(regiao.firstChild).toBe(noDeTexto);
    expect(nivel()).toBe('Média: pode ser usada.');

    fixture.componentRef.setInput('senha', 'ceu-de-junho-42');
    fixture.detectChanges();
    expect(nivel()).toBe('Forte.');
  });

  it('a barra e os ícones decorativos ficam escondidos do leitor de tela', () => {
    const { raiz } = montar('Aralu2026!');
    expect(raiz.querySelector('.grid-cols-3')?.getAttribute('aria-hidden')).toBe('true');
    for (const icone of Array.from(raiz.querySelectorAll('mat-icon'))) {
      expect(icone.getAttribute('aria-hidden')).toBe('true');
    }
  });

  it('o container leva o id que o campo usa em aria-describedby', () => {
    expect(montar('').raiz.querySelector('#forca-senha-legenda')).not.toBeNull();
  });
});
