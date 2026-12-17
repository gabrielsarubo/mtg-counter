/* Rooms: one device hosts the game, the others join with the code. Uses a fake transport (no network). */
import { describe, it, expect, vi } from 'vitest';
import { bootApp, savedGame, makeSave, makePlayer, makeCard, $, click, toastText, lifeOf } from '../helpers.js';

const clone = (v) => JSON.parse(JSON.stringify(v));

/* One end of a connection: records what this device sent; receive() plays a message from the other side. */
function fakeConn() {
  const handlers = { message: [], close: [] };
  const conn = {
    sent: [],
    closed: false,
    send(msg) { if (!conn.closed) conn.sent.push(clone(msg)); },
    onMessage(fn) { handlers.message.push(fn); },
    onClose(fn) { handlers.close.push(fn); },
    close() {
      if (conn.closed) return;
      conn.closed = true;
      handlers.close.forEach((fn) => fn());
    },
    receive(msg) { handlers.message.forEach((fn) => fn(clone(msg))); },
    last(type) { return conn.sent.filter((m) => m.t === type).at(-1); },
  };
  return conn;
}

function fakeTransport() {
  const t = {
    code: null,
    onConnection: null,
    guestConn: null,
    connectError: null,
    async listen(code, onConnection) {
      t.code = code;
      t.onConnection = onConnection;
      return { close() { t.code = null; } };
    },
    async connect() {
      if (t.connectError) throw t.connectError;
      // hold: the connection only opens when the test calls t.release().
      if (t.hold) await new Promise((resolve) => { t.release = resolve; });
      t.guestConn = fakeConn();
      return t.guestConn;
    },
    /* Another device joins this host. */
    guestJoins(clientId = 'g1', proto = 1) {
      const conn = fakeConn();
      t.onConnection(conn);
      conn.receive({ t: 'hello', proto, clientId });
      return conn;
    },
  };
  return t;
}

async function boot(options) {
  const app = await bootApp(options);
  const room = await import('../../js/sync/room.js');
  const protocol = await import('../../js/sync/protocol.js');
  const transport = fakeTransport();
  room.setTransport(transport);
  return { app, room, protocol, transport };
}

const flush = async () => { for (let i = 0; i < 10; i++) await Promise.resolve(); };

const ownGame = () => makeSave([makePlayer('a', 'Ana', { cards: [makeCard('bear', 'Urso')] }), makePlayer('b', 'Bia')]);
const hostDoc = (extra = {}) => ({
  players: [makePlayer('h1', 'Hugo', { life: 30 }), makePlayer('h2', 'Iris')],
  customTypes: [], startLife: 20, hist: [], ...extra,
});
const STOPPED = { elapsed: 0, running: false, limit: 0, ended: false };
const docMsg = (doc = hostDoc(), ack = 0, timer = STOPPED) => ({ t: 'doc', doc, timer, ack });

describe('protocol', () => {
  it('room codes use 4 unambiguous characters; typed codes are normalized', async () => {
    const { protocol } = await boot();
    const code = protocol.makeRoomCode();
    expect(code).toMatch(/^[ABCDEFGHJKMNPQRSTUVWXYZ2-9]{4}$/);
    expect(protocol.parseRoomCode(' ab-cd ')).toBe('ABCD');
    expect(protocol.parseRoomCode('AB0D')).toBeNull();
    expect(protocol.parseRoomCode('ABC')).toBeNull();
  });

  it('the timer travels as elapsed time, not clock times', async () => {
    const { protocol } = await boot();
    const wire = protocol.toWireTimer({ elapsed: 1000, startedAt: 5000, limit: 0, ended: false }, 8000);
    expect(wire).toEqual({ elapsed: 4000, running: true, limit: 0, ended: false });
    expect(protocol.fromWireTimer(wire, 100)).toEqual({ elapsed: 4000, startedAt: 100, limit: 0, ended: false });
  });

  it('accepts only moves in the expected shape', async () => {
    const { protocol } = await boot();
    const ok = (name, args) => protocol.isValidOp({ seq: 1, name, args });
    expect(ok('setLife', ['a', 12])).toBe(true);
    expect(ok('addCard', ['a', { name: 'Goblin', type: 'card' }, null, 'c1'])).toBe(true);
    expect(ok('setLife', ['"><img src=x>', 12])).toBe(false);
    expect(ok('setLife', ['a', '12'])).toBe(false);
    expect(ok('setLife', ['a'])).toBe(false);
    expect(ok('addCard', ['a', { name: 'X', type: 'card' }, 'javascript:alert(1)', 'c1'])).toBe(false);
    expect(ok('__proto__', [])).toBe(false);
    expect(ok('pruneUnusedImages', [])).toBe(false);
  });
});

describe('host', () => {
  it('creates a room and remembers it for a reload of this tab', async () => {
    const { room, protocol, transport } = await boot();
    const code = await room.createRoom();
    expect(protocol.parseRoomCode(code)).toBe(code);
    expect(transport.code).toBe(code);
    expect(room.getRoomStatus()).toEqual({ role: 'host', code, phase: 'open', guests: 0 });
    expect(sessionStorage.getItem('mtgcm:room-host')).toBe(code);
    expect($('#roomBadge').hidden).toBe(false);
    expect($('#roomBadge b').textContent).toBe('Sala ' + code + ' · 0');
  });

  it('sends its game to a device that joins, without the suggested player or history snapshots', async () => {
    const { app, room, transport } = await boot({ saved: ownGame() });
    app.dispatch('setLife', 'a', 15);
    await room.createRoom();
    const guest = transport.guestJoins();
    const { doc, ack } = guest.last('doc');
    expect(doc.players[0].life).toBe(15);
    expect(doc).not.toHaveProperty('active');
    expect(doc.hist).toEqual([{ label: 'Ana: vida 20 → 15', t: expect.any(Number), pid: 'a' }]);
    expect(ack).toBe(0);
    expect(room.getRoomStatus().guests).toBe(1);
    expect(toastText()).toBe('Um aparelho entrou na sala.');
  });

  it("applies a guest's move without toasts and confirms it to that guest", async () => {
    const { room, transport } = await boot({ saved: ownGame() });
    await room.createRoom();
    const guest = transport.guestJoins();
    guest.receive({ t: 'op', seq: 1, name: 'setLife', args: ['a', 12] });
    expect(lifeOf('a')).toBe(12);
    expect(toastText()).not.toContain('Vida');

    vi.advanceTimersByTime(50);
    expect(guest.last('doc').ack).toBe(1);
    expect(guest.last('doc').doc.players[0].life).toBe(12);
  });

  it('ignores repeated or malformed moves, but still confirms them', async () => {
    const { room, transport } = await boot({ saved: ownGame() });
    await room.createRoom();
    const guest = transport.guestJoins();
    guest.receive({ t: 'op', seq: 1, name: 'setLife', args: ['a', 12] });
    guest.receive({ t: 'op', seq: 1, name: 'setLife', args: ['a', 5] });
    guest.receive({ t: 'op', seq: 2, name: 'setLife', args: ['"><b>x</b>', 3] });
    guest.receive({ t: 'op', seq: 3, name: 'constructor', args: [] });
    expect(lifeOf('a')).toBe(12);
    vi.advanceTimersByTime(50);
    expect(guest.last('doc').ack).toBe(3);
  });

  it('sends its own changes to every guest', async () => {
    const { app, room, transport } = await boot({ saved: ownGame() });
    await room.createRoom();
    const [g1, g2] = [transport.guestJoins('g1'), transport.guestJoins('g2')];
    app.dispatch('bumpCounter', 'bear', 'p1p1', 2);
    vi.advanceTimersByTime(50);
    for (const g of [g1, g2]) expect(g.last('doc').doc.players[0].cards[0].counters.p1p1).toBe(2);
  });

  it("passes a guest's card photo on to the other guests", async () => {
    const { app, room, transport } = await boot({ saved: ownGame() });
    await room.createRoom();
    const [g1, g2] = [transport.guestJoins('g1'), transport.guestJoins('g2')];
    g1.receive({ t: 'op', seq: 1, name: 'addCard', args: ['b', { name: 'Foto', type: 'card' }, 'data:image/jpeg;base64,AAA', 'c9'] });
    expect(app.findCard('c9').player.id).toBe('b');
    expect(g2.last('img')).toEqual({ t: 'img', cardId: 'c9', data: 'data:image/jpeg;base64,AAA' });
    expect(g1.last('img')).toBeUndefined();

    // A device that joins later gets the photo too.
    expect(transport.guestJoins('g3').last('img')).toEqual({ t: 'img', cardId: 'c9', data: 'data:image/jpeg;base64,AAA' });
  });

  it('turns away a device running another version of the app', async () => {
    const { room, transport } = await boot();
    await room.createRoom();
    const guest = transport.guestJoins('old', 999);
    expect(guest.last('reject')).toEqual({ t: 'reject', reason: 'version' });
    expect(guest.closed).toBe(true);
    expect(room.getRoomStatus().guests).toBe(0);
  });

  it('counts guests that leave, and tells everyone when the room closes', async () => {
    const { room, transport } = await boot();
    await room.createRoom();
    const [g1, g2] = [transport.guestJoins('g1'), transport.guestJoins('g2')];
    g1.receive({ t: 'bye' });
    expect(room.getRoomStatus().guests).toBe(1);
    expect(toastText()).toBe('Um aparelho saiu da sala.');

    room.closeRoom();
    expect(g2.last('bye')).toEqual({ t: 'bye' });
    expect(room.getRoomStatus()).toEqual({ role: 'none', code: null, phase: null, guests: 0 });
    expect(sessionStorage.getItem('mtgcm:room-host')).toBeNull();
    expect(transport.code).toBeNull();
  });

  it('drops a guest that has gone silent', async () => {
    const { room, transport } = await boot();
    await room.createRoom();
    const guest = transport.guestJoins();
    vi.advanceTimersByTime(20_000);
    expect(guest.closed).toBe(true);
    expect(room.getRoomStatus().guests).toBe(0);
  });
});

describe('guest', () => {
  async function joined(options) {
    const ctx = await boot({ saved: ownGame(), ...options });
    await ctx.room.joinRoom('ABCD');
    await flush();
    ctx.host = ctx.transport.guestConn;
    ctx.host.receive(docMsg());
    return ctx;
  }

  it("shows the host's game and keeps its own game saved", async () => {
    const { room, host } = await joined();
    expect(host.sent[0]).toEqual({ t: 'hello', proto: 1, clientId: expect.any(String) });
    expect(room.getRoomStatus()).toEqual({ role: 'guest', code: 'ABCD', phase: 'open', guests: 0 });
    expect(lifeOf('h1')).toBe(30);
    expect($('.pan[data-player="a"]')).toBeNull();
    expect(toastText()).toBe('Conectado à sala ABCD.');
    expect(savedGame().state.players.map((p) => p.name)).toEqual(['Ana', 'Bia']);
    expect(JSON.parse(localStorage.getItem('mtgcm:room-game:v1')).state.players[0].name).toBe('Hugo');
  });

  it('shows its own move at once and ignores older games until the host confirms it', async () => {
    const { app, host } = await joined();
    app.dispatch('setLife', 'h1', 25);
    expect(lifeOf('h1')).toBe(25);
    expect(host.last('op')).toEqual({ t: 'op', seq: 1, name: 'setLife', args: ['h1', 25] });

    host.receive(docMsg(hostDoc({ players: [makePlayer('h1', 'Hugo', { life: 30 }), makePlayer('h2', 'Iris', { life: 10 })] }), 0));
    expect(lifeOf('h1')).toBe(25);

    host.receive(docMsg(hostDoc({ players: [makePlayer('h1', 'Hugo', { life: 25 }), makePlayer('h2', 'Iris', { life: 10 })] }), 1));
    expect(lifeOf('h1')).toBe(25);
    expect(lifeOf('h2')).toBe(10);
  });

  it("takes the host's game after a few seconds even without the confirmation", async () => {
    const { app, host } = await joined();
    app.dispatch('setLife', 'h1', 25);
    host.receive(docMsg(hostDoc(), 0));
    expect(lifeOf('h1')).toBe(25);
    vi.advanceTimersByTime(3000);
    expect(lifeOf('h1')).toBe(30);
  });

  it('quick taps go to the host in order', async () => {
    const { host } = await joined();
    for (let i = 0; i < 3; i++) click('[data-act="life"][data-p="h1"][data-d="-1"]');
    expect(host.sent.filter((m) => m.t === 'op').map((m) => [m.seq, m.args[1]])).toEqual([[1, 29], [2, 28], [3, 27]]);
  });

  it('new cards and players get the same id here and on the host', async () => {
    const { app, host } = await joined();
    app.dispatch('addCard', 'h1', { name: 'Goblin', type: 'card' });
    expect(host.last('op').args[3]).toBe(app.findPlayer('h1').cards[0].id);
    app.dispatch('addPlayer');
    expect(host.last('op').args[0]).toBe(app.state.players[2].id);
  });

  it('undo is left to the host, which has the history snapshots', async () => {
    const { app, host } = await joined();
    host.receive(docMsg(hostDoc({ hist: [{ label: 'Hugo: vida 32 → 30', t: 1, pid: 'h1' }] })));
    app.dispatch('undo');
    expect(host.last('op')).toMatchObject({ name: 'undo', args: [] });
    expect(lifeOf('h1')).toBe(30);
    expect(toastText()).toBe('Desfeito: Hugo: vida 32 → 30');
    expect($('.pundo[data-p="h1"]').disabled).toBe(false);
  });

  it('follows the host timer', async () => {
    const { host } = await joined();
    host.receive(docMsg(hostDoc(), 0, { elapsed: 60_000, running: true, limit: 0, ended: false }));
    expect($('#timerValue').textContent).toBe('01:00');
    vi.advanceTimersByTime(5000);
    expect($('#timerValue').textContent).toBe('01:05');
  });

  it('shows photos sent by the host', async () => {
    const { host } = await joined();
    host.receive(docMsg(hostDoc({ players: [makePlayer('h1', 'Hugo', { cards: [makeCard('c1', 'Foto')] }), makePlayer('h2', 'Iris')] })));
    host.receive({ t: 'img', cardId: 'c1', data: 'data:image/jpeg;base64,BBB' });
    expect($('.card[data-card="c1"] img').getAttribute('src')).toBe('data:image/jpeg;base64,BBB');
  });

  it('ignores a game or photo with unexpected content', async () => {
    const { host } = await joined();
    host.receive(docMsg(hostDoc({ players: [makePlayer('"><img src=x>', 'X')] })));
    expect(lifeOf('h1')).toBe(30);
    host.receive({ t: 'img', cardId: '"]x', data: 'data:image/jpeg;base64,BBB' });
    expect(localStorage.getItem('mtgcm:img:"]x')).toBeNull();
  });

  it('leaving while still connecting drops that connection', async () => {
    const { room, transport } = await boot({ saved: ownGame() });
    transport.hold = true;
    await room.joinRoom('ABCD');
    room.leaveRoom();
    transport.release();
    await flush();
    expect(transport.guestConn.closed).toBe(true);
    expect(room.getRoomStatus().role).toBe('none');
  });

  it('reconnects when the connection drops and resends unconfirmed moves', async () => {
    const { app, room, transport, host } = await joined();
    host.close();
    expect(room.getRoomStatus().phase).toBe('reconnecting');
    app.dispatch('setLife', 'h1', 22);

    vi.advanceTimersByTime(2000);
    await flush();
    const again = transport.guestConn;
    expect(again).not.toBe(host);
    expect(again.sent.map((m) => m.t)).toEqual(['hello', 'op']);
    expect(again.last('op')).toMatchObject({ seq: 1, args: ['h1', 22] });
    expect(room.getRoomStatus().phase).toBe('open');
  });

  it('leaving brings back its own game', async () => {
    const { room, host } = await joined();
    room.leaveRoom();
    expect(host.last('bye')).toEqual({ t: 'bye' });
    expect(room.getRoomStatus().role).toBe('none');
    expect(lifeOf('a')).toBe(20);
    expect($('.pan[data-player="h1"]')).toBeNull();
    expect(localStorage.getItem('mtgcm:room-game:v1')).toBeNull();
    expect(sessionStorage.getItem('mtgcm:room-join')).toBeNull();
  });

  it('when the host closes the room, offers to keep the game', async () => {
    const { room, host } = await joined();
    host.receive(docMsg(hostDoc({ hist: [{ label: 'Hugo: vida 32 → 30', t: 1, pid: 'h1' }] })));
    host.receive({ t: 'bye' });
    expect(room.getRoomStatus().phase).toBe('closed');
    expect($('#sheetTitle').textContent).toBe('Jogar em vários aparelhos');

    click('[data-act="room-keep"]');
    expect(room.getRoomStatus().role).toBe('none');
    expect(savedGame().state.players.map((p) => p.name)).toEqual(['Hugo', 'Iris']);
    expect(savedGame().hist).toEqual([]);
    expect(lifeOf('h1')).toBe(30);
  });

  it('a code with no room behind it goes back to its own game', async () => {
    const { room, transport } = await boot({ saved: ownGame() });
    transport.connectError = Object.assign(new Error('no room'), { type: 'peer-unavailable' });
    await room.joinRoom('WXYZ');
    await flush();
    expect(room.getRoomStatus().role).toBe('none');
    expect(toastText()).toBe('Sala WXYZ não encontrada. Confira o código.');
    expect(lifeOf('a')).toBe(20);
  });
});

describe('room sheet', () => {
  it('creates a room from the sheet and shows its code', async () => {
    const { room } = await boot();
    click('.hdr [data-act="room"]');
    click('[data-act="room-create"]');
    await flush();
    expect($('.room-code').textContent).toBe(room.getRoomStatus().code);
    expect($('.room-count').textContent).toBe('Nenhum aparelho conectado ainda');
  });

  it('joins by typing a code', async () => {
    const { room } = await boot();
    click('.hdr [data-act="room"]');
    $('#roomCode').value = 'ab cd';
    $('#roomJoinForm').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await flush();
    expect(room.getRoomStatus()).toMatchObject({ role: 'guest', code: 'ABCD' });
    expect($('.room-status').textContent).toContain('Conectado à sala ABCD');
  });

  it('the hexagon menu shows the room', async () => {
    const { room } = await boot({ phone: true });
    await room.joinRoom('ABCD');
    await flush();
    click('.hex');
    expect($('#sheet [data-act="room"]').textContent).toBe('📱 Sala ABCD · conectado');
  });
});
