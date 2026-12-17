/* dispatch(): single entry point for changes. Redraws only what changed, and gives feedback only to whoever tapped. */
import { describe, it, expect } from 'vitest';
import { bootApp, makeSave, makePlayer, makeCard, $, toastText, lifeOf } from '../helpers.js';

const game = () => makeSave([
  makePlayer('a', 'Ana', { cards: [makeCard('bear', 'Urso'), makeCard('wolf', 'Lobo')] }),
  makePlayer('b', 'Bia'),
]);

const panel = (pid) => $('.pan[data-player="' + pid + '"]');
const card = (id) => $('#main .card[data-card="' + id + '"]');

describe('redraw', () => {
  it('a life change redraws only that life block', async () => {
    const app = await bootApp({ saved: game() });
    const [panelA, panelB, lifeB] = [panel('a'), panel('b'), $('.life[data-p="b"]')];
    app.dispatch('setLife', 'a', 15);
    expect(lifeOf('a')).toBe(15);
    expect(panel('a')).toBe(panelA);
    expect(panel('b')).toBe(panelB);
    expect($('.life[data-p="b"]')).toBe(lifeB);
  });

  it('a counter change redraws only that card', async () => {
    const app = await bootApp({ saved: game() });
    const [bear, wolf] = [card('bear'), card('wolf')];
    app.dispatch('bumpCounter', 'bear', 'p1p1', 1);
    expect(card('bear')).not.toBe(bear);
    expect(card('wolf')).toBe(wolf);
  });

  it('adding a card redraws the table', async () => {
    const app = await bootApp({ saved: game() });
    const panelB = panel('b');
    app.dispatch('addCard', 'b', { name: 'Goblin', type: 'card' });
    expect(panel('b')).not.toBe(panelB);
    expect(panel('b').textContent).toContain('Goblin');
  });

  it('undo redraws what it brings back', async () => {
    const app = await bootApp({ saved: game() });
    app.dispatch('removeCard', 'wolf');
    expect(card('wolf')).toBeNull();
    app.dispatch('undo');
    expect(card('wolf')).not.toBeNull();
    expect($('.pundo[data-p="a"]').disabled).toBe(true);
  });
});

describe('feedback', () => {
  it('apply() changes and redraws without toasts or changing the suggested player', async () => {
    const app = await bootApp({ saved: game() });
    app.apply('removeCard', ['bear']);
    expect(card('bear')).toBeNull();
    expect(toastText()).toBe('');

    app.apply('addCard', ['b', { name: 'Goblin', type: 'card' }]);
    expect(app.state.active).toBe('a');
    expect(app.storage.getRecentCards()).toEqual([]);
  });

  it('dispatch() gives the same change plus its toast', async () => {
    const app = await bootApp({ saved: game() });
    app.dispatch('removeCard', 'bear');
    expect(toastText()).toBe('Urso saiu da mesa.');
  });

  it('ids chosen by the caller are kept', async () => {
    const app = await bootApp({ saved: game() });
    app.dispatch('addPlayer', 'p3');
    app.dispatch('addCard', 'p3', { name: 'Goblin', type: 'card' }, null, 'goblin1');
    app.dispatch('createCounterType', 'goblin1', 'Fervor', 'c_fervor');
    expect(app.findCard('goblin1').player.id).toBe('p3');
    expect(app.findCard('goblin1').card.show).toContain('c_fervor');
    app.dispatch('newGame', 'all', ['n1', 'n2']);
    expect(app.state.players.map((p) => p.id)).toEqual(['n1', 'n2']);
  });

  it('rejects unknown actions', async () => {
    const app = await bootApp({ saved: game() });
    expect(() => app.dispatch('nope')).toThrow('Unknown action: nope');
  });
});
