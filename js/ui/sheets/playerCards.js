/* Folha com as cartas de um jogador (usada no celular em pé). */
import { $, ICONS, isPhone } from '../../util.js';
import { state, findPlayer } from '../../state.js';
import { cardHTML } from '../../render/card.js';
import { isSeatFlipped } from '../../render/seats.js';
import { openSheet, closeSheet, setSheetFlipped } from '../sheet.js';

let openPid = null;

function sheetBodyHTML(player) {
  const list = player.cards.length
    ? '<div class="grid">' + player.cards.map(cardHTML).join('') + '</div>'
    : '<div class="empty"><strong>Mesa vazia</strong><span>Busque uma carta oficial ou cadastre uma manualmente.</span></div>';
  return list + '<button class="btn sec-add" data-act="add" data-p="' + player.id + '">' + ICONS.plus + ' Adicionar carta</button>';
}

export function openPlayerCards(pid) {
  const player = findPlayer(pid);
  if (!player) return false;
  openPid = pid;
  openSheet(player.name + ' · Cartas', '<div id="cardsBody" class="sheet-c">' + sheetBodyHTML(player) + '</div>', {
    reopen: () => openPlayerCards(pid),
    onClose: () => { openPid = null; },
  });
  setSheetFlipped(isSeatFlipped(state.players.indexOf(player), state.players.length));
}

export function renderPlayerCardsSheet() {
  const body = $('#cardsBody');
  if (!body || !openPid) return;
  const player = findPlayer(openPid);
  if (!player) { closeSheet(); return; }
  body.innerHTML = sheetBodyHTML(player);
  const title = $('#sheetTitle');
  if (title) title.textContent = player.name + ' · Cartas';
}

/* Depois de adicionar: no celular abre as cartas do jogador; rola até a carta nova. */
export function revealCard(player, card) {
  if (isPhone()) openPlayerCards(player.id);
  const el = document.querySelector((isPhone() ? '#cardsBody ' : '') + '.card[data-card="' + card.id + '"]');
  el?.scrollIntoView?.({ block: 'center', behavior: 'smooth' });
}
