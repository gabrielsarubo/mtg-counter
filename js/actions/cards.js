/* Ações sobre cartas e marcadores. Toda mudança passa por commit() para poder ser desfeita. */
import { uid, clamp, scaleImageToJpeg } from '../util.js';
import { state, commit, save, findCard, findPlayer, counterType, counterTypes, UNDO_ACTION } from '../state.js';
import { saveImage, getImage, rememberRecentCard } from '../storage.js';
import { refreshCard } from '../render/card.js';
import { renderAll } from '../render/board.js';
import { toast, toastDelta } from '../ui/toast.js';

/* Rótulo do histórico: "Jogador 1 · Dragão: ..." */
const where = ({ player, card }) => player.name + ' · ' + card.name;

export function bumpCounter(cardId, key, delta) {
  const found = findCard(cardId);
  if (!found) return;
  const { card } = found, cur = card.counters[key] || 0, next = clamp(cur + delta, 0, 999);
  if (next === cur) return;
  const type = counterType(key);
  if (!type) return;
  commit(where(found) + ': ' + type.name + ' ' + cur + ' → ' + next, () => { card.counters[key] = next; }, found.player.id);
  refreshCard(cardId);
  toastDelta(type.name, 'c:' + cardId + ':' + key, cur, next);
}

export function setLoyalty(cardId, value) {
  const found = findCard(cardId);
  if (!found) return;
  const { card } = found, cur = card.loyalty, next = clamp(value, 0, 99);
  if (next === cur) { refreshCard(cardId); return; }
  commit(where(found) + ': lealdade ' + cur + ' → ' + next, () => { card.loyalty = next; }, found.player.id);
  refreshCard(cardId);
  toastDelta('Lealdade', 'l:' + cardId, cur, next);
}

export function resetCard(cardId) {
  const found = findCard(cardId);
  if (!found) return;
  const { card } = found;
  commit(where(found) + ': marcadores zerados', () => {
    card.counters = {};
    if (card.type === 'pw') card.loyalty = card.startLoyalty || 0;
  }, found.player.id);
  refreshCard(cardId);
  toast('Marcadores de ' + card.name + ' zerados.', { action: UNDO_ACTION });
}

export function removeCard(cardId) {
  const found = findCard(cardId);
  if (!found) return;
  const { player, card } = found;
  commit(player.name + ': removeu ' + card.name, () => {
    player.cards = player.cards.filter((c) => c.id !== cardId);
  }, player.id);
  renderAll();
  toast(card.name + ' saiu da mesa.', { action: UNDO_ACTION });
}

export function renameCard(cardId, rawName) {
  const found = findCard(cardId);
  if (!found) return;
  const name = rawName.trim().slice(0, 60), old = found.card.name;
  if (!name || name === old) return;
  commit('Renomeou ' + old + ' para ' + name, () => { found.card.name = name; }, found.player.id);
  refreshCard(cardId);
}

export function toggleDead(cardId) {
  const found = findCard(cardId);
  if (!found) return;
  const { card } = found, dead = !card.dead;
  commit(where(found) + (dead ? ': marcada como morta' : ': revivida'), () => { card.dead = dead; }, found.player.id);
  refreshCard(cardId);
}

/* Mostra ou oculta um tipo de marcador na carta. Não oculta marcador com valor. */
export function toggleCounterVisible(cardId, key) {
  const found = findCard(cardId);
  if (!found) return;
  const { card } = found, visible = card.show.includes(key), type = counterType(key);
  if (!type) return;
  if (visible && (card.counters[key] || 0) > 0) return;
  commit(where(found) + ': ' + type.name + (visible ? ' oculto' : ' adicionado'), () => {
    card.show = visible ? card.show.filter((k) => k !== key) : card.show.concat(key);
  }, found.player.id);
  refreshCard(cardId);
}

/* Remove só um contador da carta (com o valor dele), sem remover a carta. */
export function removeCounter(cardId, key) {
  const found = findCard(cardId);
  if (!found) return;
  const { card } = found, type = counterType(key);
  if (!type) return;
  commit(where(found) + ': removeu o contador ' + type.name, () => {
    card.show = card.show.filter((k) => k !== key);
    delete card.counters[key];
  }, found.player.id);
  refreshCard(cardId);
  toast('Contador ' + type.name + ' removido de ' + card.name + '.', { action: UNDO_ACTION });
}

/* Cria um tipo de marcador e já o mostra na carta. Se o nome já existe, só mostra. */
export function createCounterType(cardId, rawName) {
  const found = findCard(cardId);
  if (!found) return;
  const name = rawName.trim().slice(0, 24);
  if (!name) return;
  const existing = counterTypes().find((t) => t.name.toLowerCase() === name.toLowerCase());
  if (existing) {
    if (!found.card.show.includes(existing.key)) toggleCounterVisible(cardId, existing.key);
    return;
  }
  const key = 'c_' + uid();
  commit('Novo marcador: ' + name, () => {
    state.customTypes.push({ key, name });
    found.card.show.push(key);
  });
  refreshCard(cardId);
}

/* ----- Adicionar carta ----- */
let lastPlayerId = null;

/* Jogador sugerido na folha de adicionar carta. */
export function defaultPlayerId() {
  if (state.active !== 'all') return state.active;
  return findPlayer(lastPlayerId) ? lastPlayerId : state.players[0].id;
}

/* data = { name, type, manual, token, imgUrl, loyalty, power, toughness }. Retorna { player, card }. */
export function addCard(pid, data, imageDataUrl) {
  const player = findPlayer(pid) || state.players[0];
  const card = {
    id: uid(), name: data.name, type: data.type, manual: !!data.manual, token: !!data.token, imgUrl: data.imgUrl || '',
    loyalty: data.loyalty || 0, startLoyalty: data.loyalty || 0,
    basePower: data.power != null ? String(data.power) : '', baseToughness: data.toughness != null ? String(data.toughness) : '',
    show: data.type === 'pw' ? [] : ['p1p1'], counters: {},
  };
  rememberRecentCard(card);
  commit(player.name + ': adicionou ' + card.name, () => { player.cards.push(card); }, player.id);
  if (imageDataUrl && !saveImage(card.id, imageDataUrl)) toast('Sem espaço para guardar a imagem. A carta foi adicionada sem ela.');
  lastPlayerId = player.id;
  if (state.active !== 'all') state.active = player.id;
  save();
  renderAll();
  cacheRemoteImage(card);
  return { player, card };
}

/* Guarda uma cópia reduzida da imagem oficial para as cartas funcionarem sem internet. */
function cacheRemoteImage(card) {
  if (!card.imgUrl || getImage(card.id)) return;
  fetch(card.imgUrl)
    .then((r) => r.blob())
    .then((blob) => createImageBitmap(blob))
    .then((bitmap) => {
      if (saveImage(card.id, scaleImageToJpeg(bitmap, 320))) refreshCard(card.id);
    })
    .catch(() => {});
}
