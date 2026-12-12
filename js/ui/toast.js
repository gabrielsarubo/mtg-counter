/* Aviso flutuante no rodapé. */
import { $, esc, signed } from '../util.js';
import { MERGE_WINDOW_MS } from '../config.js';

let hideTimer = null;

/* action = { label, fn } mostra um botão (ex.: Desfazer). delta = estilo grande, para totais. */
export function toast(message, { action = null, duration = 0, delta = false } = {}) {
  const el = $('#toast');
  el.classList.toggle('delta', delta);
  el.innerHTML = '<span>' + esc(message) + '</span>' + (action ? '<button type="button" id="toastBtn">' + esc(action.label) + '</button>' : '');
  el.hidden = false;
  if (action) $('#toastBtn').onclick = () => { el.hidden = true; action.fn(); };
  clearTimeout(hideTimer);
  hideTimer = setTimeout(() => { el.hidden = true; el.classList.remove('delta'); }, duration || (action ? 5000 : 2800));
}

/* Soma as alterações seguidas no mesmo valor (key) para o aviso mostrar quanto mudou no total. */
const deltaAcc = { key: '', base: 0, t: 0 };
function accumulatedDelta(key, from, to) {
  const now = Date.now();
  if (!(deltaAcc.key === key && now - deltaAcc.t < MERGE_WINDOW_MS)) { deltaAcc.key = key; deltaAcc.base = from; }
  deltaAcc.t = now;
  return to - deltaAcc.base;
}

/* Ex.: "Vida: -3 (total 17)" */
export function toastDelta(label, key, from, to, suffix = '') {
  const delta = accumulatedDelta(key, from, to);
  toast(label + ': ' + signed(delta) + ' (total ' + to + ')' + suffix, { duration: 5000, delta: true });
}
