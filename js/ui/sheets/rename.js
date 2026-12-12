/* Folha para renomear uma carta manual ou um jogador. */
import { $, esc } from '../../util.js';
import { findCard, findPlayer } from '../../state.js';
import { renameCard } from '../../actions/cards.js';
import { renamePlayer } from '../../actions/players.js';
import { openSheet, closeSheet } from '../sheet.js';

function openRename(kind, id) {
  const target = kind === 'card' ? findCard(id)?.card : findPlayer(id);
  if (!target) return;
  openSheet(kind === 'card' ? 'Editar nome da carta' : 'Renomear jogador', [
    '<form id="rnForm" class="field"><label class="lab" for="rn">Nome</label><input id="rn" class="inp" maxlength="60" autocomplete="off" required value="' + esc(target.name) + '">',
    '<div class="row2" style="margin-top:6px"><button type="button" class="btn" data-act="close">Cancelar</button><button type="submit" class="btn primary">Salvar</button></div></form>',
  ].join(''));
  $('#rnForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const name = $('#rn').value;
    closeSheet();
    if (kind === 'card') renameCard(id, name); else renamePlayer(id, name);
  });
  setTimeout(() => { const input = $('#rn'); if (input) { input.focus(); input.select(); } }, 60);
}

export const renameActions = {
  'rename': (d) => openRename('card', d.card),
  'rename-player': (d) => openRename('player', d.p),
};
