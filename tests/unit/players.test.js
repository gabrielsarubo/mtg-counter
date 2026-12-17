/* Player actions: join/leave, name, life, poison, deck and new game. */
import { describe, it, expect } from 'vitest';
import { bootApp, savedGame, makeSave, makePlayer, makeCard, $, $$, click, toastText, lifeOf } from '../helpers.js';

const game = () => makeSave([
  makePlayer('a', 'Ana', { poison: 3, deck: { name: 'Goblins', colors: ['R'] }, cards: [makeCard('c1', 'Urso')] }),
  makePlayer('b', 'Bia', { life: 12 }),
]);

describe('add and remove players', () => {
  it('adds the next numbered player with the starting life and makes it active', async () => {
    const app = await bootApp();
    app.dispatch('addPlayer');
    const added = app.state.players[2];
    expect(added).toMatchObject({ name: 'Jogador 3', life: 20, cards: [] });
    expect(app.state.active).toBe(added.id);
    expect($$('.pan')).toHaveLength(3);
  });

  it('skips names already in use', async () => {
    const app = await bootApp({ saved: makeSave([makePlayer('a', 'Jogador 3'), makePlayer('b', 'Bia')]) });
    app.dispatch('addPlayer');
    expect(app.state.players[2].name).toBe('Jogador 4');
  });

  it('stops at 8 players and disables the header button', async () => {
    const app = await bootApp();
    for (let i = 0; i < 10; i++) app.dispatch('addPlayer');
    expect(app.state.players).toHaveLength(8);
    expect($('#btnAddP').disabled).toBe(true);
  });

  it('removes a player, offers undo, and never removes the last one', async () => {
    const app = await bootApp({ saved: game() });
    app.dispatch('removePlayer', 'a');
    expect(app.state.players.map((p) => p.id)).toEqual(['b']);
    expect(app.state.active).toBe('b');
    expect(toastText()).toBe('Ana foi removido.');

    app.dispatch('removePlayer', 'b');
    expect(app.state.players).toHaveLength(1);

    click('#toastBtn');
    expect(app.state.players.map((p) => p.id)).toEqual(['a', 'b']);
  });
});

describe('life and poison', () => {
  it('clamps life between -99 and 999', async () => {
    const app = await bootApp({ saved: game() });
    app.dispatch('setLife', 'a', 5000);
    expect(lifeOf('a')).toBe(999);
    app.dispatch('setLife', 'a', -5000);
    expect(lifeOf('a')).toBe(-99);
    expect($('.life-n[data-p="a"]').classList.contains('zero')).toBe(true);
  });

  it('clamps poison at 0 and warns at 10', async () => {
    const app = await bootApp({ saved: game() });
    app.dispatch('setPoison', 'a', -4);
    expect(app.findPlayer('a').poison).toBe(0);
    app.dispatch('setPoison', 'a', 10);
    expect($('.poison[data-p="a"]').classList.contains('lethal')).toBe(true);
    expect(toastText()).toContain('derrota por veneno');
  });

  it('saves life changes', async () => {
    const app = await bootApp({ saved: game() });
    app.dispatch('setLife', 'b', 3);
    expect(savedGame().state.players[1].life).toBe(3);
  });
});

describe('name and deck', () => {
  it('trims names, caps them at 24 characters and ignores blanks', async () => {
    const app = await bootApp({ saved: game() });
    app.dispatch('renamePlayer', 'a', '   ');
    expect(app.findPlayer('a').name).toBe('Ana');
    app.dispatch('renamePlayer', 'a', '  ' + 'x'.repeat(30) + '  ');
    expect(app.findPlayer('a').name).toBe('x'.repeat(24));
    expect($('.pan[data-player="a"] h2').textContent).toBe('x'.repeat(24));
  });

  it('escapes player names in the page', async () => {
    const app = await bootApp({ saved: game() });
    app.dispatch('renamePlayer', 'a', '<img src=x>');
    expect($('.pan[data-player="a"] h2').textContent).toBe('<img src=x>');
    expect($('.pan[data-player="a"] h2 img')).toBeNull();
  });

  it('sets and clears the deck', async () => {
    const app = await bootApp({ saved: game() });
    app.dispatch('setDeck', 'b', 'Azorius', ['W', 'U']);
    expect(app.findPlayer('b').deck).toEqual({ name: 'Azorius', colors: ['W', 'U'] });
    expect($('.pan[data-player="b"] .deckbtn span').textContent).toBe('Azorius');
    expect($$('.pan[data-player="b"] .deckbtn .pip')).toHaveLength(2);

    app.dispatch('setDeck', 'b', '', []);
    expect(app.findPlayer('b').deck).toBeNull();
    expect($('.pan[data-player="b"] .deckbtn span').textContent).toBe('Cores do deck');
  });
});

describe('new game', () => {
  it('"cards" keeps the players and clears cards, life and poison', async () => {
    const app = await bootApp({ saved: game() });
    app.dispatch('setStartLife', 40);
    app.dispatch('newGame', 'cards');
    expect(app.state.players.map((p) => [p.name, p.life, p.poison, p.cards.length])).toEqual([['Ana', 40, 0, 0], ['Bia', 40, 0, 0]]);
    expect(app.findPlayer('a').deck).toEqual({ name: 'Goblins', colors: ['R'] });
  });

  it('"all" goes back to two fresh players and drops custom counters', async () => {
    const save = game();
    save.state.customTypes = [{ key: 'c_x', name: 'Fervor' }];
    const app = await bootApp({ saved: save });
    app.dispatch('newGame', 'all');
    expect(app.state.players.map((p) => p.name)).toEqual(['Jogador 1', 'Jogador 2']);
    expect(app.state.customTypes).toEqual([]);
    expect(app.state.active).toBe(app.state.players[0].id);
  });

  it('can be undone', async () => {
    const app = await bootApp({ saved: game() });
    app.dispatch('newGame', 'all');
    click('#toastBtn');
    expect(app.state.players.map((p) => p.name)).toEqual(['Ana', 'Bia']);
    expect(app.findPlayer('a').cards).toHaveLength(1);
  });
});
