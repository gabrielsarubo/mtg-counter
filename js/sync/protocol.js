/* Mensagens entre aparelhos de uma sala.
   Convidado → anfitrião: { t:'hello', proto, clientId }, { t:'op', seq, name, args }, { t:'ping' }, { t:'bye' }
   Anfitrião → convidado: { t:'doc', doc, timer, ack }, { t:'img', cardId, data }, { t:'reject', reason }, { t:'ping' }, { t:'bye' }
   doc = a partida compartilhada; ack = última jogada (seq) daquele convidado que o anfitrião já aplicou. */
import { ROOM_CODE_ALPHABET, ROOM_CODE_LENGTH } from '../config.js';
import { state, changeLog } from '../state.js';

export function makeRoomCode(random = Math.random) {
  let code = '';
  for (let i = 0; i < ROOM_CODE_LENGTH; i++) code += ROOM_CODE_ALPHABET[Math.floor(random() * ROOM_CODE_ALPHABET.length)];
  return code;
}

/* Normaliza o que foi digitado ("ab cd" → "ABCD"); retorna null se não for um código válido. */
export function parseRoomCode(text) {
  const code = String(text || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (code.length !== ROOM_CODE_LENGTH) return null;
  return [...code].every((c) => ROOM_CODE_ALPHABET.includes(c)) ? code : null;
}

/* Partida compartilhada: sem o jogador sugerido (é de cada aparelho) e com o histórico sem as fotos (só o anfitrião desfaz). */
export function extractDoc() {
  return {
    players: state.players,
    customTypes: state.customTypes,
    startLife: state.startLife,
    hist: changeLog.map(({ label, t, pid }) => ({ label, t, pid })),
  };
}

/* ----- Validação do que chega de outro aparelho -----
   Ids, chaves e números vão direto para o HTML (data-*, value), então só aceita o formato que o app gera. */
const ID_RE = /^[A-Za-z0-9_-]{1,40}$/;
const isId = (v) => typeof v === 'string' && ID_RE.test(v);
const isInt = (v) => Number.isInteger(v) && Math.abs(v) <= 100000;
const isText = (v, max = 200) => typeof v === 'string' && v.length <= max;
const isStat = (v) => v == null || ((typeof v === 'string' || typeof v === 'number') && String(v).length <= 12);
const isImage = (v) => v === null || (typeof v === 'string' && v.startsWith('data:image/') && v.length <= 2_000_000);
const isPlainObject = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const isCardType = (v) => v === 'card' || v === 'pw';

function isValidCard(c) {
  return isPlainObject(c) && isId(c.id) && isText(c.name) && isCardType(c.type) && isText(c.imgUrl ?? '', 2000)
    && isInt(c.loyalty ?? 0) && isInt(c.startLoyalty ?? 0) && isStat(c.basePower) && isStat(c.baseToughness)
    && Array.isArray(c.show) && c.show.every(isId)
    && isPlainObject(c.counters) && Object.entries(c.counters).every(([k, n]) => isId(k) && isInt(n));
}
function isValidPlayer(p) {
  return isPlainObject(p) && isId(p.id) && isText(p.name, 60) && isInt(p.life) && (p.poison == null || isInt(p.poison))
    && (p.deck == null || (isPlainObject(p.deck) && isText(p.deck.name ?? '', 60) && Array.isArray(p.deck.colors) && p.deck.colors.every((k) => isText(k, 2))))
    && Array.isArray(p.cards) && p.cards.every(isValidCard);
}

export function isValidDoc(doc) {
  return isPlainObject(doc) && isInt(doc.startLife)
    && Array.isArray(doc.players) && doc.players.length > 0 && doc.players.every(isValidPlayer)
    && Array.isArray(doc.customTypes) && doc.customTypes.every((t) => isPlainObject(t) && isId(t.key) && isText(t.name, 40))
    && Array.isArray(doc.hist) && doc.hist.every((h) => isPlainObject(h) && isText(h.label, 600) && (h.pid == null || isId(h.pid)));
}

const isNewCard = (d) => isPlainObject(d) && isText(d.name) && isCardType(d.type) && isText(d.imgUrl ?? '', 2000)
  && (d.loyalty == null || isInt(d.loyalty)) && isStat(d.power) && isStat(d.toughness);

/* Formato dos argumentos de cada jogada que um convidado pode mandar. */
const OP_ARGS = {
  bumpCounter: [isId, isId, isInt],
  setLoyalty: [isId, isInt],
  resetCard: [isId],
  removeCard: [isId],
  renameCard: [isId, isText],
  toggleDead: [isId],
  toggleCounterVisible: [isId, isId],
  removeCounter: [isId, isId],
  createCounterType: [isId, isText, isId],
  addCard: [isId, isNewCard, isImage, isId],
  addPlayer: [isId],
  renamePlayer: [isId, isText],
  removePlayer: [isId],
  setLife: [isId, isInt],
  setPoison: [isId, isInt],
  setDeck: [isId, isText, (c) => Array.isArray(c) && c.length <= 6 && c.every((k) => isText(k, 2))],
  setStartLife: [isInt],
  newGame: [(m) => m === 'all' || m === 'cards', (ids) => Array.isArray(ids) && ids.length === 2 && ids.every(isId)],
  undo: [],
  undoPlayer: [isId],
  toggleTimer: [],
  resetTimer: [],
  setTimerLimit: [(m) => isInt(m) && m >= 0 && m <= 600],
};

export function isValidOp(msg) {
  const checks = Object.hasOwn(OP_ARGS, msg?.name) ? OP_ARGS[msg.name] : null;
  return !!checks && Number.isInteger(msg.seq) && Array.isArray(msg.args) && msg.args.length === checks.length
    && checks.every((check, i) => check(msg.args[i]));
}

/* Cronômetro entre aparelhos: tempo decorrido em vez de horários, para não depender do relógio de cada um. */
export function toWireTimer({ elapsed, startedAt, limit, ended }, now = Date.now()) {
  return { elapsed: elapsed + (startedAt ? now - startedAt : 0), running: !!startedAt, limit, ended };
}
export function fromWireTimer({ elapsed, running, limit, ended }, now = Date.now()) {
  return { elapsed, startedAt: running ? now : 0, limit, ended };
}

/* Foto de carta enviada pelo anfitrião: { t:'img', cardId, data }. */
export const isValidImageMessage = (msg) => isId(msg?.cardId) && typeof msg.data === 'string' && isImage(msg.data);

export const isValidTimer = (t) => isPlainObject(t) && Number.isFinite(t.elapsed) && t.elapsed >= 0
  && Number.isFinite(t.limit) && t.limit >= 0 && typeof t.running === 'boolean' && typeof t.ended === 'boolean';
