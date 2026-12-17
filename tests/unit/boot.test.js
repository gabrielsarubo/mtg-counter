import { describe, it, expect } from 'vitest';
import { bootApp, $, $$, savedGame, makeSave, makePlayer } from '../helpers.js';

describe('boot', () => {
  it('starts a seed game with two players and two example cards', async () => {
    const app = await bootApp();
    expect(app.state.players.map((p) => p.name)).toEqual(['Jogador 1', 'Jogador 2']);
    expect($$('.pan')).toHaveLength(2);
    expect($$('.card .card-name').map((e) => e.textContent)).toEqual(['Dragão Vermelho', 'Jace, the Mind Sculptor']);
    expect($('#appVersion').textContent).toBe('v1.2.1');
    expect(savedGame().state.players).toHaveLength(2);
  });

  it('restores a saved game', async () => {
    const app = await bootApp({ saved: makeSave([makePlayer('a', 'Ana', { life: 7 }), makePlayer('b', 'Bia')]) });
    expect(app.state.players.map((p) => p.name)).toEqual(['Ana', 'Bia']);
    expect($('.life-n[data-p="a"]').value).toBe('7');
  });
});
