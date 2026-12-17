/* Two devices in one room. Both pages share a browser context and talk over BroadcastChannel (?sync=local),
   so the test needs no network. Runs on desktop and on a portrait phone. */
import { test, expect, guardPage, isPhone, lifeInput } from './fixtures.js';

const ROOM = 'Jogar em vários aparelhos';

async function openRoomSheet(page) {
  if (isPhone(page)) {
    await page.getByRole('button', { name: 'Menu da partida' }).click();
    await page.getByRole('dialog').getByRole('button', { name: /Jogar em vários aparelhos|Sala / }).click();
  } else {
    await page.locator('.hdr').getByRole('button', { name: ROOM }).click();
  }
  await expect(page.getByRole('dialog', { name: ROOM })).toBeVisible();
}

async function closeSheet(page) {
  await page.keyboard.press('Escape');
  await expect(page.locator('#sheet')).toBeHidden();
}

test('a guest joins by code, both devices see every move, and the room survives a host reload', async ({ page: host, context }) => {
  const guest = await context.newPage();
  const guestErrors = await guardPage(guest);
  await host.goto('/?sync=local');
  await guest.goto('/?sync=local');

  // Host creates the room.
  await openRoomSheet(host);
  await host.getByRole('button', { name: 'Criar sala' }).click();
  const code = (await host.locator('.room-code').textContent()).trim();
  expect(code).toMatch(/^[A-Z2-9]{4}$/);

  // Guest types the code.
  await openRoomSheet(guest);
  await guest.getByLabel('Entrar numa sala').fill(code.toLowerCase());
  await guest.getByRole('button', { name: 'Entrar' }).click();
  await expect(guest.locator('.room-status')).toContainText('Conectado à sala ' + code);
  await expect(host.locator('.room-count')).toHaveText('1 aparelho conectado');
  await closeSheet(host);
  await closeSheet(guest);

  // A move on either device shows on the other.
  await host.getByRole('button', { name: 'Tirar 1 de vida de Jogador 1' }).click();
  await expect(lifeInput(guest, 'Jogador 1')).toHaveValue('19');
  await guest.getByRole('button', { name: 'Dar 5 de vida a Jogador 2' }).click();
  await expect(lifeInput(guest, 'Jogador 2')).toHaveValue('25');
  await expect(lifeInput(host, 'Jogador 2')).toHaveValue('25');

  // Undo from the guest is done by the host and reaches both.
  await guest.getByRole('button', { name: 'Desfazer a última jogada de Jogador 2' }).click();
  await expect(lifeInput(host, 'Jogador 2')).toHaveValue('20');
  await expect(lifeInput(guest, 'Jogador 2')).toHaveValue('20');

  // The host reloads: same room, the guest reconnects by itself.
  await host.reload();
  await expect(lifeInput(host, 'Jogador 1')).toHaveValue('19');
  await guest.getByRole('button', { name: 'Tirar 1 de vida de Jogador 2' }).click();
  await expect(lifeInput(host, 'Jogador 2')).toHaveValue('19', { timeout: 10_000 });

  // The host closes the room; the guest chooses to keep the game.
  await openRoomSheet(host);
  await host.getByRole('button', { name: 'Encerrar sala' }).click();
  await expect(guest.getByRole('dialog', { name: ROOM })).toContainText('encerrou a sala');
  await guest.getByRole('button', { name: 'Ficar com esta partida' }).click();
  await expect(guest.locator('#toast')).toContainText('A partida da sala agora é a deste aparelho.');
  await expect(lifeInput(guest, 'Jogador 2')).toHaveValue('19');

  expect(guestErrors, 'errors logged by the guest page').toEqual([]);
});

test('a link with the room code joins directly', async ({ page: host, context }) => {
  const guest = await context.newPage();
  const guestErrors = await guardPage(guest);
  await host.goto('/?sync=local');
  await openRoomSheet(host);
  await host.getByRole('button', { name: 'Criar sala' }).click();
  const code = (await host.locator('.room-code').textContent()).trim();

  await guest.goto('/?sync=local#room=' + code);
  await expect(host.locator('.room-count')).toHaveText('1 aparelho conectado');
  await expect(guest.locator('#toast')).toContainText('Conectado à sala ' + code);
  expect(new URL(guest.url()).hash).toBe('');

  expect(guestErrors, 'errors logged by the guest page').toEqual([]);
});
