/* Game state: loading, history (commit), undo and per-player undo. */
import { describe, it, expect, vi } from 'vitest';
import { bootApp, savedGame, makeSave, makePlayer, makeCard, $, lifeOf } from '../helpers.js';

const twoPlayers = () => makeSave([
  makePlayer('a', 'Ana', { cards: [makeCard('c1', 'Urso', { basePower: '2', baseToughness: '2' })] }),
  makePlayer('b', 'Bia'),
]);

describe('load', () => {
  it('falls back to the seed game when the save is corrupt', async () => {
    const app = await bootApp({ saved: '{not json' });
    expect(app.state.players.map((p) => p.name)).toEqual(['Jogador 1', 'Jogador 2']);
  });

  it('falls back to the seed game when the save has no players', async () => {
    const app = await bootApp({ saved: { state: { players: [] }, hist: [] } });
    expect(app.state.players).toHaveLength(2);
    expect(app.state.players[0].name).toBe('Jogador 1');
  });

  it('repairs an active player that no longer exists', async () => {
    const save = twoPlayers();
    save.state.active = 'gone';
    const app = await bootApp({ saved: save });
    expect(app.state.active).toBe('a');
  });

  it('keeps "all" as the active selection', async () => {
    const save = twoPlayers();
    save.state.active = 'all';
    const app = await bootApp({ saved: save });
    expect(app.state.active).toBe('all');
  });

  it('restores the saved history', async () => {
    const save = twoPlayers();
    save.hist = [{ label: 'Ana: vida 25 → 20', t: 1, snap: JSON.stringify({ players: [makePlayer('a', 'Ana', { life: 25 }), makePlayer('b', 'Bia')], customTypes: [] }), pid: 'a' }];
    const app = await bootApp({ saved: save });
    expect(app.changeLog).toHaveLength(1);
    app.dispatch('undo');
    expect(lifeOf('a')).toBe(25);
  });
});

describe('history', () => {
  it('records each change with a label and the player it belongs to', async () => {
    const app = await bootApp({ saved: twoPlayers() });
    app.dispatch('bumpCounter', 'c1', 'p1p1', 1);
    expect(app.changeLog.at(-1)).toMatchObject({ label: 'Ana · Urso: +1/+1 0 → 1', pid: 'a' });
    expect(savedGame().hist).toHaveLength(1);
  });

  it('keeps at most 25 entries', async () => {
    const app = await bootApp({ saved: twoPlayers() });
    for (let i = 0; i < 30; i++) app.dispatch('bumpCounter', 'c1', 'p1p1', 1);
    expect(app.changeLog).toHaveLength(25);
    expect(app.changeLog[0].label).toBe('Ana · Urso: +1/+1 5 → 6');
    expect(savedGame().hist).toHaveLength(25);
  });

  it('merges quick life taps on the same player into one entry', async () => {
    const app = await bootApp({ saved: twoPlayers() });
    app.dispatch('setLife', 'a', 19);
    app.dispatch('setLife', 'a', 18);
    app.dispatch('setLife', 'a', 15);
    expect(app.changeLog).toHaveLength(1);
    expect(app.changeLog[0].label).toBe('Ana: vida 20 → 15');

    vi.advanceTimersByTime(4000);
    app.dispatch('setLife', 'a', 14);
    expect(app.changeLog).toHaveLength(2);
    expect(app.changeLog[1].label).toBe('Ana: vida 15 → 14');
  });

  it('does not merge taps on different players or different counters', async () => {
    const app = await bootApp({ saved: twoPlayers() });
    app.dispatch('setLife', 'a', 19);
    app.dispatch('setLife', 'b', 19);
    app.dispatch('setPoison', 'b', 1);
    expect(app.changeLog.map((h) => h.label)).toEqual(['Ana: vida 20 → 19', 'Bia: vida 20 → 19', 'Bia: veneno 0 → 1']);
  });
});

describe('undo', () => {
  it('restores the board as it was before the last change', async () => {
    const app = await bootApp({ saved: twoPlayers() });
    app.dispatch('removeCard', 'c1');
    expect($('.card[data-card="c1"]')).toBeNull();
    app.dispatch('undo');
    expect($('.card[data-card="c1"]')).not.toBeNull();
    expect(app.changeLog).toHaveLength(0);
    expect(savedGame().state.players[0].cards).toHaveLength(1);
  });

  it('reverts a merged run of life taps in one step', async () => {
    const app = await bootApp({ saved: twoPlayers() });
    app.dispatch('setLife', 'a', 18);
    app.dispatch('setLife', 'a', 12);
    app.dispatch('undo');
    expect(lifeOf('a')).toBe(20);
  });

  it('also reverts custom counter types', async () => {
    const app = await bootApp({ saved: twoPlayers() });
    app.dispatch('createCounterType', 'c1', 'Fervor');
    expect(app.state.customTypes.map((t) => t.name)).toEqual(['Fervor']);
    app.dispatch('undo');
    expect(app.state.customTypes).toEqual([]);
  });

  it('does nothing when there is no history', async () => {
    const app = await bootApp({ saved: twoPlayers() });
    app.dispatch('undo');
    expect(app.state.players).toHaveLength(2);
  });

  it('undoes a removed player and restores the active selection', async () => {
    const app = await bootApp({ saved: twoPlayers() });
    app.dispatch('removePlayer', 'a');
    expect(app.state.active).toBe('b');
    app.dispatch('undo');
    expect(app.state.players.map((p) => p.id)).toEqual(['a', 'b']);
  });
});

describe('undoPlayer', () => {
  it("reverts only that player's last change", async () => {
    const app = await bootApp({ saved: twoPlayers() });
    app.dispatch('setLife', 'a', 15);
    vi.advanceTimersByTime(5000);
    app.dispatch('setLife', 'b', 10);
    vi.advanceTimersByTime(5000);
    app.dispatch('bumpCounter', 'c1', 'p1p1', 2);

    app.dispatch('undoPlayer', 'a');
    expect(app.findCard('c1').card.counters.p1p1 ?? 0).toBe(0);
    expect(lifeOf('a')).toBe(15);
    expect(lifeOf('b')).toBe(10);

    app.dispatch('undoPlayer', 'a');
    expect(lifeOf('a')).toBe(20);
    expect(lifeOf('b')).toBe(10);
    expect(app.lastChangeIndexFor('a')).toBe(-1);
  });

  it('rewrites later snapshots so a global undo does not bring the change back', async () => {
    const app = await bootApp({ saved: twoPlayers() });
    app.dispatch('setLife', 'a', 15);
    vi.advanceTimersByTime(5000);
    app.dispatch('setLife', 'b', 10);

    app.dispatch('undoPlayer', 'a');
    app.dispatch('undo');
    expect(lifeOf('a')).toBe(20);
    expect(lifeOf('b')).toBe(20);
  });

  it('is a no-op for a player with no history', async () => {
    const app = await bootApp({ saved: twoPlayers() });
    app.dispatch('setLife', 'a', 15);
    app.dispatch('undoPlayer', 'b');
    expect(lifeOf('a')).toBe(15);
    expect(app.changeLog).toHaveLength(1);
  });
});
