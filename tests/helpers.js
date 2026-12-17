/* Boots the real app (js/main.js) in jsdom and hands back its modules. */
import { vi } from 'vitest';

export const NOW = new Date('2026-01-10T20:00:00Z');
export const GAME_KEY = 'mtgcm:v1';

/*
  options.saved: object stored under mtgcm:v1 before boot ({ state, hist }), or a raw string.
  options.storage: extra localStorage entries { key: value } set before boot.
  options.phone: boot in the portrait-phone layout.
*/
export async function bootApp({ saved, storage = {}, phone = false } = {}) {
  vi.useFakeTimers({ now: NOW });
  window.__phoneLayout = phone;
  if (saved !== undefined) localStorage.setItem(GAME_KEY, typeof saved === 'string' ? saved : JSON.stringify(saved));
  for (const [k, v] of Object.entries(storage)) localStorage.setItem(k, v);
  globalThis.fetch = vi.fn(() => Promise.reject(new Error('network disabled in tests')));

  vi.resetModules();
  await import('../js/main.js');
  const [state, cards, players, storageMod, toast, sheet] = await Promise.all([
    import('../js/state.js'),
    import('../js/actions/cards.js'),
    import('../js/actions/players.js'),
    import('../js/storage.js'),
    import('../js/ui/toast.js'),
    import('../js/ui/sheet.js'),
  ]);
  return { ...state, cards, players, storage: storageMod, toast, sheet };
}

/* Saved game as it sits in localStorage. */
export const savedGame = () => JSON.parse(localStorage.getItem(GAME_KEY));

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

/* Clicks the element (event delegation in js/events.js picks it up). */
export function click(sel) {
  const el = typeof sel === 'string' ? $(sel) : sel;
  if (!el) throw new Error('Nothing to click: ' + sel);
  el.click();
  return el;
}

/* Types a value into an input and fires change, like the user leaving the field. */
export function typeValue(sel, value) {
  const el = typeof sel === 'string' ? $(sel) : sel;
  el.value = String(value);
  el.dispatchEvent(new Event('change', { bubbles: true }));
}

export function submit(sel) {
  $(sel).dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
}

export const toastText = () => ($('#toast').hidden ? '' : $('#toast span').textContent);
export const lifeOf = (pid) => Number($('.life-n[data-p="' + pid + '"]').value);

/* Minimal saved game builder. */
export function makePlayer(id, name, extra = {}) {
  return { id, name, life: 20, cards: [], ...extra };
}
export function makeCard(id, name, extra = {}) {
  return { id, name, type: 'card', manual: true, imgUrl: '', loyalty: 0, startLoyalty: 0, basePower: '', baseToughness: '', show: ['p1p1'], counters: {}, ...extra };
}
export function makeSave(players, extra = {}) {
  return { state: { active: players[0].id, startLife: 20, customTypes: [], players, ...extra }, hist: [] };
}
