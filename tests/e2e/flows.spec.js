/* The flows a table relies on during a match. Each runs on desktop and on a portrait phone. */
import {
  test, expect, mockScryfall, panel, lifeInput, cardOnTable, toast, openAddCard, closeSheetIfOpen, openNewGame,
} from './fixtures.js';

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await expect(lifeInput(page, 'Jogador 1')).toHaveValue('20');
});

test('track life, survive a reload and undo one player', async ({ page }) => {
  await page.getByRole('button', { name: 'Tirar 5 de vida de Jogador 1' }).click();
  await page.getByRole('button', { name: 'Tirar 1 de vida de Jogador 1' }).click();
  await expect(lifeInput(page, 'Jogador 1')).toHaveValue('14');
  await expect(toast(page)).toContainText('Vida: -6 (total 14)');

  await lifeInput(page, 'Jogador 2').fill('33');
  await lifeInput(page, 'Jogador 2').press('Enter');
  await expect(lifeInput(page, 'Jogador 2')).toHaveValue('33');

  await page.reload();
  await expect(lifeInput(page, 'Jogador 1')).toHaveValue('14');
  await expect(lifeInput(page, 'Jogador 2')).toHaveValue('33');

  await page.getByRole('button', { name: 'Desfazer a última jogada de Jogador 1' }).click();
  await expect(lifeInput(page, 'Jogador 1')).toHaveValue('20');
  await expect(lifeInput(page, 'Jogador 2')).toHaveValue('33');
});

test('add a card from Scryfall and track its counters', async ({ page }) => {
  await mockScryfall(page, [{
    name: 'Grizzly Bears', type_line: 'Creature — Bear', layout: 'normal', power: '2', toughness: '2',
    image_uris: { small: 'https://cards.scryfall.io/small/bears.jpg', normal: 'https://cards.scryfall.io/normal/bears.jpg' },
  }]);

  await openAddCard(page, 'Jogador 2');
  await page.getByLabel('Nome da carta').first().fill('grizzly');
  await page.getByRole('button', { name: 'Grizzly Bears · 2/2' }).click();
  await page.getByRole('button', { name: 'Adicionar à mesa' }).click();
  await closeSheetIfOpen(page);

  const bears = cardOnTable(page, 'Grizzly Bears');
  await expect(panel(page, 'Jogador 2').locator('.card')).toHaveCount(1);
  await expect(bears.locator('.pt-display')).toContainText('2/2');

  await bears.getByRole('button', { name: 'Adicionar marcador +1/+1' }).click();
  await bears.getByRole('button', { name: 'Adicionar marcador +1/+1' }).click();
  await expect(bears.getByLabel('+1/+1: 2', { exact: true })).toBeVisible();
  await expect(bears.locator('.pt-display')).toContainText('4/4');

  await page.reload();
  await expect(cardOnTable(page, 'Grizzly Bears').locator('.pt-display')).toContainText('4/4');
});

test('without internet, add a card manually; remove it and undo', async ({ page }) => {
  await openAddCard(page, 'Jogador 2');
  await page.getByLabel('Nome da carta').first().fill('jace');
  await page.getByLabel('Nome da carta').first().press('Enter');
  await expect(page.getByText('Não foi possível consultar o Scryfall')).toBeVisible();

  await page.getByRole('button', { name: 'Cadastrar manualmente' }).click();
  const form = page.locator('#paneManual');
  await form.getByLabel('Nome da carta').fill('Meu Dragão');
  await form.getByPlaceholder('Poder (ex.: 2)').fill('5');
  await form.getByPlaceholder('Resistência (ex.: 2)').fill('5');
  await form.getByRole('button', { name: 'Adicionar à mesa' }).click();
  await closeSheetIfOpen(page);

  const dragon = cardOnTable(page, 'Meu Dragão');
  await expect(dragon.locator('.pt-display')).toContainText('5/5');

  await dragon.getByRole('button', { name: 'Remover Meu Dragão da mesa' }).click();
  await expect(dragon).toHaveCount(0);
  await expect(toast(page)).toContainText('Meu Dragão saiu da mesa.');
  await toast(page).getByRole('button', { name: 'Desfazer' }).click();
  await expect(cardOnTable(page, 'Meu Dragão')).toHaveCount(1);
});

test('reset the table for a new match with 40 life, then undo it', async ({ page }) => {
  await page.getByRole('button', { name: 'Tirar 5 de vida de Jogador 1' }).click();
  await expect(cardOnTable(page, 'Dragão Vermelho')).toHaveCount(1);

  await openNewGame(page);
  await page.getByRole('button', { name: '40', exact: true }).click();
  await page.getByRole('button', { name: 'Resetar mesa (manter jogadores)' }).click();

  await expect(lifeInput(page, 'Jogador 1')).toHaveValue('40');
  await expect(lifeInput(page, 'Jogador 2')).toHaveValue('40');
  await expect(page.locator('#main .card')).toHaveCount(0);

  await toast(page).getByRole('button', { name: 'Desfazer' }).click();
  await expect(lifeInput(page, 'Jogador 1')).toHaveValue('15');
  await expect(cardOnTable(page, 'Dragão Vermelho')).toHaveCount(1);
});
