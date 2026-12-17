/* Interactions through the page: clicks on data-act buttons, typed values and sheets (dialogs). */
import { describe, it, expect, vi } from 'vitest';
import { bootApp, makeSave, makePlayer, makeCard, $, $$, click, typeValue, submit, toastText, lifeOf } from '../helpers.js';

const game = () => makeSave([
  makePlayer('a', 'Ana', { cards: [
    makeCard('bear', 'Urso', { basePower: '2', baseToughness: '2' }),
    makeCard('jace', 'Jace', { type: 'pw', loyalty: 3, startLoyalty: 3, show: [] }),
  ] }),
  makePlayer('b', 'Bia'),
]);

const sheetTitle = () => ($('#sheet').hidden ? null : $('#sheetTitle').textContent);
const card = (id) => $('#main .card[data-card="' + id + '"]');

/* Lets pending promise callbacks (mocked fetch) run. */
async function flush() {
  for (let i = 0; i < 10; i++) await Promise.resolve();
}

describe('life and poison buttons', () => {
  it('steps life and shows the running total', async () => {
    await bootApp({ saved: game() });
    click('[data-act="life"][data-p="a"][data-d="-5"]');
    click('[data-act="life"][data-p="a"][data-d="-1"]');
    expect(lifeOf('a')).toBe(14);
    expect(toastText()).toBe('Vida: -6 (total 14)');

    vi.advanceTimersByTime(5000);
    click('[data-act="life"][data-p="a"][data-d="1"]');
    expect(toastText()).toBe('Vida: +1 (total 15)');
  });

  it('accepts a typed life total and ignores invalid input', async () => {
    await bootApp({ saved: game() });
    typeValue('.life-n[data-p="b"]', 33);
    expect(lifeOf('b')).toBe(33);
    typeValue('.life-n[data-p="b"]', '');
    expect(lifeOf('b')).toBe(33);
  });

  it('steps poison', async () => {
    const app = await bootApp({ saved: game() });
    click('[data-act="poison"][data-p="b"][data-d="1"]');
    click('[data-act="poison"][data-p="b"][data-d="1"]');
    expect(app.findPlayer('b').poison).toBe(2);
    expect($('.poison[data-p="b"] .poison-n').textContent).toContain('2');
  });

  it('per-player undo is enabled only after that player changed something', async () => {
    await bootApp({ saved: game() });
    expect($('.pundo[data-p="a"]').disabled).toBe(true);
    click('[data-act="life"][data-p="a"][data-d="-5"]');
    expect($('.pundo[data-p="a"]').disabled).toBe(false);
    expect($('.pundo[data-p="b"]').disabled).toBe(true);

    click('.pundo[data-p="a"]');
    expect(lifeOf('a')).toBe(20);
    expect(toastText()).toBe('Desfeito: Ana: vida 20 → 15');
  });
});

describe('card buttons', () => {
  it('steps counters and loyalty', async () => {
    const app = await bootApp({ saved: game() });
    click(card('bear').querySelector('[data-act="inc"][data-key="p1p1"][data-d="1"]'));
    click(card('bear').querySelector('[data-act="inc"][data-key="p1p1"][data-d="1"]'));
    expect(card('bear').querySelector('.pt-display span').textContent).toBe('4/4');

    click(card('jace').querySelector('[data-act="loy"][data-d="2"]'));
    expect(app.findCard('jace').card.loyalty).toBe(5);
    typeValue(card('jace').querySelector('.loy-n'), 1);
    expect(app.findCard('jace').card.loyalty).toBe(1);
  });

  it('remove, then undo from the toast', async () => {
    await bootApp({ saved: game() });
    click(card('bear').querySelector('[data-act="remove"]'));
    expect(card('bear')).toBeNull();
    click('#toastBtn');
    expect(card('bear')).not.toBeNull();
  });

  it('replaces a broken image with the card back', async () => {
    await bootApp({ saved: makeSave([makePlayer('a', 'Ana', { cards: [makeCard('img', 'Zebra', { imgUrl: 'https://example.invalid/z.jpg' })] }), makePlayer('b', 'Bia')]) });
    card('img').querySelector('img').dispatchEvent(new Event('error'));
    expect(card('img').querySelector('img')).toBeNull();
    expect(card('img').querySelector('.back span').textContent).toBe('Z');
  });
});

describe('sheets', () => {
  it('Escape closes the open sheet', async () => {
    await bootApp({ saved: game() });
    click('[data-act="history"]');
    expect(sheetTitle()).toBe('Últimas alterações');
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(sheetTitle()).toBeNull();
  });

  it('history lists changes newest first and can undo', async () => {
    await bootApp({ saved: game() });
    click('[data-act="life"][data-p="a"][data-d="-1"]');
    click('[data-act="life"][data-p="b"][data-d="-1"]');
    click('[data-act="history"]');
    expect($$('.hist li span').map((e) => e.textContent)).toEqual(['Bia: vida 20 → 19', 'Ana: vida 20 → 19']);
    click('[data-act="undo-close"]');
    expect(sheetTitle()).toBeNull();
    expect(lifeOf('b')).toBe(20);
  });

  it('renames a player', async () => {
    await bootApp({ saved: game() });
    click('[data-act="rename-player"][data-p="b"]');
    $('#rn').value = 'Beatriz';
    submit('#rnForm');
    expect($('.pan[data-player="b"] h2').textContent).toBe('Beatriz');
  });

  it('deck colors: kept in WUBRG order, colorless excludes the rest', async () => {
    const app = await bootApp({ saved: game() });
    click('[data-act="deck"][data-p="a"]');
    click('[data-act="deck-color"][data-k="U"]');
    click('[data-act="deck-color"][data-k="W"]');
    $('#dkName').value = 'Azorius';
    submit('#dkForm');
    expect(app.findPlayer('a').deck).toEqual({ name: 'Azorius', colors: ['W', 'U'] });

    click('[data-act="deck"][data-p="a"]');
    click('[data-act="deck-color"][data-k="C"]');
    submit('#dkForm');
    expect(app.findPlayer('a').deck.colors).toEqual(['C']);
  });

  it('markers: show a counter type and create a new one', async () => {
    const app = await bootApp({ saved: game() });
    click(card('bear').querySelector('[data-act="markers"]'));
    expect(sheetTitle()).toBe('Marcadores · Urso');
    click('#chips [data-key="shield"]');
    expect($('#chips [data-key="shield"]').getAttribute('aria-pressed')).toBe('true');
    expect(card('bear').querySelector('[data-key="shield"]')).not.toBeNull();

    $('#newType').value = 'Fervor';
    submit('#typeForm');
    expect(app.state.customTypes.map((t) => t.name)).toEqual(['Fervor']);
    expect($$('#chips .chip').at(-1).textContent).toBe('Fervor');
  });

  it('new game: choose starting life, then reset the table', async () => {
    const app = await bootApp({ saved: game() });
    click('.hdr [data-act="new-game"]');
    click('[data-act="start-life"][data-v="40"]');
    expect($('[data-act="start-life"][data-v="40"]').getAttribute('aria-pressed')).toBe('true');
    click('[data-act="ng"][data-mode="cards"]');
    expect(sheetTitle()).toBeNull();
    expect([lifeOf('a'), lifeOf('b')]).toEqual([40, 40]);
    expect(app.findPlayer('a').cards).toEqual([]);
    expect(app.state.startLife).toBe(40);
  });

  it('the hexagon menu adds a player', async () => {
    const app = await bootApp({ saved: game() });
    click('.hex');
    expect(sheetTitle()).toBe('Menu da partida');
    click('[data-act="menu-addp"]');
    expect(app.state.players).toHaveLength(3);
  });
});

describe('add card sheet', () => {
  it('adds a manual planeswalker to the chosen player', async () => {
    const app = await bootApp({ saved: game() });
    click('.pan[data-player="a"] .pan-foot');
    expect(sheetTitle()).toBe('Adicionar carta');
    click('[data-act="pick-player"][data-p="b"]');
    click('[data-act="sheet-tab"][data-tab="manual"]');
    click('[data-act="m-type"][data-v="pw"]');
    $('#mname').value = 'Minha Planeswalker';
    $('#mloy').value = '6';
    submit('#paneManual');

    expect(sheetTitle()).toBeNull();
    expect(app.findPlayer('b').cards[0]).toMatchObject({ name: 'Minha Planeswalker', type: 'pw', loyalty: 6, manual: true });
  });

  it('searches Scryfall, previews a result and adds it', async () => {
    const app = await bootApp({ saved: game() });
    fetch.mockImplementation((url) => (String(url).startsWith('https://api.scryfall.com/')
      ? Promise.resolve({ status: 200, ok: true, json: () => Promise.resolve({ data: [
        { name: 'Grizzly Bears', type_line: 'Creature — Bear', power: '2', toughness: '2', image_uris: { small: 's.jpg', normal: 'n.jpg' } },
      ] }) })
      : Promise.reject(new Error('no images in tests'))));

    click('.pan[data-player="b"] .pan-foot');
    $('#q').value = 'griz';
    $('#q').dispatchEvent(new Event('input'));
    await vi.advanceTimersByTimeAsync(400);
    await flush();
    expect($$('#results .res').map((e) => e.textContent)).toEqual(['Grizzly Bears · 2/2']);

    click('#results [data-act="pick"]');
    expect($('#preview .ttl').textContent).toBe('Grizzly Bears');
    click('[data-act="pv-add"]');
    expect(app.findPlayer('b').cards[0]).toMatchObject({ name: 'Grizzly Bears', imgUrl: 'n.jpg', basePower: '2', manual: false });
  });

  it('offers manual entry when Scryfall cannot be reached', async () => {
    await bootApp({ saved: game() });
    click('.pan[data-player="a"] .pan-foot');
    $('#q').value = 'jace';
    $('#q').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    await flush();
    expect($('#results').textContent).toContain('Não foi possível consultar o Scryfall');
    click('#results [data-act="sheet-tab"][data-tab="manual"]');
    expect($('#paneManual').hidden).toBe(false);
  });

  it('re-adds a recently used card in one tap', async () => {
    const app = await bootApp({ saved: game() });
    app.dispatch('addCard', 'a', { name: 'Goblin', type: 'card', power: 1, toughness: 1 });
    click('.pan[data-player="b"] .pan-foot');
    click('[data-act="recent-add"][data-i="0"]');
    expect(app.findPlayer('b').cards.map((c) => c.name)).toEqual(['Goblin']);
  });

  it('on a phone, opens the player cards sheet after adding', async () => {
    await bootApp({ saved: game(), phone: true });
    click('.pan[data-player="a"] .pan-foot');
    click('[data-act="sheet-tab"][data-tab="manual"]');
    $('#mname').value = 'Lobo';
    submit('#paneManual');
    expect(sheetTitle()).toBe('Ana · Cartas');
    expect($$('#cardsBody .card-name').map((e) => e.textContent)).toContain('Lobo');
  });
});

describe('match timer', () => {
  const shown = () => $('#timerValue').textContent;

  it('runs, pauses and resets', async () => {
    await bootApp({ saved: game() });
    click('#timerToggle');
    vi.advanceTimersByTime(65_000);
    expect(shown()).toBe('01:05');
    click('#timerToggle');
    vi.advanceTimersByTime(10_000);
    expect(shown()).toBe('01:05');
    expect(JSON.parse(localStorage.getItem('mtgcm:match-timer:v1')).elapsed).toBe(65_000);
    click('[data-act="timer-reset"]');
    expect(shown()).toBe('00:00');
  });

  it('counts down to a limit and ends the match with the life ranking', async () => {
    await bootApp({ saved: game() });
    click('[data-act="life"][data-p="b"][data-d="5"]');
    click('[data-act="timer-set"]');
    click('[data-act="timer-limit"][data-v="30"]');
    expect($('#timerLim').textContent).toBe('/ 30 min');
    expect(shown()).toBe('30:00');

    click('#timerToggle');
    vi.advanceTimersByTime(30 * 60_000);
    expect(shown()).toBe('00:00');
    expect($('#timerLim').textContent).toBe('Fim');
    expect(sheetTitle()).toBe('Tempo esgotado');
    expect($('.dice-winner').textContent).toBe('Maior vida: Bia · 25');

    click('#timerToggle');
    expect(toastText()).toContain('Tempo esgotado');
  });

  it('restores the saved time on reload and is reset by a new game', async () => {
    const app = await bootApp({ saved: game(), storage: { 'mtgcm:match-timer:v1': JSON.stringify({ elapsed: 125_000, startedAt: 0, limit: 0, ended: false }) } });
    expect(shown()).toBe('02:05');
    app.dispatch('newGame', 'cards');
    expect(shown()).toBe('00:00');
  });
});

describe('dice', () => {
  it('rolls a d20 for every player and names the winner', async () => {
    const app = await bootApp({ saved: game() });
    click('.hdr [data-act="dice"]');
    expect($('#diceContent').textContent).toContain('Role os dados de todos');
    click('[data-act="roll-all"]');
    vi.advanceTimersByTime(1000);
    const values = $$('.dice-player output').map((e) => Number(e.textContent));
    expect(values).toHaveLength(app.state.players.length);
    for (const v of values) {
      expect(v).toBeGreaterThanOrEqual(1);
      expect(v).toBeLessThanOrEqual(20);
    }
    expect($('.dice-winner').textContent).toMatch(/^(Maior resultado|Empate): .+ · \d+$/);
  });
});
