/* Folha de marcadores de uma carta: mostrar/ocultar tipos e criar novos. */
import { $, esc } from '../../util.js';
import { findCard, counterTypes } from '../../state.js';
import { toggleCounterVisible, removeCounter, createCounterType } from '../../actions/cards.js';
import { openSheet } from '../sheet.js';

function renderChips(cardId) {
  const found = findCard(cardId), el = $('#chips');
  if (!found || !el) return;
  const { card } = found;
  el.innerHTML = counterTypes().map((t) => {
    const visible = card.show.includes(t.key), v = card.counters[t.key] || 0;
    return '<button type="button" class="chip" style="--pip:' + t.pip + '" aria-pressed="' + visible + '" data-act="toggle-type" data-card="' + cardId + '" data-key="' + t.key + '"><i class="pip"></i>' + esc(t.name) + (v > 0 ? '<span class="n">' + v + '</span>' : '') + '</button>';
  }).join('');
}

function openMarkers(cardId) {
  const found = findCard(cardId);
  if (!found) return;
  openSheet('Marcadores · ' + found.card.name, [
    '<div><span class="lab">Toque para mostrar ou ocultar na carta</span><div class="chips" id="chips"></div></div>',
    '<form id="typeForm" class="field" data-card="' + cardId + '"><label class="lab" for="newType">Novo tipo de marcador</label>',
    '<div class="row2"><input id="newType" class="inp" maxlength="24" placeholder="Ex.: Fervor, Lealdade, Dreno" autocomplete="off"><button class="btn primary" type="submit">Criar</button></div></form>',
    '<p class="note">Um marcador só pode ser ocultado quando estiver em zero.</p>',
  ].join(''));
  renderChips(cardId);
  $('#typeForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const input = $('#newType');
    createCounterType(cardId, input.value);
    input.value = '';
    renderChips(cardId);
  });
}

export const markerActions = {
  'markers': (d) => openMarkers(d.card),
  'toggle-type': (d) => { toggleCounterVisible(d.card, d.key); renderChips(d.card); },
  // O × fica na própria carta; se a folha de marcadores estiver aberta, ela é atualizada também.
  'rm-counter': (d) => { removeCounter(d.card, d.key); renderChips(d.card); },
};
