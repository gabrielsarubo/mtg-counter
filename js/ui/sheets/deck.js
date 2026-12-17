/* Folha do deck: nome e cores do jogador (o painel ganha um degradê dessas cores). */
import { $, esc } from '../../util.js';
import { MANA_COLORS, MANA_COLOR_BY_KEY } from '../../config.js';
import { findPlayer } from '../../state.js';
import { dispatch } from '../../game/dispatch.js';
import { colorBarGradient } from '../../render/player.js';
import { openSheet, closeSheet } from '../sheet.js';

let draft = null; // deck em edição: { pid, colors: ['W', 'U', ...] }

const colorOrder = (key) => MANA_COLORS.indexOf(MANA_COLOR_BY_KEY[key]);

function renderColors() {
  const el = $('#dkChips');
  if (!el || !draft) return;
  el.innerHTML = MANA_COLORS.map((c) =>
    '<button type="button" class="chip" style="--pip:' + c.hex + '" aria-pressed="' + draft.colors.includes(c.key) + '" data-act="deck-color" data-k="' + c.key + '"><i class="pip"></i>' + c.name + '</button>'
  ).join('');
  const hexes = draft.colors.map((k) => MANA_COLOR_BY_KEY[k].hex);
  $('#dkPrev').style.background = hexes.length ? colorBarGradient(hexes) : 'var(--bg)';
}

/* Incolor exclui as outras cores, e vice-versa. */
function toggleColor(key) {
  const i = draft.colors.indexOf(key);
  if (i >= 0) draft.colors.splice(i, 1);
  else if (key === 'C') draft.colors = ['C'];
  else draft.colors = draft.colors.filter((x) => x !== 'C').concat(key);
  draft.colors.sort((a, b) => colorOrder(a) - colorOrder(b));
  renderColors();
}

function openDeck(pid) {
  const player = findPlayer(pid);
  if (!player) return;
  draft = { pid, colors: (player.deck?.colors || []).slice() };
  openSheet('Deck · ' + player.name, [
    '<form id="dkForm" class="field"><label class="lab" for="dkName">Nome do deck (opcional)</label>',
    '<input id="dkName" class="inp" maxlength="40" autocomplete="off" placeholder="Ex.: Goblins, Azorius Control" value="' + esc(player.deck?.name || '') + '">',
    '<span class="lab" style="margin-top:8px">Cores do deck</span><div class="chips" id="dkChips"></div><div class="dkprev" id="dkPrev"></div>',
    '<div class="row2" style="margin-top:6px"><button type="button" class="btn" data-act="deck-clear">Limpar</button><button type="submit" class="btn primary">Salvar</button></div></form>',
  ].join(''));
  renderColors();
  $('#dkForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const name = $('#dkName').value.trim().slice(0, 40), colors = draft.colors.slice();
    closeSheet();
    draft = null;
    dispatch('setDeck', pid, name, colors);
  });
}

export const deckActions = {
  'deck': (d) => openDeck(d.p),
  'deck-color': (d) => { if (draft) toggleColor(d.k); },
  'deck-clear': () => {
    if (!draft) return;
    draft.colors = [];
    $('#dkName').value = '';
    renderColors();
  },
};
