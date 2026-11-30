import { test, expect } from '@playwright/test';
import { URLS } from '../../playwright.config';

/**
 * Card #98 (SPEC-078): suporte só por e-mail, em suporte@aralu.com.br. Sem WhatsApp, telefone, horário nem prazo.
 * Roda contra a landing estática do ambiente E2E (serviço `landing`, porta 18083).
 */
const SUPORTE = 'suporte@aralu.com.br';
// O endereço de contato que havia antes não existe; montado em partes para não voltar ao repositório.
const ENDERECO_ANTIGO = new RegExp(['contato', 'aralu'].join('@'), 'i');
const PAGINAS = ['/', '/planos', '/crm-para-cerimonialistas', '/gestao-de-eventos', '/termos-de-uso', '/politica-de-privacidade'];

test.use({ baseURL: URLS.landing });

test.describe('landing: atendimento por e-mail', () => {
  test('a página inicial tem a seção #atendimento entre "Por que a Aralu" e o resto, com o link mailto (critério 1)', async ({ page }) => {
    await page.goto('/');
    const secao = page.locator('#atendimento');
    await expect(secao.getByRole('heading', { level: 2, name: 'Quem responde é uma pessoa' })).toBeVisible();
    await expect(secao).toContainText('Mandou uma dúvida para o suporte? Quem lê e responde é uma pessoa da equipe da Aralu.');
    await expect(secao).toContainText('Escreva para');
    await expect(secao).toContainText('Conte o que aconteceu e em qual tela você estava.');
    const link = secao.getByRole('link', { name: SUPORTE });
    await expect(link).toHaveAttribute('href', `mailto:${SUPORTE}`);

    const ordem = await page.evaluate(() => {
      const posicao = (id: string) => {
        const alvo = document.getElementById(id);
        return alvo ? Array.from(document.querySelectorAll('section')).indexOf(alvo as HTMLElement) : -1;
      };
      return { diferenciais: posicao('diferenciais'), atendimento: posicao('atendimento'), perguntas: posicao('perguntas') };
    });
    expect(ordem.diferenciais).toBeGreaterThanOrEqual(0);
    expect(ordem.atendimento).toBe(ordem.diferenciais + 1);
    expect(ordem.perguntas).toBeGreaterThan(ordem.atendimento);
  });

  test('o e-mail é link com alvo de toque de 44px e cabe a 360px sem rolar para o lado (D6)', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto('/');
    const link = page.locator('#atendimento').getByRole('link', { name: SUPORTE });
    await link.scrollIntoViewIfNeeded();
    const caixa = await link.boundingBox();
    expect(caixa!.height).toBeGreaterThanOrEqual(44);
    expect(caixa!.x + caixa!.width).toBeLessThanOrEqual(360);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  });

  test('o rodapé de toda página mostra o e-mail de suporte (critério 3)', async ({ page }) => {
    for (const caminho of PAGINAS) {
      await page.goto(caminho);
      const link = page.locator('footer').getByRole('link', { name: SUPORTE });
      await expect(link, caminho).toHaveAttribute('href', `mailto:${SUPORTE}`);
    }
  });

  test('nenhuma página cita contato@, WhatsApp, telefone de suporte, horário ou dia da semana de atendimento (critério 2)', async ({ page }) => {
    for (const caminho of PAGINAS) {
      await page.goto(caminho);
      const html = await page.content();
      const texto = await page.locator('body').innerText();
      expect(html, `${caminho}: endereço antigo`).not.toMatch(ENDERECO_ANTIGO);
      expect(texto, `${caminho}: canal além do e-mail`).not.toMatch(/whatsapp|telefone de suporte|atendimento por telefone/i);
      expect(texto, `${caminho}: horário ou prazo de resposta do suporte`).not.toMatch(/hor[áa]rio de atendimento|segunda a sexta|dias [úu]teis|respondemos em at[ée]/i);
    }
  });

  test('"Como falo com a Aralu?" aparece em / e /planos e no JSON-LD FAQPage (critério 5); Organization tem contactPoint (critério 6)', async ({ page }) => {
    for (const caminho of ['/', '/planos']) {
      await page.goto(caminho);
      await expect(page.locator('#perguntas')).toContainText('Como falo com a Aralu?');
      await expect(page.locator('#perguntas')).toContainText(`Por e-mail, em ${SUPORTE}. Quem responde é uma pessoa da equipe da Aralu.`);
      const dados = await page.locator('script[type="application/ld+json"]').allInnerTexts();
      const faq = dados.map((d) => JSON.parse(d)).flat().find((d) => d['@type'] === 'FAQPage');
      expect(JSON.stringify(faq), caminho).toContain('Como falo com a Aralu?');
    }

    await page.goto('/');
    const dados = (await page.locator('script[type="application/ld+json"]').allInnerTexts()).map((d) => JSON.parse(d)).flat();
    const organizacao = dados.find((d) => d['@type'] === 'Organization');
    expect(organizacao.contactPoint).toEqual({
      '@type': 'ContactPoint',
      contactType: 'customer support',
      email: SUPORTE,
      availableLanguage: 'Portuguese',
    });
    expect(JSON.stringify(organizacao.contactPoint)).not.toMatch(/hours/i);
  });

  test('termos §9 e §14 e política usam suporte@, com a mesma cláusula (critério 4)', async ({ page }) => {
    await page.goto('/termos-de-uso');
    await expect(page.getByText(`O suporte é feito por e-mail, em ${SUPORTE}.`)).toBeVisible();
    await expect(page.getByText(`Dúvidas sobre estes termos: ${SUPORTE}.`)).toBeVisible();
    await expect(page.getByRole('link', { name: SUPORTE }).first()).toHaveAttribute('href', `mailto:${SUPORTE}`);

    await page.goto('/politica-de-privacidade');
    await expect(page.getByText(`Para exercer esses direitos, escreva para ${SUPORTE}.`)).toBeVisible();
    await expect(page.getByText(`O contato do encarregado pelo tratamento de dados pessoais é ${SUPORTE}.`)).toBeVisible();
  });

  test('verificação de links: todo link interno e toda âncora das páginas resolvem (critério 11)', async ({ page, request }) => {
    const quebrados: string[] = [];
    const idsPorPagina = new Map<string, Set<string>>();
    const links: { origem: string; href: string }[] = [];

    for (const caminho of PAGINAS) {
      await page.goto(caminho);
      idsPorPagina.set(caminho, new Set(await page.evaluate(() => Array.from(document.querySelectorAll('[id]')).map((e) => e.id))));
      const hrefs = await page.evaluate(() => Array.from(document.querySelectorAll('a[href]')).map((a) => a.getAttribute('href') ?? ''));
      for (const href of hrefs) links.push({ origem: caminho, href });
    }

    for (const { origem, href } of links) {
      if (/^(mailto:|tel:|https?:)/.test(href) || href === '') continue;
      const [destino, ancora] = href.startsWith('#') ? [origem, href.slice(1)] : href.split('#');
      const caminho = destino || origem;
      const resposta = await request.get(new URL(caminho, URLS.landing).toString(), { maxRedirects: 0 });
      if (resposta.status() >= 400) quebrados.push(`${origem} → ${href} (${resposta.status()})`);
      if (ancora && idsPorPagina.get(caminho) && !idsPorPagina.get(caminho)!.has(ancora)) quebrados.push(`${origem} → ${href} (âncora)`);
    }
    expect(quebrados).toEqual([]);
  });
});

// Review do qa (#98): nas páginas públicas do APP, o link de suporte no meio do texto também é sublinhado
// (a cor sozinha mede 1,36:1 contra o texto ao redor).
test.describe('app: páginas legais com o link de suporte sublinhado', () => {
  test.use({ baseURL: URLS.app });

  for (const caminho of ['/termos-de-uso', '/politica-de-privacidade']) {
    test(`${caminho}: todo link de suporte no texto é sublinhado`, async ({ page }) => {
      await page.goto(caminho);
      const links = page.locator(`.prosa a[href="mailto:${SUPORTE}"]`);
      await expect(links.first()).toBeVisible();
      const decoracoes = await links.evaluateAll((els) => els.map((el) => getComputedStyle(el).textDecorationLine));
      expect(decoracoes.length).toBeGreaterThan(0);
      for (const d of decoracoes) expect(d).toContain('underline');
    });
  }
});
