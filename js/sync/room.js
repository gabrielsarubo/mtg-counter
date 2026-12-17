/* Salas: vários aparelhos na mesma partida, cada jogador no próprio celular.
   Um aparelho é o anfitrião: a partida dele é a que vale. Os convidados aplicam a própria jogada na hora
   (resposta imediata) e a mandam ao anfitrião, que aplica, confirma e devolve a partida inteira a todos.
   Enquanto o convidado tem jogadas sem confirmação, ignora as partidas que chegam (evita "voltar no tempo"). */
import {
  STORAGE_KEYS, SESSION_KEYS, SYNC_PROTOCOL, BROADCAST_DELAY_MS, PENDING_ADOPT_TIMEOUT_MS,
  HEARTBEAT_MS, SILENCE_TIMEOUT_MS, RECONNECT_EVERY_MS, RECONNECT_GIVE_UP_MS,
} from '../config.js';
import { uid } from '../util.js';
import { state, findCard, findPlayer, useGameStorage, hasSavedGame, load, replaceGame, clearHistory } from '../state.js';
import { apply, setForwarder, onApplied } from '../game/dispatch.js';
import { getTimerState, applyTimerState, useTimerStorage } from '../timer.js';
import { getImage, saveImage, removeItem } from '../storage.js';
import { viewSnapshot, updateView } from '../render/update.js';
import { refreshCard } from '../render/card.js';
import { toast } from '../ui/toast.js';
import {
  extractDoc, isValidDoc, isValidOp, isValidTimer, isValidImageMessage, makeRoomCode, parseRoomCode, toWireTimer, fromWireTimer,
} from './protocol.js';

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function readSession(key) {
  try { return sessionStorage.getItem(key); } catch (e) { return null; }
}
function writeSession(key, value) {
  try {
    if (value) sessionStorage.setItem(key, value); else sessionStorage.removeItem(key);
  } catch (e) {}
}

/* ----- Transporte: conexão direta (PeerJS) ou, com ?sync=local, entre abas do mesmo navegador ----- */
let transport = null;
export function setTransport(t) { transport = t; }
async function getTransport() {
  if (!transport) {
    const local = new URLSearchParams(location.search).get('sync') === 'local';
    const mod = await (local ? import('./transport-local.js') : import('./transport-peer.js'));
    transport = mod.createTransport();
  }
  return transport;
}

/* ----- Situação da sala -----
   role: 'none' | 'host' | 'guest'; code: código da sala; guests: convidados conectados (anfitrião).
   phase do anfitrião: 'starting' | 'open'.
   phase do convidado: 'connecting' | 'open' | 'reconnecting' | 'closed' (o anfitrião encerrou) | 'lost' (não responde). */
const status = { role: 'none', code: null, phase: null, guests: 0 };
const statusListeners = [];
export const getRoomStatus = () => ({ ...status });
export function onRoomStatus(fn) { statusListeners.push(fn); }
function setStatus(patch) {
  Object.assign(status, patch);
  statusListeners.forEach((fn) => fn(getRoomStatus()));
}
const NO_ROOM = { role: 'none', code: null, phase: null, guests: 0 };

/* Link que abre o app já entrando na sala. */
export function roomLink(code = status.code) {
  return location.origin + location.pathname + location.search + '#room=' + code;
}

/* =========================== Anfitrião =========================== */
const host = {
  server: null,
  guests: new Map(), // conn → { clientId, lastSeen }
  acks: new Map(),   // clientId → última jogada (seq) aplicada
  broadcastTimer: null,
  heartbeat: null,
  wakeLock: null,
};

export async function createRoom() {
  if (status.role !== 'none') return null;
  setStatus({ role: 'host', code: null, phase: 'starting', guests: 0 });
  for (let attempt = 0; attempt < 5; attempt++) {
    const code = makeRoomCode();
    try {
      await startHosting(code);
      return code;
    } catch (err) {
      if (err?.type !== 'unavailable-id') break; // código em uso: tenta outro
    }
  }
  hostingFailed();
  return null;
}

/* Depois de recarregar a página, reabre a mesma sala; o código pode levar alguns segundos para ficar livre. */
async function resumeHosting(code) {
  setStatus({ role: 'host', code, phase: 'starting', guests: 0 });
  for (let attempt = 0; attempt < 10; attempt++) {
    try {
      await startHosting(code);
      return;
    } catch (err) {
      if (err?.type !== 'unavailable-id') break;
      await sleep(RECONNECT_EVERY_MS);
    }
  }
  hostingFailed();
}

async function startHosting(code) {
  const t = await getTransport();
  host.server = await t.listen(code, onGuestConnection);
  writeSession(SESSION_KEYS.roomHost, code);
  setStatus({ role: 'host', code, phase: 'open', guests: 0 });
  host.heartbeat = setInterval(hostHeartbeat, HEARTBEAT_MS);
  keepScreenOn();
}

function hostingFailed() {
  writeSession(SESSION_KEYS.roomHost, null);
  setStatus(NO_ROOM);
  toast('Não foi possível criar a sala. Confira a internet e tente de novo.');
}

/* Encerra a sala: os convidados são avisados e escolhem se ficam com a partida. */
export function closeRoom() {
  if (status.role !== 'host') return;
  const conns = [...host.guests.keys()];
  host.guests.clear(); // antes de fechar, para não avisar "saiu da sala" de cada um
  conns.forEach((conn) => { conn.send({ t: 'bye' }); conn.close(); });
  host.acks.clear();
  host.server?.close();
  host.server = null;
  clearInterval(host.heartbeat);
  clearTimeout(host.broadcastTimer);
  host.broadcastTimer = null;
  releaseScreen();
  writeSession(SESSION_KEYS.roomHost, null);
  setStatus(NO_ROOM);
}

function onGuestConnection(conn) {
  const peer = { clientId: null, lastSeen: Date.now() };
  host.guests.set(conn, peer);
  conn.onMessage((msg) => { peer.lastSeen = Date.now(); onGuestMessage(conn, peer, msg); });
  conn.onClose(() => {
    if (!host.guests.delete(conn) || !peer.clientId) return;
    countGuests();
    toast('Um aparelho saiu da sala.');
  });
}

/* peer = { clientId, lastSeen } do convidado nessa conexão. */
function onGuestMessage(conn, peer, msg) {
  if (msg?.t === 'hello') {
    if (msg.proto !== SYNC_PROTOCOL) {
      conn.send({ t: 'reject', reason: 'version' });
      conn.close();
      return;
    }
    const clientId = String(msg.clientId).slice(0, 40);
    // O mesmo aparelho reconectando antes de a conexão antiga cair: ela já não serve.
    let replaced = false;
    for (const [other, p] of host.guests) {
      if (other !== conn && p.clientId === clientId) { host.guests.delete(other); other.close(); replaced = true; }
    }
    peer.clientId = clientId;
    if (!host.acks.has(clientId)) host.acks.set(clientId, 0);
    conn.send(docMessage(peer));
    sendUploadedImages(conn);
    countGuests();
    if (!replaced) toast('Um aparelho entrou na sala.');
  } else if (msg?.t === 'op' && peer.clientId) {
    if (!Number.isInteger(msg.seq) || msg.seq <= host.acks.get(peer.clientId)) return; // repetida (reenviada ao reconectar)
    host.acks.set(peer.clientId, msg.seq);
    if (isValidOp(msg) && !isDuplicate(msg)) {
      try { apply(msg.name, msg.args, conn); } catch (e) {}
    }
    scheduleBroadcast(); // confirma mesmo se a jogada foi recusada
  } else if (msg?.t === 'bye') {
    conn.close();
  }
}

/* Uma jogada que cria algo com um id que já existe já foi aplicada antes (ex.: reenviada depois de o anfitrião recarregar). */
function isDuplicate({ name, args }) {
  if (name === 'addCard') return !!findCard(args[3]);
  if (name === 'addPlayer') return !!findPlayer(args[0]);
  return false;
}

function countGuests() {
  setStatus({ guests: [...host.guests.values()].filter((g) => g.clientId).length });
}

/* Toda ação aplicada no anfitrião (dele ou de um convidado) vai para todos. Fotos de cartas novas vão à parte. */
function onAppliedHere(name, args, result, source) {
  if (status.role !== 'host') return;
  scheduleBroadcast();
  if (name === 'addCard' && args[2] && result) {
    for (const [conn, g] of host.guests) if (conn !== source && g.clientId) conn.send({ t: 'img', cardId: result.card.id, data: args[2] });
  }
}

function scheduleBroadcast() {
  if (status.role !== 'host' || host.broadcastTimer) return;
  host.broadcastTimer = setTimeout(() => {
    host.broadcastTimer = null;
    for (const [conn, g] of host.guests) if (g.clientId) conn.send(docMessage(g));
  }, BROADCAST_DELAY_MS);
}

const docMessage = (peer) => ({ t: 'doc', doc: extractDoc(), timer: toWireTimer(getTimerState()), ack: host.acks.get(peer.clientId) || 0 });

/* Fotos tiradas num aparelho (as do Scryfall cada aparelho baixa sozinho). */
function sendUploadedImages(conn) {
  state.players.forEach((p) => p.cards.forEach((c) => {
    const data = c.imgUrl ? '' : getImage(c.id);
    if (data) conn.send({ t: 'img', cardId: c.id, data });
  }));
}

function hostHeartbeat() {
  const now = Date.now();
  for (const [conn, g] of host.guests) {
    if (now - g.lastSeen > SILENCE_TIMEOUT_MS) conn.close();
    else conn.send({ t: 'ping' });
  }
}

/* A partida do anfitrião é a que vale: a tela dele fica ligada enquanto a sala está aberta. */
async function keepScreenOn() {
  try {
    if (status.role === 'host' && document.visibilityState === 'visible' && (!host.wakeLock || host.wakeLock.released)) {
      host.wakeLock = await navigator.wakeLock?.request('screen');
    }
  } catch (e) {}
}
function releaseScreen() {
  try { host.wakeLock?.release(); } catch (e) {}
  host.wakeLock = null;
}

/* =========================== Convidado =========================== */
const guest = {
  conn: null,
  clientId: uid(),
  seq: 0,
  outbox: [],       // jogadas enviadas e ainda não confirmadas: { seq, name, args }
  latest: null,     // última partida recebida, ainda não aplicada
  adoptTimer: null,
  waitingBlur: false,
  heartbeat: null,
  retryTimer: null,
  lastSeen: 0,      // última mensagem do anfitrião
  lostAt: 0,        // quando a conexão caiu (para desistir depois de RECONNECT_GIVE_UP_MS)
  connectedOnce: false,
  session: 0,       // muda a cada entrada/saída: tentativas de conexão antigas são descartadas
  connecting: false,
};

/* resume: voltando depois de recarregar a página (a última partida recebida desta sala ainda está salva). */
export async function joinRoom(code, { resume = false } = {}) {
  if (status.role === 'host') return;
  if (status.role === 'guest') {
    if (status.code === code) return;
    leaveRoom();
  }
  const sameRoom = readSession(SESSION_KEYS.roomJoin) === code;
  writeSession(SESSION_KEYS.roomJoin, code);
  Object.assign(guest, { session: guest.session + 1, connecting: false, seq: 0, outbox: [], latest: null, lostAt: 0, connectedOnce: false });

  // A partida e o cronômetro da sala ficam em outras chaves; a partida própria continua salva.
  const before = viewSnapshot();
  useGameStorage(STORAGE_KEYS.roomGame);
  useTimerStorage(STORAGE_KEYS.roomTimer);
  if (sameRoom && hasSavedGame()) { load(); updateView(before); }

  setForwarder(forwardOp);
  setStatus({ role: 'guest', code, phase: resume ? 'reconnecting' : 'connecting', guests: 0 });
  connectGuest();
}

async function connectGuest() {
  clearTimeout(guest.retryTimer);
  if (status.role !== 'guest' || status.phase === 'closed' || status.phase === 'lost' || guest.connecting) return;
  const code = status.code, session = guest.session;
  const stale = () => status.role !== 'guest' || guest.session !== session; // saiu (ou trocou de sala) enquanto conectava
  let conn;
  guest.connecting = true;
  try {
    conn = await (await getTransport()).connect(code);
  } catch (err) {
    guest.connecting = false;
    if (stale()) return;
    // Primeira tentativa com um código que não existe: provavelmente digitado errado.
    if (status.phase === 'connecting' && err?.type === 'peer-unavailable') {
      toast('Sala ' + code + ' não encontrada. Confira o código.');
      leaveRoom();
      return;
    }
    if (status.phase === 'connecting') {
      toast('Não foi possível entrar na sala. Confira a internet e tente de novo.');
      leaveRoom();
      return;
    }
    retryLater();
    return;
  }
  guest.connecting = false;
  if (stale() || guest.conn) { conn.close(); return; }

  guest.conn = conn;
  guest.lastSeen = Date.now();
  guest.lostAt = 0;
  conn.onMessage((msg) => { guest.lastSeen = Date.now(); onHostMessage(msg); });
  conn.onClose(() => {
    if (guest.conn !== conn) return;
    guest.conn = null;
    clearInterval(guest.heartbeat);
    retryLater();
  });
  conn.send({ t: 'hello', proto: SYNC_PROTOCOL, clientId: guest.clientId });
  guest.outbox.forEach((op) => conn.send({ t: 'op', ...op }));
  clearInterval(guest.heartbeat);
  guest.heartbeat = setInterval(guestHeartbeat, HEARTBEAT_MS);
  setStatus({ phase: 'open' });
}

function retryLater() {
  if (status.role !== 'guest' || status.phase === 'closed' || status.phase === 'lost') return;
  if (!guest.lostAt) guest.lostAt = Date.now();
  if (Date.now() - guest.lostAt >= RECONNECT_GIVE_UP_MS) {
    setStatus({ phase: 'lost' });
    return;
  }
  if (status.phase === 'open') setStatus({ phase: 'reconnecting' });
  clearTimeout(guest.retryTimer);
  guest.retryTimer = setTimeout(connectGuest, RECONNECT_EVERY_MS);
}

/* Depois de desistir (phase 'lost'), o jogador pode tentar de novo. */
export function retryRoom() {
  if (status.role !== 'guest') return;
  guest.lostAt = 0;
  setStatus({ phase: 'reconnecting' });
  connectGuest();
}

function guestHeartbeat() {
  if (!guest.conn) return;
  if (Date.now() - guest.lastSeen > SILENCE_TIMEOUT_MS) guest.conn.close();
  else guest.conn.send({ t: 'ping' });
}

function forwardOp(name, args) {
  const op = { seq: ++guest.seq, name, args };
  guest.outbox.push(op);
  if (guest.outbox.length > 200) guest.outbox.shift();
  guest.conn?.send({ t: 'op', ...op });
}

function onHostMessage(msg) {
  switch (msg?.t) {
    case 'doc':
      if (isValidDoc(msg.doc) && isValidTimer(msg.timer) && Number.isInteger(msg.ack)) receiveDoc(msg);
      break;
    case 'img':
      if (isValidImageMessage(msg)) {
        saveImage(msg.cardId, msg.data);
        refreshCard(msg.cardId);
      }
      break;
    case 'reject':
      toast('Os aparelhos estão com versões diferentes do app. Recarregue a página nos dois e tente de novo.');
      leaveRoom();
      break;
    case 'bye':
      hostEnded();
      break;
  }
}

function receiveDoc(msg) {
  guest.latest = msg;
  guest.outbox = guest.outbox.filter((op) => op.seq > msg.ack);
  tryAdopt();
}

/* Aplica a última partida recebida, a não ser que este aparelho tenha jogadas sem confirmação
   (aí espera a confirmação, ou PENDING_ADOPT_TIMEOUT_MS) ou alguém esteja digitando um número na mesa. */
function tryAdopt(force = false) {
  const msg = guest.latest;
  if (!msg || status.role !== 'guest') return;
  if (guest.outbox.length && !force) {
    if (!guest.adoptTimer) guest.adoptTimer = setTimeout(() => { guest.adoptTimer = null; tryAdopt(true); }, PENDING_ADOPT_TIMEOUT_MS);
    return;
  }
  const typing = document.activeElement?.matches?.('.life-n, .loy-n') ? document.activeElement : null;
  if (typing) {
    if (!guest.waitingBlur) {
      guest.waitingBlur = true;
      typing.addEventListener('blur', () => { guest.waitingBlur = false; setTimeout(() => tryAdopt(force), 0); }, { once: true });
    }
    return;
  }
  clearTimeout(guest.adoptTimer);
  guest.adoptTimer = null;
  guest.latest = null;
  const before = viewSnapshot(), first = !guest.connectedOnce;
  replaceGame(msg.doc);
  applyTimerState(fromWireTimer(msg.timer));
  updateView(before);
  if (first) {
    guest.connectedOnce = true;
    toast('Conectado à sala ' + status.code + '.');
  }
}

function hostEnded() {
  const conn = guest.conn;
  guest.conn = null;
  conn?.close();
  stopGuestTimers();
  setStatus({ phase: 'closed' });
}

function stopGuestTimers() {
  clearInterval(guest.heartbeat);
  clearTimeout(guest.retryTimer);
  clearTimeout(guest.adoptTimer);
  guest.adoptTimer = null;
}

/* Sai da sala. keepGame: fica com a partida da sala (sem o histórico, que não dá para desfazer aqui);
   senão volta para a partida própria deste aparelho. */
export function leaveRoom({ keepGame = false } = {}) {
  if (status.role !== 'guest') return;
  const conn = guest.conn;
  guest.conn = null;
  conn?.send({ t: 'bye' });
  conn?.close();
  stopGuestTimers();
  setForwarder(null);
  Object.assign(guest, { session: guest.session + 1, connecting: false, seq: 0, outbox: [], latest: null, lostAt: 0, connectedOnce: false });
  writeSession(SESSION_KEYS.roomJoin, null);

  const before = viewSnapshot(), roomTimer = getTimerState();
  useGameStorage(STORAGE_KEYS.game);
  useTimerStorage(STORAGE_KEYS.timer);
  if (keepGame) {
    clearHistory(); // também salva a partida da sala como a deste aparelho
    applyTimerState(roomTimer);
  } else {
    load();
  }
  removeItem(STORAGE_KEYS.roomGame);
  removeItem(STORAGE_KEYS.roomTimer);
  updateView(keepGame ? before : null);
  setStatus(NO_ROOM);
}

/* =========================== Início =========================== */
function onVisibilityChange() {
  if (document.visibilityState !== 'visible') return;
  if (status.role === 'host') keepScreenOn();
  if (status.role !== 'guest') return;
  // O celular dormiu: a conexão pode ter caído sem aviso.
  if (guest.conn && Date.now() - guest.lastSeen > SILENCE_TIMEOUT_MS) guest.conn.close();
  else if (!guest.conn && status.phase === 'reconnecting') connectGuest();
}

/* Liga as salas e volta para a sala desta aba (ou entra pela do link #room=CÓDIGO). */
export function initRooms() {
  onApplied(onAppliedHere);
  document.addEventListener('visibilitychange', onVisibilityChange);

  const linkCode = parseRoomCode(new URLSearchParams(location.hash.slice(1)).get('room'));
  if (linkCode) history.replaceState(null, '', location.pathname + location.search);
  const hostCode = readSession(SESSION_KEYS.roomHost), joinCode = readSession(SESSION_KEYS.roomJoin);
  if (hostCode) resumeHosting(hostCode);
  else if (linkCode) joinRoom(linkCode, { resume: linkCode === joinCode });
  else if (joinCode) joinRoom(joinCode, { resume: true });
}
