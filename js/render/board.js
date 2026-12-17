/* Renderização da mesa e atualizações pontuais. */
import { $, $$ } from '../util.js';
import { MAX_PLAYERS } from '../config.js';
import { state, findPlayer, lastChangeIndexFor, isStorageOk } from '../state.js';
import { playerPanelHTML, lifeHTML, poisonHTML } from './player.js';
import { renderPlayerCardsSheet } from '../ui/sheets/playerCards.js';

/* Hexágono no centro da mesa (celular em pé): abre o menu da partida, não adiciona cartas. */
const MENU_HEX = '<svg viewBox="0 0 56 56" aria-hidden="true"><path d="M28 3 49.5 15.5v25L28 53 6.5 40.5v-25z" fill="#151311" stroke="#d1a94c" stroke-width="2.5" stroke-linejoin="round"/><path d="M19 22h18M19 28h18M19 34h18" stroke="#ecd08a" stroke-width="2.6" stroke-linecap="round"/></svg>';

function renderBoard() {
  const board = $('#main');
  board.setAttribute('data-n', state.players.length);
  board.innerHTML = state.players.map(playerPanelHTML).join('') +
    '<button type="button" class="hex" data-act="menu" aria-label="Menu da partida">' + MENU_HEX + '</button>';
}

/* Habilita/desabilita botões que dependem do histórico e do número de jogadores. */
export function updateControls() {
  const addPlayer = $('#btnAddP');
  if (addPlayer) addPlayer.disabled = state.players.length >= MAX_PLAYERS;
  $$('.pundo').forEach((b) => { b.disabled = lastChangeIndexFor(b.getAttribute('data-p')) < 0; });
}

export function renderAll() {
  renderBoard();
  updateControls();
  renderSaveStatus();
  renderPlayerCardsSheet();
}

export function refreshLife(pid) {
  const p = findPlayer(pid), el = $('.life[data-p="' + pid + '"]');
  if (p && el) el.outerHTML = lifeHTML(p);
}
export function refreshPoison(pid) {
  const p = findPlayer(pid), el = $('.poison[data-p="' + pid + '"]');
  if (p && el) el.outerHTML = poisonHTML(p);
}

export function renderSaveStatus() {
  const ok = isStorageOk(), el = $('#save');
  el.classList.toggle('off', !ok);
  el.title = ok ? 'Salvamento automático' : 'Este navegador não permite salvar. A partida some ao fechar a página.';
  $('b', el).textContent = ok ? 'Salvo' : 'Sem salvar';
}
