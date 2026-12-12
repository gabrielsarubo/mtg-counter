/* Ações sobre jogadores: entrada/saída, nome, vida, veneno, deck e nova partida. */
import { uid, clamp } from '../util.js';
import { MAX_PLAYERS, DEFAULT_START_LIFE, LETHAL_POISON } from '../config.js';
import { state, commit, commitMergeable, save, findPlayer, freshPlayerIds, UNDO_ACTION } from '../state.js';
import { renderAll, refreshLife, refreshPoison } from '../render/board.js';
import { toast, toastDelta } from '../ui/toast.js';
import { resetTimer } from '../timer.js';

export function addPlayer() {
  if (state.players.length >= MAX_PLAYERS) return;
  const names = state.players.map((p) => p.name);
  let n = state.players.length + 1;
  while (names.includes('Jogador ' + n)) n++;
  const player = { id: uid(), name: 'Jogador ' + n, life: state.startLife || DEFAULT_START_LIFE, cards: [] };
  commit('Novo jogador: ' + player.name, () => { state.players.push(player); });
  state.active = player.id;
  save(); renderAll();
}

export function renamePlayer(pid, rawName) {
  const player = findPlayer(pid);
  if (!player) return;
  const name = rawName.trim().slice(0, 24), old = player.name;
  if (!name || name === old) return;
  commit('Renomeou ' + old + ' para ' + name, () => { player.name = name; }, player.id);
  renderAll();
}

export function removePlayer(pid) {
  const player = findPlayer(pid);
  if (!player || state.players.length < 2) return;
  commit('Removeu ' + player.name, () => { state.players = state.players.filter((x) => x.id !== pid); });
  if (state.active === pid) state.active = state.players[0].id;
  save(); renderAll();
  toast(player.name + ' foi removido.', { action: UNDO_ACTION });
}

/* Toques seguidos na vida do mesmo jogador viram uma única entrada no histórico. */
export function setLife(pid, value) {
  const player = findPlayer(pid);
  if (!player) return;
  const cur = player.life, next = clamp(value, -99, 999);
  if (next === cur) { refreshLife(pid); return; }
  commitMergeable('lifeP', pid, cur, next, (from, to) => player.name + ': vida ' + from + ' → ' + to, () => { player.life = next; });
  refreshLife(pid);
  toastDelta('Vida', 'v:' + pid, cur, next);
}

export function setPoison(pid, value) {
  const player = findPlayer(pid);
  if (!player) return;
  const cur = player.poison || 0, next = clamp(value, 0, 99);
  if (next === cur) return;
  commitMergeable('poisonP', pid, cur, next, (from, to) => player.name + ': veneno ' + from + ' → ' + to, () => { player.poison = next; });
  refreshPoison(pid);
  toastDelta('Veneno', 'p:' + pid, cur, next, next >= LETHAL_POISON ? ' · derrota por veneno!' : '');
}

export function setDeck(pid, name, colors) {
  const player = findPlayer(pid);
  if (!player) return;
  const deck = (name || colors.length) ? { name, colors } : null;
  commit(player.name + ': deck ' + (deck ? (name || colors.join('')) : 'removido'), () => { player.deck = deck; }, player.id);
  renderAll();
}

export function setStartLife(life) {
  state.startLife = life;
  save();
}

/* mode 'all': volta a 2 jogadores sem nada; senão mantém os jogadores e limpa cartas, vida e veneno. */
export function newGame(mode) {
  commit('Nova partida', () => {
    if (mode === 'all') {
      const [id1, id2] = freshPlayerIds();
      state.players = [
        { id: id1, name: 'Jogador 1', life: state.startLife, cards: [] },
        { id: id2, name: 'Jogador 2', life: state.startLife, cards: [] },
      ];
      state.customTypes = [];
      state.active = state.players[0].id;
    } else {
      state.players.forEach((p) => { p.cards = []; p.life = state.startLife; p.poison = 0; });
    }
  });
  resetTimer(true);
  renderAll();
  toast('Nova partida iniciada.', { action: UNDO_ACTION });
}
