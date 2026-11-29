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

  it('campo vazio: sem nível, itens neutros (sem "Cumprido" nem "Falta") e a dica fixa', () => {
    const { raiz, nivel, itens } = montar('');
    expect(nivel()).toBe('');
    expect(itens()).toEqual([
      'Pelo menos 10 caracteres',
      'Pelo menos uma letra minúscula',
      'Letras, não só números e símbolos',
      'Não ser fácil de adivinhar',
    ]);
    expect(raiz.textContent).toContain('Dica: junte três ou mais palavras, como ceu-de-junho-42.');
    expect(raiz.querySelectorAll('.sr-only').length).toBe(0);
  });

  it('Aralu2026! é fraca; o item "fácil de adivinhar" falha com o motivo, em palavra e não só em cor', () => {
    const { raiz, nivel, itens } = montar('Aralu2026!');
    expect(nivel()).toBe('Fraca: ainda não pode ser usada.');
    expect(itens().at(-1)).toContain('Falta: Não ser fácil de adivinhar');
    expect(raiz.textContent).toContain('Palavra comum ou de casamento com números em volta, como aralu2026!.');
    expect(raiz.querySelector('.text-error')).not.toBeNull();
  });

  it('mostra quantos caracteres faltam', () => {
    const { itens } = montar('abcdefg');
    expect(itens()[0]).toContain('Falta: Pelo menos 10 caracteres (faltam 3)');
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
