/* Folha (diálogo) única, reaproveitada por todas as telas secundárias. */
import { $, esc, ICONS } from '../util.js';

let lastFocus = null;
let current = null;   // opções da folha aberta: { onClose, reopen }
let returnTo = null;  // reabre a folha anterior ao fechar (ex.: cartas do jogador → marcadores → volta)

export const isSheetOpen = () => !$('#sheet').hidden;

/*
  onClose: chamada quando esta folha é fechada.
  reopen:  como reabrir esta folha (retorna false se não der). Uma folha aberta por cima dela volta para ela ao fechar.
*/
export function openSheet(title, html, { onClose = null, reopen = null } = {}) {
  if (reopen) returnTo = null;
  else if (isSheetOpen() && current?.reopen) returnTo = current.reopen;
  current = { onClose, reopen };
  lastFocus = document.activeElement;
  $('#sheetP').innerHTML =
    '<div class="sheet-h"><h2 id="sheetTitle">' + esc(title) + '</h2><button class="ico" data-act="close" aria-label="Fechar">' + ICONS.close + '</button></div>' +
    '<div class="sheet-c">' + html + '</div>';
  $('#sheet').hidden = false;
  $('#sheetP').scrollTop = 0;
}

export function closeSheet() {
  $('#sheet').hidden = true;
  $('#sheetP').innerHTML = '';
  $('#sheet').classList.remove('rot');
  const closing = current, reopen = returnTo;
  current = null; returnTo = null;
  closing?.onClose?.();
  if (reopen && reopen() !== false) return;
  if (lastFocus?.focus && document.contains(lastFocus)) {
    try { lastFocus.focus({ preventScroll: true }); } catch (e) {}
  }
}

/* Folha virada para o jogador sentado do outro lado da mesa. */
export function setSheetFlipped(flipped) {
  $('#sheet').classList.toggle('rot', flipped);
}
