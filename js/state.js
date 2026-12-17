/* Estado da partida, histórico (desfazer) e persistência. Não mexe na tela: quem redesenha é js/game/dispatch.js. */
import { STORAGE_KEYS, MAX_HISTORY, BASE_COUNTER_TYPES, CUSTOM_COUNTER_PIP, DEFAULT_START_LIFE, MERGE_WINDOW_MS } from './config.js';
import { uid } from './util.js';
import { readItem, writeItem, pruneImages } from './storage.js';

/*
  state = {
    players: [{ id, name, life, poison, deck: { name, colors } | null, cards: [card] }],
    customTypes: [{ key, name }],   // marcadores criados pelo usuário
    active: 'all' | playerId,       // jogador sugerido ao adicionar carta
    startLife: 20
  }
  card = { id, name, type: 'card'|'pw', manual, token, example, dead, imgUrl,
           loyalty, startLoyalty, basePower, baseToughness, show: [typeKey], counters: { typeKey: n } }
*/
export const state = {};

/* Cada item guarda o estado ANTERIOR à ação: { label, t, snap, pid, lifeP?, poisonP?, from? } */
export const changeLog = [];

let storageOk = true;
export const isStorageOk = () => storageOk;

function seedGame() {
  const p1 = uid(), p2 = uid();
  return {
    active: p1,
    startLife: DEFAULT_START_LIFE,
    customTypes: [],
    players: [
      { id: p1, name: 'Jogador 1', life: 20, cards: [
        { id: uid(), name: 'Dragão Vermelho', type: 'card', manual: true, example: true, imgUrl: '', loyalty: 0, startLoyalty: 0, basePower: '4', baseToughness: '4',
          show: ['p1p1', 'poison', 'shield'], counters: { p1p1: 3, poison: 0, shield: 1 } },
        { id: uid(), name: 'Jace, the Mind Sculptor', type: 'pw', manual: true, example: true, imgUrl: '', loyalty: 5, startLoyalty: 5,
          show: [], counters: {} },
      ] },
      { id: p2, name: 'Jogador 2', life: 20, cards: [] },
    ],
  };
}
export const freshPlayerIds = () => seedGame().players.map((p) => p.id);

/* Onde a partida é salva. Dentro de uma sala de outro aparelho, usa STORAGE_KEYS.roomGame e a partida própria fica intacta. */
let gameKey = STORAGE_KEYS.game;
export function useGameStorage(key) { gameKey = key; }
export const hasSavedGame = () => !!readItem(gameKey);

export function load() {
  let saved = null;
  try {
    const raw = readItem(gameKey);
    if (raw) saved = JSON.parse(raw);
  } catch (e) { storageOk = false; }
  if (saved?.state && Array.isArray(saved.state.players) && saved.state.players.length) {
    Object.assign(state, saved.state);
    changeLog.splice(0, changeLog.length, ...(Array.isArray(saved.hist) ? saved.hist : []));
  } else {
    Object.assign(state, seedGame());
    changeLog.length = 0;
  }
  normalizeLife();
  fixActive();
}

export function save() {
  storageOk = writeItem(gameKey, JSON.stringify({ state, hist: changeLog.slice(-MAX_HISTORY) }));
}

/* Troca a partida pela recebida de outro aparelho. O histórico vem sem as fotos (snap): quem desfaz é o anfitrião. */
export function replaceGame({ players, customTypes, startLife, hist }) {
  state.players = players;
  state.customTypes = customTypes;
  state.startLife = startLife;
  changeLog.splice(0, changeLog.length, ...hist);
  normalizeLife();
  fixActive();
  save();
}

/* Esquece o histórico (ex.: ao ficar com a partida de uma sala, cujo histórico não tem as fotos para desfazer). */
export function clearHistory() {
  changeLog.length = 0;
  save();
}

/* O jogador sugerido (state.active) é só deste aparelho; se ele saiu da mesa, sugere o primeiro. */
function fixActive() {
  if (state.active !== 'all' && !findPlayer(state.active)) state.active = state.players[0].id;
}

/* Remove do armazenamento as imagens de cartas que não estão nem na mesa nem no histórico. */
export function pruneUnusedImages() {
  const keep = new Set();
  const scan = (players) => players.forEach((p) => p.cards.forEach((c) => keep.add(c.id)));
  scan(state.players);
  changeLog.forEach((h) => { try { scan(JSON.parse(h.snap).players); } catch (e) {} });
  pruneImages(keep);
}

const snapshot = () => JSON.stringify({ players: state.players, customTypes: state.customTypes });

function normalizeLife() {
  if (!state.startLife) state.startLife = DEFAULT_START_LIFE;
  state.players.forEach((p) => { if (typeof p.life !== 'number') p.life = state.startLife; });
}

/* Toda alteração passa por commit(): guarda o estado anterior (para desfazer), aplica a mudança e salva. */
export function commit(label, apply, pid) {
  changeLog.push({ label, t: Date.now(), snap: snapshot(), pid: pid || null });
  if (changeLog.length > MAX_HISTORY) changeLog.shift();
  apply();
  save();
}

/* Igual a commit(), mas toques seguidos no mesmo contador do jogador (tag = 'lifeP' | 'poisonP')
   dentro de MERGE_WINDOW_MS viram uma única entrada no histórico. */
export function commitMergeable(tag, pid, from, to, labelFor, apply) {
  const last = changeLog[changeLog.length - 1];
  if (last && last[tag] === pid && Date.now() - last.t < MERGE_WINDOW_MS) {
    last.t = Date.now();
    apply();
    last.label = labelFor(last.from, to);
  } else {
    commit(labelFor(from, to), apply, pid);
    const entry = changeLog[changeLog.length - 1];
    entry[tag] = pid;
    entry.from = from;
  }
  save();
}

export function lastChangeIndexFor(pid) {
  for (let i = changeLog.length - 1; i >= 0; i--) if (changeLog[i].pid === pid) return i;
  return -1;
}

/* Retorna a entrada desfeita, ou null. */
export function undo() {
  const entry = changeLog[changeLog.length - 1];
  if (!entry?.snap) return null;
  changeLog.pop();
  const prev = JSON.parse(entry.snap);
  state.players = prev.players;
  state.customTypes = prev.customTypes;
  normalizeLife();
  fixActive();
  save();
  return entry;
}

/* Desfaz só a última jogada de um jogador, sem mexer nas jogadas dos outros. Retorna a entrada desfeita, ou null. */
export function undoPlayer(pid) {
  const i = lastChangeIndexFor(pid);
  if (i < 0) return null;
  const entry = changeLog[i];
  let prev;
  try { prev = JSON.parse(entry.snap); } catch (e) { return null; }
  const old = prev.players.find((x) => x.id === pid);
  if (!old) return null;
  const copy = () => JSON.parse(JSON.stringify(old));

  const k = state.players.findIndex((p) => p.id === pid);
  if (k >= 0) state.players[k] = copy();
  changeLog.splice(i, 1);
  // As fotos seguintes também passam a ter esse jogador como estava antes.
  for (let j = i; j < changeLog.length; j++) {
    try {
      const snap = JSON.parse(changeLog[j].snap);
      snap.players = snap.players.map((p) => (p.id === pid ? copy() : p));
      changeLog[j].snap = JSON.stringify(snap);
    } catch (e) {}
  }
  normalizeLife(); save();
  return entry;
}

/* ----- Consultas ----- */
export function counterTypes() {
  return BASE_COUNTER_TYPES.concat(state.customTypes.map((c) => ({ key: c.key, name: c.name, pip: CUSTOM_COUNTER_PIP })));
}
export function counterType(key) {
  return counterTypes().find((t) => t.key === key) || null;
}
export function findPlayer(id) {
  return state.players.find((p) => p.id === id) || null;
}
/* Retorna { player, card } ou null. */
export function findCard(id) {
  for (const player of state.players) {
    const card = player.cards.find((c) => c.id === id);
    if (card) return { player, card };
  }
  return null;
}
