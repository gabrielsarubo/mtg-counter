/* Ações sobre cartas e marcadores. Só mudam a partida (via commit(), para poder desfazer) e retornam o que mudou;
   redesenhar e avisar fica com js/game/dispatch.js. */
import { uid, clamp } from '../util.js';
import { state, commit, findCard, findPlayer, counterType, counterTypes } from '../state.js';
import { saveImage } from '../storage.js';

/* Rótulo do histórico: "Jogador 1 · Dragão: ..." */
const where = ({ player, card }) => player.name + ' · ' + card.name;

/* Retorna { type, from, to } ou null se nada mudou. */
export function bumpCounter(cardId, key, delta) {
  const found = findCard(cardId);
  if (!found) return null;
  const { card } = found, cur = card.counters[key] || 0, next = clamp(cur + delta, 0, 999);
  if (next === cur) return null;
  const type = counterType(key);
  if (!type) return null;
  commit(where(found) + ': ' + type.name + ' ' + cur + ' → ' + next, () => { card.counters[key] = next; }, found.player.id);
  return { type, from: cur, to: next };
}

/* Retorna { from, to } ou null se nada mudou. */
export function setLoyalty(cardId, value) {
  const found = findCard(cardId);
  if (!found) return null;
  const { card } = found, cur = card.loyalty, next = clamp(value, 0, 99);
  if (next === cur) return null;
  commit(where(found) + ': lealdade ' + cur + ' → ' + next, () => { card.loyalty = next; }, found.player.id);
  return { from: cur, to: next };
}

export function resetCard(cardId) {
  const found = findCard(cardId);
  if (!found) return null;
  const { card } = found;
  commit(where(found) + ': marcadores zerados', () => {
    card.counters = {};
    if (card.type === 'pw') card.loyalty = card.startLoyalty || 0;
  }, found.player.id);
  return { card };
}

export function removeCard(cardId) {
  const found = findCard(cardId);
  if (!found) return null;
  const { player, card } = found;
  commit(player.name + ': removeu ' + card.name, () => {
    player.cards = player.cards.filter((c) => c.id !== cardId);
  }, player.id);
  return { player, card };
}

export function renameCard(cardId, rawName) {
  const found = findCard(cardId);
  if (!found) return null;
  const name = rawName.trim().slice(0, 60), old = found.card.name;
  if (!name || name === old) return null;
  commit('Renomeou ' + old + ' para ' + name, () => { found.card.name = name; }, found.player.id);
  return { card: found.card };
}

export function toggleDead(cardId) {
  const found = findCard(cardId);
  if (!found) return null;
  const { card } = found, dead = !card.dead;
  commit(where(found) + (dead ? ': marcada como morta' : ': revivida'), () => { card.dead = dead; }, found.player.id);
  return { card };
}

/* Mostra ou oculta um tipo de marcador na carta. Não oculta marcador com valor. */
export function toggleCounterVisible(cardId, key) {
  const found = findCard(cardId);
  if (!found) return null;
  const { card } = found, visible = card.show.includes(key), type = counterType(key);
  if (!type) return null;
  if (visible && (card.counters[key] || 0) > 0) return null;
  commit(where(found) + ': ' + type.name + (visible ? ' oculto' : ' adicionado'), () => {
    card.show = visible ? card.show.filter((k) => k !== key) : card.show.concat(key);
  }, found.player.id);
  return { card, type, visible: !visible };
}

/* Remove só um contador da carta (com o valor dele), sem remover a carta. */
export function removeCounter(cardId, key) {
  const found = findCard(cardId);
  if (!found) return null;
  const { card } = found, type = counterType(key);
  if (!type) return null;
  commit(where(found) + ': removeu o contador ' + type.name, () => {
    card.show = card.show.filter((k) => k !== key);
    delete card.counters[key];
  }, found.player.id);
  return { card, type };
}

/* Cria um tipo de marcador e já o mostra na carta. Se o nome já existe, só mostra.
   key: chave do novo tipo (quem chama pode escolher; senão é gerada). */
export function createCounterType(cardId, rawName, key = 'c_' + uid()) {
  const found = findCard(cardId);
  if (!found) return null;
  const name = rawName.trim().slice(0, 24);
  if (!name) return null;
  const existing = counterTypes().find((t) => t.name.toLowerCase() === name.toLowerCase());
  if (existing) {
    if (!found.card.show.includes(existing.key)) toggleCounterVisible(cardId, existing.key);
    return { type: existing, created: false };
  }
  commit('Novo marcador: ' + name, () => {
    state.customTypes.push({ key, name });
    found.card.show.push(key);
  });
  return { type: counterType(key), created: true };
}

/* data = { name, type, manual, token, imgUrl, loyalty, power, toughness }; imageDataUrl: foto do cadastro manual.
   id: id da nova carta (quem chama pode escolher; senão é gerado).
   Retorna { player, card, imageSaved } (imageSaved = false quando a foto não coube no armazenamento). */
export function addCard(pid, data, imageDataUrl = null, id = uid()) {
  const player = findPlayer(pid) || state.players[0];
  const card = {
    id, name: data.name, type: data.type, manual: !!data.manual, token: !!data.token, imgUrl: data.imgUrl || '',
    loyalty: data.loyalty || 0, startLoyalty: data.loyalty || 0,
    basePower: data.power != null ? String(data.power) : '', baseToughness: data.toughness != null ? String(data.toughness) : '',
    show: data.type === 'pw' ? [] : ['p1p1'], counters: {},
  };
  commit(player.name + ': adicionou ' + card.name, () => { player.cards.push(card); }, player.id);
  const imageSaved = imageDataUrl ? saveImage(card.id, imageDataUrl) : true;
  return { player, card, imageSaved };
}
