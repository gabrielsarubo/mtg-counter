/* Saved games (localStorage key mtgcm:v1) must keep loading after refactors.
   Fixtures in tests/fixtures are frozen examples of real saves: never edit them to make a test pass.
   If the save format changes on purpose, add a migration and a new fixture next to the old ones. */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { bootApp, savedGame, $, $$, lifeOf } from '../helpers.js';

const fixture = (name) => JSON.parse(readFileSync(resolve(process.cwd(), 'tests/fixtures', name), 'utf8'));
const card = (id) => $('#main .card[data-card="' + id + '"]');
const counter = (id, key) => card(id).querySelector('[data-act="inc"][data-key="' + key + '"]').closest('.crow').querySelector('output').textContent;

describe('save v1: four-player commander game', () => {
  const save = fixture('save-v1-commander.json');

  it('loads and saves back unchanged', async () => {
    await bootApp({ saved: save });
    expect(savedGame()).toEqual(save);
  });

  it('shows every player, card and counter as saved', async () => {
    const app = await bootApp({ saved: save });
    expect($$('.pan h2').map((e) => e.textContent)).toEqual(['Ana', 'Bia', 'Caio', 'Duda']);
    expect([lifeOf('p1'), lifeOf('p2'), lifeOf('p3'), lifeOf('p4')]).toEqual([31, 40, 0, 22]);
    expect($('.life-n[data-p="p3"]').classList.contains('zero')).toBe(true);
    expect($('.poison[data-p="p4"]').classList.contains('lethal')).toBe(true);
    expect(app.state.active).toBe('p2');
    expect(app.state.startLife).toBe(40);

    // Decks
    expect($('.pan[data-player="p1"] .deckbtn span').textContent).toBe('Goblins');
    expect($('.pan[data-player="p2"] .deckbtn span').textContent).toBe('Editar deck');
    expect($$('.pan[data-player="p2"] .deckbtn .pip')).toHaveLength(3);

    // Cards
    expect(card('k1').querySelector('img').getAttribute('src')).toBe('https://cards.scryfall.io/normal/front/krenko.jpg');
    expect(card('k1').querySelector('.pt-display span').textContent).toBe('4/4');
    expect(counter('k1', 'c_fervor01')).toBe('3');
    expect(card('k1').querySelector('.net').textContent).toBe('Líquido +1/+1');
    expect(card('k2').classList.contains('dead')).toBe(true);
    expect(card('k2').querySelector('.tag').textContent).toBe('Token');
    expect(card('k3').querySelector('.loy-n').value).toBe('6');
    expect(counter('k3', 'shield')).toBe('1');
    expect(card('k4').querySelector('.pt-display span').textContent).toBe('*+2/4');
    expect(card('k4').querySelector('[data-act="rename"]')).not.toBeNull();
  });

  it('keeps the saved history usable', async () => {
    const app = await bootApp({ saved: save });
    expect($('.pundo[data-p="p1"]').disabled).toBe(false);
    app.dispatch('undo');
    expect(lifeOf('p1')).toBe(40);
    expect(app.state.customTypes).toEqual([{ key: 'c_fervor01', name: 'Fervor' }]);
  });

  it('resetting the card counters keeps the planeswalker starting loyalty', async () => {
    const app = await bootApp({ saved: save });
    app.dispatch('resetCard', 'k3');
    expect(card('k3').querySelector('.loy-n').value).toBe('4');
  });
});

describe('save v1 without life totals or starting life', () => {
  it('fills in 20 life and keeps the cards', async () => {
    const app = await bootApp({ saved: fixture('save-v1-no-life.json') });
    expect([lifeOf('x1'), lifeOf('x2')]).toEqual([20, 20]);
    expect(app.state.startLife).toBe(20);
    expect(app.state.active).toBe('all');
    expect(counter('y1', 'p1p1')).toBe('1');
    expect(card('y1').querySelector('.pt-display')).toBeNull();
    expect(savedGame().state.players[0].life).toBe(20);
  });
});
