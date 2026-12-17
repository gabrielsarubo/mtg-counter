/* Card actions: adding cards, counters, loyalty, power/toughness and marker types. */
import { describe, it, expect } from 'vitest';
import { bootApp, makeSave, makePlayer, makeCard, $, $$, toastText } from '../helpers.js';

const game = () => makeSave([
  makePlayer('a', 'Ana', { cards: [
    makeCard('bear', 'Urso', { basePower: '2', baseToughness: '2', show: ['p1p1', 'm1m1', 'p1p0'] }),
    makeCard('jace', 'Jace', { type: 'pw', loyalty: 3, startLoyalty: 3, show: [] }),
    makeCard('star', 'Estrela', { basePower: '*', baseToughness: '*', show: ['p1p1'] }),
  ] }),
  makePlayer('b', 'Bia'),
]);

const card = (id) => $('#main .card[data-card="' + id + '"]');
const pt = (id) => card(id).querySelector('.pt-display span').textContent;
const counterValue = (id, key) => Number(card(id).querySelector('[data-key="' + key + '"]').closest('.crow').querySelector('output').textContent);

describe('addCard', () => {
  it('adds a creature with +1/+1 shown and remembers it as recent', async () => {
    const app = await bootApp({ saved: game() });
    const { card: added } = app.dispatch('addCard', 'b', { name: 'Goblin', type: 'card', power: 1, toughness: 1 });
    expect(added).toMatchObject({ name: 'Goblin', type: 'card', basePower: '1', baseToughness: '1', show: ['p1p1'], counters: {} });
    expect(app.findPlayer('b').cards).toHaveLength(1);
    expect(app.state.active).toBe('b');
    expect(pt(added.id)).toBe('1/1');
    expect(app.storage.getRecentCards()[0]).toMatchObject({ name: 'Goblin', power: '1', toughness: '1' });
  });

  it('adds a planeswalker with its starting loyalty', async () => {
    const app = await bootApp({ saved: game() });
    const { card: added } = app.dispatch('addCard', 'a', { name: 'Chandra', type: 'pw', loyalty: 4 });
    expect(added).toMatchObject({ loyalty: 4, startLoyalty: 4, show: [] });
    expect(card(added.id).querySelector('.loy-n').value).toBe('4');
  });

  it('stores an uploaded image and uses it on the card', async () => {
    const app = await bootApp({ saved: game() });
    const { card: added } = app.dispatch('addCard', 'a', { name: 'Foto', type: 'card' }, 'data:image/jpeg;base64,AAA');
    expect(localStorage.getItem('mtgcm:img:' + added.id)).toBe('data:image/jpeg;base64,AAA');
    expect(card(added.id).querySelector('img').getAttribute('src')).toBe('data:image/jpeg;base64,AAA');
  });

  it('falls back to the first player when the player is unknown', async () => {
    const app = await bootApp({ saved: game() });
    app.dispatch('addCard', 'nobody', { name: 'X', type: 'card' });
    expect(app.findPlayer('a').cards.at(-1).name).toBe('X');
  });
});

describe('counters', () => {
  it('counts up and down and never goes below 0', async () => {
    const app = await bootApp({ saved: game() });
    app.dispatch('bumpCounter', 'bear', 'p1p1', 1);
    app.dispatch('bumpCounter', 'bear', 'p1p1', 1);
    expect(counterValue('bear', 'p1p1')).toBe(2);
    app.dispatch('bumpCounter', 'bear', 'p1p1', -5);
    expect(counterValue('bear', 'p1p1')).toBe(0);
    const entries = app.changeLog.length;
    app.dispatch('bumpCounter', 'bear', 'p1p1', -1);
    expect(app.changeLog).toHaveLength(entries);
  });

  it('shows the accumulated change in the toast', async () => {
    const app = await bootApp({ saved: game() });
    app.dispatch('bumpCounter', 'bear', 'p1p1', 1);
    app.dispatch('bumpCounter', 'bear', 'p1p1', 1);
    expect(toastText()).toBe('+1/+1: +2 (total 2)');
  });

  it('updates power/toughness from +1/+1, -1/-1 and +1/+0', async () => {
    const app = await bootApp({ saved: game() });
    app.dispatch('bumpCounter', 'bear', 'p1p1', 3);
    expect(pt('bear')).toBe('5/5');
    app.dispatch('bumpCounter', 'bear', 'm1m1', 1);
    expect(pt('bear')).toBe('4/4');
    expect(card('bear').querySelector('.net').textContent).toBe('Líquido +2/+2');
    app.dispatch('bumpCounter', 'bear', 'p1p0', 2);
    expect(pt('bear')).toBe('6/4');
  });

  it('keeps variable power/toughness readable', async () => {
    const app = await bootApp({ saved: game() });
    app.dispatch('bumpCounter', 'star', 'p1p1', 2);
    expect(pt('star')).toBe('*+2/*+2');
  });

  it('will not hide a counter that has a value, but can remove it', async () => {
    const app = await bootApp({ saved: game() });
    app.dispatch('bumpCounter', 'bear', 'p1p1', 2);
    app.dispatch('toggleCounterVisible', 'bear', 'p1p1');
    expect(app.findCard('bear').card.show).toContain('p1p1');

    app.dispatch('removeCounter', 'bear', 'p1p1');
    expect(app.findCard('bear').card.show).not.toContain('p1p1');
    expect(app.findCard('bear').card.counters.p1p1).toBeUndefined();
  });

  it('shows and hides counters at zero', async () => {
    const app = await bootApp({ saved: game() });
    app.dispatch('toggleCounterVisible', 'bear', 'shield');
    expect($$('.crow', card('bear'))).toHaveLength(4);
    app.dispatch('toggleCounterVisible', 'bear', 'shield');
    expect($$('.crow', card('bear'))).toHaveLength(3);
  });

  it('creates a custom counter type, and reuses an existing name instead of duplicating it', async () => {
    const app = await bootApp({ saved: game() });
    app.dispatch('createCounterType', 'bear', '  Fervor ');
    const fervor = app.state.customTypes[0];
    expect(fervor.name).toBe('Fervor');
    expect(app.findCard('bear').card.show).toContain(fervor.key);

    app.dispatch('createCounterType', 'jace', 'fervor');
    app.dispatch('createCounterType', 'jace', 'VENENO');
    expect(app.state.customTypes).toHaveLength(1);
    expect(app.findCard('jace').card.show).toEqual([fervor.key, 'poison']);
  });
});

describe('loyalty and card state', () => {
  it('clamps loyalty between 0 and 99', async () => {
    const app = await bootApp({ saved: game() });
    app.dispatch('setLoyalty', 'jace', 150);
    expect(card('jace').querySelector('.loy-n').value).toBe('99');
    app.dispatch('setLoyalty', 'jace', -3);
    expect(card('jace').querySelector('.loy-n').value).toBe('0');
  });

  it('reset clears counters and restores starting loyalty', async () => {
    const app = await bootApp({ saved: game() });
    app.dispatch('setLoyalty', 'jace', 8);
    app.dispatch('bumpCounter', 'bear', 'p1p1', 2);
    app.dispatch('resetCard', 'jace');
    app.dispatch('resetCard', 'bear');
    expect(app.findCard('jace').card.loyalty).toBe(3);
    expect(app.findCard('bear').card.counters).toEqual({});
  });

  it('marks a card as dead and back', async () => {
    const app = await bootApp({ saved: game() });
    app.dispatch('toggleDead', 'bear');
    expect(card('bear').classList.contains('dead')).toBe(true);
    app.dispatch('toggleDead', 'bear');
    expect(card('bear').classList.contains('dead')).toBe(false);
  });

  it('removes a card and renames manual cards', async () => {
    const app = await bootApp({ saved: game() });
    app.dispatch('renameCard', 'bear', '  Urso Pardo  ');
    expect(card('bear').querySelector('.card-name').textContent).toBe('Urso Pardo');
    app.dispatch('removeCard', 'bear');
    expect(card('bear')).toBeNull();
    expect(toastText()).toBe('Urso Pardo saiu da mesa.');
  });
});
