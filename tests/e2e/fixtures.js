/* Shared setup for the browser tests:
   - no real network: Google Fonts is stubbed, Scryfall is mocked per test (see mockScryfall);
   - every test fails if the page logs an error or throws. */
import { test as base, expect } from '@playwright/test';

/* 1×1 transparent PNG, served for card images. */
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64');

/* Stubs the network for a page and collects what it logs as errors (returned array). */
export async function guardPage(page) {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() !== 'error') return;
    // Offline tests abort Scryfall on purpose; the browser logs that, the app handles it.
    if (m.text().startsWith('Failed to load resource') && m.location().url.includes('scryfall')) return;
    errors.push(m.text() + ' @ ' + m.location().url);
  });

  await page.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
  await page.route('https://cards.scryfall.io/**', (r) => r.fulfill({ status: 200, contentType: 'image/png', body: PNG, headers: { 'access-control-allow-origin': '*' } }));
  // Unmocked Scryfall searches behave as offline.
  await page.route('https://api.scryfall.com/**', (r) => r.abort());
  return errors;
}

export const test = base.extend({
  page: async ({ page }, use) => {
    const errors = await guardPage(page);
    await use(page);
    expect(errors, 'errors logged by the page').toEqual([]);
  },
});
export { expect };

/* Makes Scryfall searches return these cards (API format). */
export async function mockScryfall(page, cards) {
  await page.route('https://api.scryfall.com/cards/search**', (r) =>
    r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ data: cards }) }));
}

/* ----- Page helpers (work in both the desktop and the phone layout) ----- */

export const isPhone = (page) => page.viewportSize().width <= 640;

export const panel = (page, playerName) =>
  page.locator('.pan', { has: page.getByRole('heading', { name: playerName, exact: true }) });

export const lifeInput = (page, playerName) => page.getByRole('spinbutton', { name: 'Vida de ' + playerName });

export const cardOnTable = (page, cardName) =>
  page.locator('#main .card', { has: page.getByRole('heading', { name: cardName, exact: true }) });

export const toast = (page) => page.locator('#toast');

export async function openAddCard(page, playerName) {
  await panel(page, playerName).getByRole('button', { name: /Adicionar carta/ }).filter({ visible: true }).click();
  await expect(page.getByRole('dialog', { name: 'Adicionar carta' })).toBeVisible();
}

/* On the phone, adding a card opens that player's cards sheet; close it to get back to the table. */
export async function closeSheetIfOpen(page) {
  if (await page.locator('#sheet').isVisible()) await page.keyboard.press('Escape');
  await expect(page.locator('#sheet')).toBeHidden();
}

/* "Resetar partida" sits in the header on desktop and in the hexagon menu on the phone. */
export async function openNewGame(page) {
  if (isPhone(page)) {
    await page.getByRole('button', { name: 'Menu da partida' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Resetar partida' }).click();
  } else {
    await page.locator('.hdr').getByRole('button', { name: 'Resetar partida' }).click();
  }
  await expect(page.getByRole('dialog', { name: 'Resetar partida' })).toBeVisible();
}
