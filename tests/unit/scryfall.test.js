/* Scryfall search: query building and conversion of API cards. fetch is mocked. */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { searchCards } from '../../js/scryfall.js';

const respond = (status, body) => Promise.resolve({ status, ok: status >= 200 && status < 300, json: () => Promise.resolve(body) });

beforeEach(() => {
  globalThis.fetch = vi.fn(() => respond(200, { data: [] }));
});

const requestedUrl = () => new URL(fetch.mock.calls[0][0]);

describe('searchCards', () => {
  it('searches cards by name', async () => {
    await searchCards('jace', 'cards');
    const url = requestedUrl();
    expect(url.origin + url.pathname).toBe('https://api.scryfall.com/cards/search');
    expect(url.searchParams.get('q')).toBe('jace');
    expect(url.searchParams.get('include_multilingual')).toBe('true');
    expect(url.searchParams.has('include_extras')).toBe(false);
  });

  it('builds a token query where each word must match name or type', async () => {
    await searchCards('human "soldier"', 'tokens');
    const url = requestedUrl();
    expect(url.searchParams.get('q')).toBe('t:token (name:human OR t:human) (name:soldier OR t:soldier)');
    expect(url.searchParams.get('include_extras')).toBe('true');
  });

  it('returns an empty list on 404 and rejects on other errors', async () => {
    fetch.mockImplementationOnce(() => respond(404, {}));
    await expect(searchCards('zzz', 'cards')).resolves.toEqual([]);
    fetch.mockImplementationOnce(() => respond(500, {}));
    await expect(searchCards('zzz', 'cards')).rejects.toThrow('http 500');
    fetch.mockImplementationOnce(() => Promise.reject(new TypeError('offline')));
    await expect(searchCards('zzz', 'cards')).rejects.toThrow('offline');
  });

  it('returns at most 24 results', async () => {
    fetch.mockImplementationOnce(() => respond(200, { data: Array.from({ length: 40 }, (_, i) => ({ name: 'C' + i })) }));
    expect(await searchCards('c', 'cards')).toHaveLength(24);
  });
});

describe('card conversion', () => {
  const convert = async (card) => {
    fetch.mockImplementationOnce(() => respond(200, { data: [card] }));
    return (await searchCards('x', 'cards'))[0];
  };

  it('converts a creature', async () => {
    expect(await convert({
      name: 'Grizzly Bears', type_line: 'Creature — Bear', oracle_text: '', layout: 'normal', power: '2', toughness: '2',
      image_uris: { small: 's.jpg', normal: 'n.jpg' },
    })).toEqual({
      name: 'Grizzly Bears', type_line: 'Creature — Bear', oracle: '', small: 's.jpg', normal: 'n.jpg',
      loyalty: 0, isPW: false, isToken: false, power: '2', toughness: '2', pt: '2/2',
    });
  });

  it('prefers the printed (translated) name and text', async () => {
    const c = await convert({ name: 'Shock', printed_name: 'Choque', type_line: 'Instant', printed_type_line: 'Mágica Instantânea', oracle_text: 'Deal 2.', printed_text: 'Causa 2.' });
    expect(c).toMatchObject({ name: 'Choque', type_line: 'Mágica Instantânea', oracle: 'Causa 2.', pt: '' });
  });

  it('reads planeswalker loyalty', async () => {
    const c = await convert({ name: 'Jace', type_line: 'Legendary Planeswalker — Jace', loyalty: '3' });
    expect(c).toMatchObject({ isPW: true, loyalty: 3 });
  });

  it('uses the front face image and joins both faces text for double-faced cards', async () => {
    const c = await convert({
      name: 'Delver // Aberration', type_line: 'Creature — Human // Creature — Insect',
      card_faces: [
        { oracle_text: 'Front.', image_uris: { small: 'f-s.jpg', large: 'f-l.jpg' } },
        { oracle_text: 'Back.', image_uris: { small: 'b-s.jpg' } },
      ],
    });
    expect(c).toMatchObject({ small: 'f-s.jpg', normal: 'f-l.jpg', oracle: 'Front.\n—\nBack.' });
  });

  it('recognises tokens', async () => {
    expect((await convert({ name: 'Soldier', type_line: 'Token Creature — Soldier', layout: 'token' })).isToken).toBe(true);
    expect((await convert({ name: 'Treasure', type_line: 'Token Artifact — Treasure' })).isToken).toBe(true);
    expect((await convert({ name: 'Elf', type_line: 'Creature — Elf', layout: 'normal' })).isToken).toBe(false);
  });
});
