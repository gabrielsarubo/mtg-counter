/* Eventos da página. Os botões declaram o que fazem com data-act="nome" (+ data-* com os parâmetros);
   um único listener procura o nome em ACTIONS. */
import { vibrate } from './util.js';
import { findCard, findPlayer } from './state.js';
import { dispatch } from './game/dispatch.js';
import { refreshCard, backHTML } from './render/card.js';
import { refreshLife } from './render/board.js';
import { closeSheet, isSheetOpen } from './ui/sheet.js';
import { addCardActions } from './ui/sheets/addCard.js';
import { deckActions } from './ui/sheets/deck.js';
import { diceActions } from './ui/sheets/dice.js';
import { gameActions } from './ui/sheets/game.js';
import { markerActions } from './ui/sheets/markers.js';
import { renameActions } from './ui/sheets/rename.js';
import { roomActions } from './ui/sheets/room.js';
import { timerActions } from './timer.js';

const step = (d) => parseInt(d.d, 10);

/* Cada ação recebe o dataset do botão (d.card, d.p, d.key, d.d, ...). */
const ACTIONS = {
  // Carta
  'inc': (d) => { vibrate(); dispatch('bumpCounter', d.card, d.key, step(d)); },
  'loy': (d) => { vibrate(); const f = findCard(d.card); if (f) dispatch('setLoyalty', d.card, f.card.loyalty + step(d)); },
  'reset': (d) => dispatch('resetCard', d.card),
  'remove': (d) => dispatch('removeCard', d.card),
  'dead': (d) => dispatch('toggleDead', d.card),

  // Jogador
  'life': (d) => { vibrate(); const p = findPlayer(d.p); if (p) dispatch('setLife', d.p, p.life + step(d)); },
  'poison': (d) => { vibrate(); const p = findPlayer(d.p); if (p) dispatch('setPoison', d.p, (p.poison || 0) + step(d)); },
  'add-player': () => dispatch('addPlayer'),
  'remove-player': (d) => dispatch('removePlayer', d.p),
  'undo-player': (d) => dispatch('undoPlayer', d.p),

  'close': () => closeSheet(),

  ...addCardActions,
  ...deckActions,
  ...diceActions,
  ...gameActions,
  ...markerActions,
  ...renameActions,
  ...roomActions,
  ...timerActions,
};

/* Campos numéricos editáveis: vida do jogador e lealdade do planeswalker. */
const isNumberField = (el) => el.classList?.contains('life-n') || el.classList?.contains('loy-n');

function onClick(e) {
  const target = e.target.closest('[data-act]');
  if (!target || target.disabled) return;
  ACTIONS[target.dataset.act]?.(target.dataset);
}

/* Valor digitado; inválido volta ao valor atual. */
function onChange(e) {
  const t = e.target, n = parseInt(t.value, 10);
  if (t.classList?.contains('life-n')) {
    if (isNaN(n)) refreshLife(t.dataset.p); else dispatch('setLife', t.dataset.p, n);
  } else if (t.classList?.contains('loy-n')) {
    if (isNaN(n)) refreshCard(t.dataset.card); else dispatch('setLoyalty', t.dataset.card, n);
  }
}

function onKeydown(e) {
  if (e.key === 'Escape' && isSheetOpen()) closeSheet();
  if (e.key === 'Enter' && isNumberField(e.target)) e.target.blur();
}

/* Ao tocar num número, seleciona tudo para digitar por cima. */
function onFocusIn(e) {
  if (isNumberField(e.target)) { const el = e.target; setTimeout(() => el.select(), 0); }
}

/* Imagem que não carrega (sem internet): troca pelo verso da carta. */
function onImageError(e) {
  const el = e.target;
  if (el?.tagName === 'IMG' && el.dataset?.fb !== undefined) {
    const tmp = document.createElement('div');
    tmp.innerHTML = backHTML(el.dataset.fb);
    el.replaceWith(tmp.firstChild);
  }
}

export function bindEvents() {
  document.addEventListener('click', onClick);
  document.addEventListener('change', onChange);
  document.addEventListener('keydown', onKeydown);
  document.addEventListener('focusin', onFocusIn);
  document.addEventListener('error', onImageError, true); // 'error' não borbulha: captura
}
