/* Ações sobre jogadores: entrada/saída, nome, vida, veneno, deck e nova partida. Só mudam a partida e retornam o que mudou;
   redesenhar e avisar fica com js/game/dispatch.js. */
import { uid, clamp } from '../util.js';
import { MAX_PLAYERS, DEFAULT_START_LIFE } from '../config.js';
import { state, commit, commitMergeable, save, findPlayer, freshPlayerIds } from '../state.js';
import { resetTimerState } from '../timer.js';

/* id: id do novo jogador (quem chama pode escolher; senão é gerado). Retorna { player } ou null. */
export function addPlayer(id = uid()) {
  if (state.players.length >= MAX_PLAYERS) return null;
  const names = state.players.map((p) => p.name);
  let n = state.players.length + 1;
  while (names.includes('Jogador ' + n)) n++;
  const player = { id, name: 'Jogador ' + n, life: state.startLife || DEFAULT_START_LIFE, cards: [] };
  commit('Novo jogador: ' + player.name, () => { state.players.push(player); });
  return { player };
}

export function renamePlayer(pid, rawName) {
  const player = findPlayer(pid);
  if (!player) return null;
  const name = rawName.trim().slice(0, 24), old = player.name;
  if (!name || name === old) return null;
  commit('Renomeou ' + old + ' para ' + name, () => { player.name = name; }, player.id);
  return { player };
}

export function removePlayer(pid) {
  const player = findPlayer(pid);
  if (!player || state.players.length < 2) return null;
  commit('Removeu ' + player.name, () => { state.players = state.players.filter((x) => x.id !== pid); });
  if (state.active === pid) { state.active = state.players[0].id; save(); }
  return { player };
}

/* Toques seguidos na vida do mesmo jogador viram uma única entrada no histórico. Retorna { from, to } ou null se nada mudou. */
export function setLife(pid, value) {
  const player = findPlayer(pid);
  if (!player) return null;
  const cur = player.life, next = clamp(value, -99, 999);
  if (next === cur) return null;
  commitMergeable('lifeP', pid, cur, next, (from, to) => player.name + ': vida ' + from + ' → ' + to, () => { player.life = next; });
  return { from: cur, to: next };
}

/* Retorna { from, to } ou null se nada mudou. */
export function setPoison(pid, value) {
  const player = findPlayer(pid);
  if (!player) return null;
  const cur = player.poison || 0, next = clamp(value, 0, 99);
  if (next === cur) return null;
  commitMergeable('poisonP', pid, cur, next, (from, to) => player.name + ': veneno ' + from + ' → ' + to, () => { player.poison = next; });
  return { from: cur, to: next };
}

export function setDeck(pid, name, colors) {
  const player = findPlayer(pid);
  if (!player) return null;
  const deck = (name || colors.length) ? { name, colors } : null;
  commit(player.name + ': deck ' + (deck ? (name || colors.join('')) : 'removido'), () => { player.deck = deck; }, player.id);
  return { player };
}

export function setStartLife(life) {
  state.startLife = life;
  save();
  return { life };
}

/* mode 'all': volta a 2 jogadores sem nada; senão mantém os jogadores e limpa cartas, vida e veneno.
   ids: ids dos 2 jogadores novos no modo 'all' (quem chama pode escolher; senão são gerados). Também zera o cronômetro. */
export function newGame(mode, ids = freshPlayerIds()) {
  commit('Nova partida', () => {
    if (mode === 'all') {
      const [id1, id2] = ids;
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
  resetTimerState();
  return { mode };
}
