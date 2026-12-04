import { test, expect, type Page } from '@playwright/test';
import { Api, SENHA_PADRAO } from '../../support/api';
import { convidarAssistente, criarGrupo } from '../../support/cenario';
import { email, unico } from '../../support/dados';
import { entrarPelaTela, vigiarErros } from '../../support/tela';

/**
 * Card #90 (SPEC-075): com Cliente entre os responsáveis (da tarefa ou de um item), a visibilidade não pode ser
 * "Só eu". A tela troca para "Cliente" à vista, trava "Só eu" e o formulário cria a tarefa em poucos cliques.
 */
test.describe('tarefas: visibilidade com Cliente responsável e criação rápida', () => {
  test.describe.configure({ mode: 'serial' });

  const donoEmail = email('dono-tarefa');
  const outroEmail = email('outro-tarefa');
  let dono: Api;
  let outro: Api;
  let eventoId = '';
  let eventoConcluidoId = '';
  let eventoOutraContaId = '';
  const nomeEvento = unico('Casamento Tarefas');
  const nomeConcluido = unico('Evento Concluido');
  const nomeOutraConta = unico('Evento Alheio');

  const evento = (api: Api, nome: string, data: string) =>
    api.ok<{ id: string }>('POST', '/api/v1/eventos', { tipo: 'Aniversario', primeiroNome: nome, data, hora: '19:00:00', recepcao: { nome: 'Salão' } });

  /** Hoje em Brasília + n dias (`yyyy-MM-dd`), como a tela calcula. */
  const brasilia = (dias: number) => {
    const hoje = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());
    const [a, m, d] = hoje.split('-').map(Number);
    return new Date(Date.UTC(a, m - 1, d + dias)).toISOString().slice(0, 10);
  };

  /** O select de Visibilidade (o nome acessível dele é o valor escolhido). */
  const visibilidade = (dialogo: ReturnType<Page['locator']>) => dialogo.locator('.campo').filter({ hasText: 'Visibilidade' }).getByRole('combobox');
  const tarefasDe = (id: string) => dono.ok<any[]>('GET', `/api/v1/eventos/${id}/tarefas`);
  const modal = (page: Page) => page.locator('mat-dialog-container').filter({ hasText: /Nova tarefa|Editar tarefa/ });
  const abrirResumo = async (page: Page, id = eventoId) => {
    await page.goto(`/eventos/${id}`);
    await page.getByRole('button', { name: 'Nova tarefa' }).click();
    return modal(page);
  };

  test.beforeAll(async () => {
    dono = await Api.novoDono(donoEmail);
    outro = await Api.novoDono(outroEmail);
    eventoId = (await evento(dono, nomeEvento, '2030-06-20')).id;
    eventoConcluidoId = (await evento(dono, nomeConcluido, '2030-07-20')).id;
    await dono.ok('POST', `/api/v1/eventos/${eventoConcluidoId}/concluir`, {});
    eventoOutraContaId = (await evento(outro, nomeOutraConta, '2030-08-20')).id;
  });

  test('modal abre com o foco no Título; Amanhã + Cliente grava a data de Brasília, Cliente e visibilidade Cliente', async ({ page }) => {
    const erros = vigiarErros(page);
    await entrarPelaTela(page, donoEmail, SENHA_PADRAO);
    const dialogo = await abrirResumo(page);

    await expect(dialogo.getByLabel('Título', { exact: true })).toBeFocused();
    // Sem assistente ativa na conta, não há botão "Assistentes", e nenhum botão é "Equipe" (critério 13).
    const responsavel = dialogo.getByRole('listbox', { name: 'Responsável' });
    await expect(responsavel.getByRole('option', { name: 'Assistentes' })).toHaveCount(0);
    await expect(responsavel.getByRole('option', { name: /Equipe/ })).toHaveCount(0);
    await expect(responsavel.getByRole('option', { name: 'Eu', exact: true })).toHaveAttribute('aria-selected', 'true');

    const titulo = unico('Enviar briefing');
    await dialogo.getByLabel('Título', { exact: true }).fill(titulo);
    await dialogo.getByRole('listbox', { name: 'Prazo' }).getByRole('option', { name: 'Amanhã' }).click();
    await expect(dialogo.getByText(/^Vence amanhã, /)).toBeVisible();
    await responsavel.getByRole('option', { name: 'Cliente', exact: true }).click();

    // Critério 8: a visibilidade troca à vista, com o motivo, e "Só eu" fica indisponível.
    await expect(visibilidade(dialogo)).toContainText('Cliente');
    await expect(dialogo.getByText('Trocamos para Cliente: com Cliente entre os responsáveis, não dá para usar Só eu.')).toBeVisible();
    await visibilidade(dialogo).click();
    await expect(page.getByRole('option', { name: 'Só eu' })).toHaveAttribute('aria-disabled', 'true');
    await page.keyboard.press('Escape');

    await dialogo.getByRole('button', { name: 'Criar tarefa' }).click();
    await expect(page.locator('.aralu-toast')).toContainText('Tarefa criada.');

    const criada = (await tarefasDe(eventoId)).find((t) => t.titulo === titulo);
    expect(criada.prazo.slice(0, 10)).toBe(brasilia(1));
    expect(criada.responsaveis.map((r: any) => r.papel)).toEqual(['Cliente']);
    expect(criada.visibilidade).toBe('Cliente');
    await erros.conferir();
  });

  test('tirar a Cliente libera "Só eu" e apaga a dica, mas a visibilidade continua Cliente', async ({ page }) => {
    await entrarPelaTela(page, donoEmail, SENHA_PADRAO);
    const dialogo = await abrirResumo(page);
    const responsavel = dialogo.getByRole('listbox', { name: 'Responsável' });

    await responsavel.getByRole('option', { name: 'Eu e cliente' }).click();
    await expect(dialogo.getByText('Trocamos para Cliente: com Cliente entre os responsáveis, não dá para usar Só eu.')).toBeVisible();
    await responsavel.getByRole('option', { name: 'Eu', exact: true }).click();

    await expect(dialogo.getByText(/não dá para usar Só eu/)).toHaveCount(0);
    await expect(visibilidade(dialogo)).toContainText('Cliente');
    await visibilidade(dialogo).click();
    await expect(page.getByRole('option', { name: 'Só eu' })).not.toHaveAttribute('aria-disabled', 'true');
  });

  test('Compartilhada escolhida à mão com Cliente responsável continua valendo', async ({ page }) => {
    await entrarPelaTela(page, donoEmail, SENHA_PADRAO);
    const dialogo = await abrirResumo(page);
    await dialogo.getByRole('listbox', { name: 'Responsável' }).getByRole('option', { name: 'Cliente', exact: true }).click();
    await visibilidade(dialogo).click();
    await page.getByRole('option', { name: 'Compartilhada' }).click();
    await expect(visibilidade(dialogo)).toContainText('Compartilhada');
    await expect(dialogo.getByText('Com Cliente entre os responsáveis, não dá para usar Só eu.')).toBeVisible();
  });

  test('Cliente como responsável de um item da checklist também troca a visibilidade', async ({ page }) => {
    const erros = vigiarErros(page);
    await entrarPelaTela(page, donoEmail, SENHA_PADRAO);
    const dialogo = await abrirResumo(page);
    await expect(visibilidade(dialogo)).toContainText('Só eu');

    await dialogo.getByRole('button', { name: 'Adicionar item' }).click();
    await dialogo.getByLabel('Item 1', { exact: true }).fill('Assinar o contrato');
    await dialogo.locator('.item-lista').getByRole('combobox').last().click();
    await page.locator('mat-option').filter({ hasText: /^Cliente$/ }).click();

    await expect(visibilidade(dialogo)).toContainText('Cliente');
    await expect(dialogo.getByText('Trocamos para Cliente: com Cliente entre os responsáveis, não dá para usar Só eu.')).toBeVisible();

    const titulo = unico('Contrato do casal');
    await dialogo.getByLabel('Título', { exact: true }).fill(titulo);
    await dialogo.getByRole('button', { name: 'Criar tarefa' }).click();
    await expect(page.locator('.aralu-toast')).toContainText('Tarefa criada.');
    expect((await tarefasDe(eventoId)).find((t) => t.titulo === titulo).visibilidade).toBe('Cliente');
    await erros.conferir();
  });

  test('o servidor recusa Cliente + "Só eu" (tela antiga): a mensagem dele aparece e o modal continua aberto', async ({ page }) => {
    const mensagem = 'Com Cliente entre os responsáveis da tarefa ou de um item, a visibilidade precisa ser Cliente ou Compartilhada.';
    await page.route(`**/api/v1/eventos/${eventoId}/tarefas`, (rota) =>
      rota.request().method() === 'POST'
        ? rota.fulfill({ status: 400, contentType: 'application/json', body: JSON.stringify({ code: 'validacao', message: mensagem }) })
        : rota.fallback());
    await entrarPelaTela(page, donoEmail, SENHA_PADRAO);
    const dialogo = await abrirResumo(page);
    await dialogo.getByLabel('Título', { exact: true }).fill('Será recusada');
    await dialogo.getByRole('button', { name: 'Criar tarefa' }).click();
    await expect(page.locator('.aralu-toast')).toContainText(mensagem);
    await expect(dialogo).toBeVisible();
  });

  test('editar tarefa com duas assistentes pelo nome abre em Escolher, com as duas marcadas; salvar mantém as duas', async ({ page }) => {
    const erros = vigiarErros(page);
    const grupo = await criarGrupo(dono, 'Operação tarefas', { Eventos: 'Editar', Tarefas: 'Editar' });
    const ana = await convidarAssistente(dono, grupo.id, 'tarefa-ana');
    const bia = await convidarAssistente(dono, grupo.id, 'tarefa-bia');
    const titulo = unico('Tarefa das duas');
    await dono.ok('POST', `/api/v1/eventos/${eventoId}/tarefas`, {
      titulo,
      visibilidade: 'Compartilhada',
      responsaveis: [{ papel: 'Assistente', referenciaId: ana.membroId }, { papel: 'Assistente', referenciaId: bia.membroId }],
      checklist: [],
    });

    await entrarPelaTela(page, donoEmail, SENHA_PADRAO);
    await page.goto(`/eventos/${eventoId}`);
    await page.getByText(titulo).first().click();
    // O título abre o detalhe da tarefa; o "Editar" é o do modal, não os da lista por trás.
    await page.getByRole('dialog').getByRole('button', { name: 'Editar' }).click();
    const dialogo = modal(page);
    const responsavel = dialogo.getByRole('listbox', { name: 'Responsável' });
    await expect(responsavel.getByRole('option', { name: 'Assistentes' })).toBeVisible();
    await expect(responsavel.getByRole('option', { name: 'Escolher' })).toHaveAttribute('aria-selected', 'true');
    await expect(dialogo.locator('mat-select[formcontrolname="responsaveis"]')).toBeVisible();

    await dialogo.getByRole('button', { name: 'Salvar tarefa' }).click();
    await expect(page.locator('.aralu-toast')).toContainText('Tarefa atualizada.');
    const salva = (await tarefasDe(eventoId)).find((t) => t.titulo === titulo);
    expect(salva.responsaveis.map((r: any) => r.referenciaId).sort()).toEqual([ana.membroId, bia.membroId].sort());

    // Critério 12: a assistente que toca em "Eu" grava ela mesma; "Dona da conta" grava Organizer.
    await entrarPelaTela(page, ana.email, SENHA_PADRAO);
    const dialogoAna = await abrirResumo(page);
    const respAna = dialogoAna.getByRole('listbox', { name: 'Responsável' });
    await expect(respAna.getByRole('option', { name: 'Dona da conta' })).toBeVisible();
    const tituloAna = unico('Tarefa da Ana');
    await dialogoAna.getByLabel('Título', { exact: true }).fill(tituloAna);
    await respAna.getByRole('option', { name: 'Eu', exact: true }).click();
    await dialogoAna.getByRole('button', { name: 'Criar tarefa' }).click();
    await expect(page.locator('.aralu-toast')).toContainText('Tarefa criada.');
    const daAna = (await tarefasDe(eventoId)).find((t) => t.titulo === tituloAna);
    expect(daAna.responsaveis.map((r: any) => `${r.papel}:${r.referenciaId}`)).toEqual([`Assistente:${ana.membroId}`]);
    await erros.conferir();
  });

  test('/tarefas: "Nova tarefa" no cabeçalho pede o Evento; só aparecem eventos em andamento da própria conta', async ({ page }) => {
    const erros = vigiarErros(page);
    await entrarPelaTela(page, donoEmail, SENHA_PADRAO);
    await page.goto('/tarefas');
    // A barra de ações não é um toolbar (o teclado não navega por setas nela): sem role nem aria-label.
    await expect(page.locator('.barra-lista')).toHaveCount(1);
    await expect(page.locator('.barra-lista[role], .barra-lista[aria-label], [role="toolbar"]')).toHaveCount(0);
    await page.getByRole('button', { name: 'Nova tarefa' }).click();
    const dialogo = modal(page);
    await expect(dialogo.getByLabel('Evento', { exact: true })).toBeFocused();
    await expect(dialogo.getByRole('option', { name: 'Relativo ao evento' })).toBeDisabled();
    await expect(dialogo.getByText('Escolha o evento para usar o prazo relativo.')).toBeVisible();

    await dialogo.getByLabel('Título', { exact: true }).fill('Sem evento');
    await dialogo.getByRole('button', { name: 'Criar tarefa' }).click();
    await expect(dialogo.getByText('Escolha o evento.')).toBeVisible();

    await dialogo.getByLabel('Evento', { exact: true }).fill('Casamento Tarefas');
    await expect(page.getByRole('option', { name: new RegExp(nomeEvento) })).toBeVisible();
    await dialogo.getByLabel('Evento', { exact: true }).fill(nomeConcluido);
    await expect(page.getByText('Nenhum evento encontrado')).toBeVisible();
    await dialogo.getByLabel('Evento', { exact: true }).fill(nomeOutraConta);
    await expect(page.getByText('Nenhum evento encontrado')).toBeVisible();

    await dialogo.getByLabel('Evento', { exact: true }).fill(nomeEvento);
    await page.getByRole('option', { name: new RegExp(nomeEvento) }).click();
    await expect(dialogo.getByRole('option', { name: 'Relativo ao evento' })).toBeEnabled();
    const titulo = unico('Criada em /tarefas');
    await dialogo.getByLabel('Título', { exact: true }).fill(titulo);
    await dialogo.getByRole('button', { name: 'Criar tarefa' }).click();
    await expect(page.locator('.toast-sucesso')).toContainText('Tarefa criada.');
    expect((await tarefasDe(eventoId)).some((t) => t.titulo === titulo)).toBe(true);
    await expect(page.getByText(titulo)).toBeVisible();
    await erros.conferir();
  });

  test('/tarefas: com o filtro Evento preenchido, o modal já vem com ele e o foco vai para o Título', async ({ page }) => {
    await entrarPelaTela(page, donoEmail, SENHA_PADRAO);
    await page.goto('/tarefas');
    await expect(page.getByText('Enviar briefing').first()).toBeVisible();
    // Os filtros de /tarefas ficam recolhidos: abre antes de escolher o evento.
    await page.getByRole('button', { name: /^Filtros/ }).click();
    await page.locator('.campo').filter({ hasText: 'Evento' }).first().getByRole('combobox').click();
    await page.getByRole('option', { name: nomeEvento }).click();
    await page.getByRole('button', { name: 'Nova tarefa' }).click();
    const dialogo = modal(page);
    await expect(dialogo.getByLabel('Evento', { exact: true })).toHaveValue(nomeEvento);
    await expect(dialogo.getByLabel('Título', { exact: true })).toBeFocused();
  });

  test('Resumo: rolar a lista mantém "Nova tarefa" visível; evento concluído não tem o botão', async ({ page }) => {
    for (let i = 0; i < 25; i++) {
      await dono.ok('POST', `/api/v1/eventos/${eventoId}/tarefas`, { titulo: `Tarefa em lote ${i}`, visibilidade: 'SoEu', responsaveis: [{ papel: 'Organizer' }], checklist: [] });
    }
    await entrarPelaTela(page, donoEmail, SENHA_PADRAO);
    await page.goto(`/eventos/${eventoId}`);
    const botao = page.getByRole('button', { name: 'Nova tarefa' });
    await expect(page.locator('.barra-lista[role], .barra-lista[aria-label], [role="toolbar"]')).toHaveCount(0);
    // O cartão de tarefas fica abaixo do resumo: rola até ele e depois pela lista.
    await page.getByText('Tarefa em lote 24').scrollIntoViewIfNeeded();
    await page.mouse.wheel(0, 600);
    await page.waitForTimeout(400);
    await expect(botao).toBeInViewport();

    await page.goto(`/eventos/${eventoConcluidoId}`);
    await expect(page.getByText('Tarefas do evento')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Nova tarefa' })).toHaveCount(0);
  });

  test('modelo de evento: só papéis, prazo sem data exata, e Cliente também troca a visibilidade', async ({ page }) => {
    const erros = vigiarErros(page);
    const modeloCriado = await dono.ok<{ id: string }>('POST', '/api/v1/modelos', { nome: unico('Modelo tarefas'), tipo: 'Casamento' });
    await entrarPelaTela(page, donoEmail, SENHA_PADRAO);
    await page.goto(`/modelos-evento/${modeloCriado.id}`);
    await page.getByRole('button', { name: 'Nova tarefa' }).first().click();
    const dialogo = modal(page);

    const prazo = dialogo.getByRole('listbox', { name: 'Prazo' });
    await expect(prazo.getByRole('option')).toHaveText(['Sem prazo', 'Relativo ao evento']);
    const responsavel = dialogo.getByRole('listbox', { name: 'Responsável' });
    await expect(responsavel.getByRole('option')).toHaveText(['Organizador', 'Cliente', 'Organizador e cliente', 'Assistentes']);
    await expect(responsavel.getByRole('option', { name: 'Organizador', exact: true })).toHaveAttribute('aria-selected', 'true');

    await responsavel.getByRole('option', { name: 'Cliente', exact: true }).click();
    await expect(visibilidade(dialogo)).toContainText('Cliente');
    await expect(dialogo.getByText('Trocamos para Cliente: com Cliente entre os responsáveis, não dá para usar Só eu.')).toBeVisible();
    await expect(dialogo.getByRole('button', { name: 'Aplicar' })).toBeVisible();
    await erros.conferir();
  });

  test('celular: Nova tarefa fica na barra, e Aplicar modelo e Adicionar em massa vão para "Mais ações" @celular', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'celular', 'só no projeto celular');
    await entrarPelaTela(page, donoEmail, SENHA_PADRAO);
    await page.goto(`/eventos/${eventoId}`);
    await expect(page.getByRole('button', { name: 'Nova tarefa' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Aplicar modelo' })).toHaveCount(0);
    await page.getByRole('button', { name: 'Mais ações' }).click();
    await expect(page.getByRole('menuitem', { name: /Aplicar modelo/ })).toBeVisible();
    await expect(page.getByRole('menuitem', { name: /Adicionar em massa/ })).toBeVisible();
  });
});
