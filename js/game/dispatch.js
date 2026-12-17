/* Ponto único de entrada para mudar a partida.
   dispatch(nome, ...args): roda a ação, redesenha o que mudou (updateView) e dá o retorno a quem tocou
   (avisos, Desfazer, cartas recentes, jogador sugerido). Retorna o que a ação retornou.
   Numa sala, o convidado também manda a jogada para o anfitrião (ver js/sync/room.js). */
import { LETHAL_POISON } from '../config.js';
import { uid } from '../util.js';
import { state, changeLog, save, undo, undoPlayer, lastChangeIndexFor, freshPlayerIds } from '../state.js';
import * as cards from '../actions/cards.js';
import * as players from '../actions/players.js';
import { toggleTimer, resetTimerState, setTimerLimit } from '../timer.js';
import { rememberRecentCard } from '../storage.js';
import { viewSnapshot, updateView } from '../render/update.js';
import { refreshLife } from '../render/board.js';
import { refreshCard } from '../render/card.js';
import { toast, toastDelta } from '../ui/toast.js';

/* Ações que mudam a partida (ou o cronômetro). Não mexem na tela. */
const ACTIONS = {
  bumpCounter: cards.bumpCounter,
  setLoyalty: cards.setLoyalty,
  resetCard: cards.resetCard,
  removeCard: cards.removeCard,
  renameCard: cards.renameCard,
  toggleDead: cards.toggleDead,
  toggleCounterVisible: cards.toggleCounterVisible,
  removeCounter: cards.removeCounter,
  createCounterType: cards.createCounterType,
  addCard: cards.addCard,

  addPlayer: players.addPlayer,
  renamePlayer: players.renamePlayer,
  removePlayer: players.removePlayer,
  setLife: players.setLife,
  setPoison: players.setPoison,
  setDeck: players.setDeck,
  setStartLife: players.setStartLife,
  newGame: players.newGame,

  undo,
  undoPlayer,

  toggleTimer,
  resetTimer: resetTimerState,
  setTimerLimit,
};

/* Ação "Desfazer" dos avisos. */
const UNDO = { label: 'Desfazer', fn: () => dispatch('undo') };

/* Retorno para quem tocou, só neste aparelho. Recebe (resultado da ação, argumentos). */
const FEEDBACK = {
  bumpCounter: (r, [cardId, key]) => { if (r) toastDelta(r.type.name, 'c:' + cardId + ':' + key, r.from, r.to); },
  // Valor digitado que não muda nada (ex.: acima do máximo) volta a mostrar o valor atual.
  setLoyalty: (r, [cardId]) => { if (r) toastDelta('Lealdade', 'l:' + cardId, r.from, r.to); else refreshCard(cardId); },
  resetCard: (r) => { if (r) toast('Marcadores de ' + r.card.name + ' zerados.', { action: UNDO }); },
  removeCard: (r) => { if (r) toast(r.card.name + ' saiu da mesa.', { action: UNDO }); },
  removeCounter: (r) => { if (r) toast('Contador ' + r.type.name + ' removido de ' + r.card.name + '.', { action: UNDO }); },
  addCard: (r) => {
    rememberRecentCard(r.card);
    if (state.active !== 'all') { state.active = r.player.id; save(); }
    if (!r.imageSaved) toast('Sem espaço para guardar a imagem. A carta foi adicionada sem ela.');
  },

  addPlayer: (r) => { if (r) { state.active = r.player.id; save(); } },
  removePlayer: (r) => { if (r) toast(r.player.name + ' foi removido.', { action: UNDO }); },
  setLife: (r, [pid]) => { if (r) toastDelta('Vida', 'v:' + pid, r.from, r.to); else refreshLife(pid); },
  setPoison: (r, [pid]) => { if (r) toastDelta('Veneno', 'p:' + pid, r.from, r.to, r.to >= LETHAL_POISON ? ' · derrota por veneno!' : ''); },
  newGame: () => toast('Nova partida iniciada.', { action: UNDO }),

  undo: (entry) => { if (entry) toast('Desfeito: ' + entry.label); },
  undoPlayer: (entry) => { if (entry) toast('Desfeito: ' + entry.label); },

  toggleTimer: (r) => { if (!r) toast('Tempo esgotado. Zere o cronômetro (↺) ou resete a partida para recomeçar.'); },
  resetTimer: () => toast('Cronômetro zerado.'),
  setTimerLimit: (r, [min]) => {
    if (!r) toast('O tempo já decorrido é maior que esse limite. Zere o cronômetro ou escolha mais minutos.');
    else toast(min ? 'Temporizador de ' + min + ' min definido.' : 'Limite removido.');
  },
};

export const isAction = (name) => Object.hasOwn(ACTIONS, name);

/* Avisados depois de cada ação aplicada: (nome, args, resultado, origem). origem = null quando foi neste aparelho. */
const appliedListeners = [];
export function onApplied(fn) { appliedListeners.push(fn); }

/* Roda a ação e redesenha, sem o retorno para quem tocou. source: de onde veio (outro aparelho), ou null. */
export function apply(name, args, source = null) {
  if (!isAction(name)) throw new Error('Unknown action: ' + name);
  const before = viewSnapshot();
  const result = ACTIONS[name](...args);
  updateView(before);
  appliedListeners.forEach((fn) => fn(name, args, result, source));
  return result;
}

/* Convidado de uma sala: recebe (nome, args) de cada jogada deste aparelho para mandar ao anfitrião. */
let forward = null;
export function setForwarder(fn) { forward = fn; }

/* Desfazer precisa das fotos do histórico, que só o anfitrião tem: o convidado só manda o pedido. */
const HOST_ONLY = new Set(['undo', 'undoPlayer']);

/* Ids novos são escolhidos aqui, para a jogada criar a mesma carta (ou jogador) em todos os aparelhos. */
function withIds(name, args) {
  const a = args.slice();
  if (name === 'addPlayer') a[0] ??= uid();
  else if (name === 'addCard') { a[2] ??= null; a[3] ??= uid(); }
  else if (name === 'createCounterType') a[2] ??= 'c_' + uid();
  else if (name === 'newGame') a[1] ??= freshPlayerIds();
  return a;
}

export function dispatch(name, ...rawArgs) {
  const args = withIds(name, rawArgs);
  if (forward && HOST_ONLY.has(name)) {
    const entry = name === 'undo' ? changeLog[changeLog.length - 1] : changeLog[lastChangeIndexFor(args[0])];
    if (!entry) return null;
    forward(name, args);
    toast('Desfeito: ' + entry.label);
    return null;
  }
  const result = apply(name, args);
  FEEDBACK[name]?.(result, args);
  if (forward && result) forward(name, args);
  return result;
}
