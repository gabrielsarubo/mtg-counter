/* Acesso ao localStorage. Qualquer erro (modo privado, cota cheia) é engolido aqui. */
import { STORAGE_KEYS, MAX_RECENT_CARDS } from './config.js';

export function readItem(key) {
  try { return localStorage.getItem(key); } catch (e) { return null; }
}
export function writeItem(key, value) {
  try { localStorage.setItem(key, value); return true; } catch (e) { return false; }
}
export function removeItem(key) {
  try { localStorage.removeItem(key); } catch (e) {}
}
export function readJSON(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch (e) { return fallback; }
}

/* ----- Imagens das cartas (data URLs), com cópia em memória ----- */
const imageMemo = {};

export function getImage(cardId) {
  if (imageMemo[cardId] === undefined) imageMemo[cardId] = readItem(STORAGE_KEYS.imagePrefix + cardId) || '';
  return imageMemo[cardId];
}
export function saveImage(cardId, dataUrl) {
  imageMemo[cardId] = dataUrl;
  return writeItem(STORAGE_KEYS.imagePrefix + cardId, dataUrl);
}
/* Apaga as imagens de cartas que não estão em keepIds. */
export function pruneImages(keepIds) {
  try {
    const prefix = STORAGE_KEYS.imagePrefix, stale = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith(prefix) && !keepIds.has(k.slice(prefix.length))) stale.push(k);
    }
    stale.forEach((k) => localStorage.removeItem(k));
  } catch (e) {}
}

/* ----- Cartas usadas recentemente (atalho na folha de adicionar) ----- */
let recentCards = loadRecentCards();

function loadRecentCards() {
  const items = readJSON(STORAGE_KEYS.recentCards, []);
  return Array.isArray(items) ? items.slice(0, MAX_RECENT_CARDS) : [];
}
export function getRecentCards() { return recentCards; }

export function rememberRecentCard(card) {
  const item = {
    name: card.name, type: card.type, manual: card.manual, token: card.token, imgUrl: card.imgUrl,
    loyalty: card.startLoyalty || 0, power: card.basePower || '', toughness: card.baseToughness || '',
  };
  const isSame = (x) => x.name.toLowerCase() === item.name.toLowerCase() && x.type === item.type;
  recentCards = [item, ...recentCards.filter((x) => !isSame(x))].slice(0, MAX_RECENT_CARDS);
  writeItem(STORAGE_KEYS.recentCards, JSON.stringify(recentCards));
}
