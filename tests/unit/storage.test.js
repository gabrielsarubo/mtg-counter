/* localStorage: recent cards, image cleanup and browsers that refuse to save. */
import { describe, it, expect, vi } from 'vitest';
import { bootApp, makeSave, makePlayer, makeCard, $, click } from '../helpers.js';

describe('recent cards', () => {
  it('keeps the 6 newest, without duplicates (same name and type, any case)', async () => {
    const app = await bootApp();
    for (const name of ['A', 'B', 'C', 'D', 'E', 'F', 'G']) app.storage.rememberRecentCard({ name, type: 'card' });
    app.storage.rememberRecentCard({ name: 'c', type: 'card' });
    app.storage.rememberRecentCard({ name: 'G', type: 'pw' });
    const names = app.storage.getRecentCards().map((r) => r.name + ':' + r.type);
    expect(names).toEqual(['G:pw', 'c:card', 'G:card', 'F:card', 'E:card', 'D:card']);
    expect(JSON.parse(localStorage.getItem('mtgcm:recent-cards:v1'))).toHaveLength(6);
  });

  it('ignores a corrupt recent-cards entry', async () => {
    const app = await bootApp({ storage: { 'mtgcm:recent-cards:v1': '{oops' } });
    expect(app.storage.getRecentCards()).toEqual([]);
  });
});

describe('card images', () => {
  it('on boot, deletes images of cards that are neither on the table nor in history', async () => {
    const save = makeSave([makePlayer('a', 'Ana', { cards: [makeCard('onTable', 'X')] }), makePlayer('b', 'Bia')]);
    save.hist = [{ label: 'removeu', t: 1, pid: 'a', snap: JSON.stringify({ players: [makePlayer('a', 'Ana', { cards: [makeCard('inHistory', 'Y')] })], customTypes: [] }) }];
    await bootApp({
      saved: save,
      storage: { 'mtgcm:img:onTable': 'data:1', 'mtgcm:img:inHistory': 'data:2', 'mtgcm:img:orphan': 'data:3', 'other-app': 'keep' },
    });
    expect(localStorage.getItem('mtgcm:img:onTable')).toBe('data:1');
    expect(localStorage.getItem('mtgcm:img:inHistory')).toBe('data:2');
    expect(localStorage.getItem('mtgcm:img:orphan')).toBeNull();
    expect(localStorage.getItem('other-app')).toBe('keep');
  });

  it('still adds the card when the image does not fit in storage', async () => {
    const app = await bootApp();
    const realSet = Storage.prototype.setItem;
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (k, v) {
      if (k.startsWith('mtgcm:img:')) throw new DOMException('full', 'QuotaExceededError');
      return realSet.call(this, k, v);
    });
    const { card } = app.dispatch('addCard', app.state.players[0].id, { name: 'Grande', type: 'card' }, 'data:image/jpeg;base64,AAA');
    expect(app.findCard(card.id)).not.toBeNull();
    expect($('#toast').textContent).toContain('Sem espaço para guardar a imagem');
  });
});

describe('when the browser refuses to save', () => {
  it('keeps working and shows "Sem salvar"', async () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new DOMException('denied', 'SecurityError'); });
    const app = await bootApp();
    expect($('#save b').textContent).toBe('Sem salvar');
    expect($('#save').classList.contains('off')).toBe(true);

    const pid = app.state.players[0].id;
    app.dispatch('setLife', pid, 10);
    expect(app.findPlayer(pid).life).toBe(10);

    click('.hex');
    expect($('#sheetP').textContent).toContain('Este navegador não permite salvar');
  });
});
