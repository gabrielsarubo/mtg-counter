/* Rolador de d20 para decidir quem começa. */
import { $, esc } from '../../util.js';
import { state } from '../../state.js';
import { openSheet } from '../sheet.js';

const ROLL_MS = 900, FLICKER_MS = 70;

let results = null;  // { playerId: 1..20 }; null quando a folha nunca foi aberta
const rolling = {};  // { playerId: true } enquanto o dado gira

function randomD20() {
  try {
    if (window.crypto?.getRandomValues) {
      // Descarta o topo do intervalo para não favorecer nenhum número.
      const a = new Uint32Array(1), limit = 4294967280;
      do { window.crypto.getRandomValues(a); } while (a[0] >= limit);
      return (a[0] % 20) + 1;
    }
  } catch (e) {}
  return Math.floor(Math.random() * 20) + 1;
}

function playerRowHTML(p) {
  const spinning = !!rolling[p.id], value = results[p.id];
  return '<div class="dice-player"><strong>' + esc(p.name) + '</strong>' +
    '<output class="' + (spinning ? 'rolling' : '') + '" data-p="' + p.id + '">' + (spinning ? randomD20() : (value || '—')) + '</output>' +
    '<button class="btn sm" data-act="roll-player" data-p="' + p.id + '"' + (spinning ? ' disabled' : '') + '>Rolar d20</button></div>';
}

function outcomeHTML() {
  const values = state.players.map((p) => results[p.id] || 0).filter(Boolean);
  if (values.length !== state.players.length) return '<p class="note">Role os dados de todos os jogadores para comparar os resultados.</p>';
  const max = Math.max(...values);
  const winners = state.players.filter((p) => results[p.id] === max).map((p) => p.name);
  return '<p class="dice-winner">' + (winners.length > 1 ? 'Empate: ' : 'Maior resultado: ') + esc(winners.join(', ')) + ' · ' + max + '</p>';
}

function render() {
  const el = $('#diceContent');
  if (!el || !results) return;
  el.innerHTML = '<div class="dice-list">' + state.players.map(playerRowHTML).join('') + '</div>' + outcomeHTML() +
    '<button class="btn primary" data-act="roll-all"' + (Object.keys(rolling).length ? ' disabled' : '') + '>Rolar para todos</button>';
}

function openDice() {
  results = {};
  openSheet('Rolador de dados · d20', '<p class="note">Cada jogador recebe um resultado de 1 a 20. O maior número decide quem começa; em caso de empate, role novamente.</p><div id="diceContent"></div>');
  render();
}

/* Sorteia já, mas mostra números aleatórios girando por ROLL_MS antes de revelar. */
function roll(pids) {
  const final = {};
  pids.forEach((id) => { final[id] = randomD20(); rolling[id] = true; });
  render();
  const flicker = setInterval(() => {
    pids.forEach((id) => {
      const el = document.querySelector('.dice-player output[data-p="' + id + '"]');
      if (el) el.textContent = randomD20();
    });
  }, FLICKER_MS);
  setTimeout(() => {
    clearInterval(flicker);
    pids.forEach((id) => { delete rolling[id]; if (results) results[id] = final[id]; });
    render();
  }, ROLL_MS);
}

export const diceActions = {
  'dice': () => openDice(),
  'roll-all': () => roll(state.players.map((p) => p.id)),
  'roll-player': (d) => { if (results && !rolling[d.p]) roll([d.p]); },
};
