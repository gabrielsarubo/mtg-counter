/* Transporte entre abas do mesmo navegador (BroadcastChannel), sem internet.
   Usado pelos testes e ativado com ?sync=local. Mesma interface de transport-peer.js. */
const HOST_ID = 'host';
const ACCEPT_TIMEOUT_MS = 1500;

const channelName = (code) => 'mtgcm-room-' + code;
const newId = () => Math.random().toString(36).slice(2, 10);
const peerError = (type) => Object.assign(new Error(type), { type });

function makeConn(channel, selfId, otherId, onDispose) {
  const handlers = { message: [], close: [] };
  let open = true;
  const conn = {
    send(msg) { if (open) channel.postMessage({ kind: 'msg', from: selfId, to: otherId, data: msg }); },
    onMessage(fn) { handlers.message.push(fn); },
    onClose(fn) { handlers.close.push(fn); },
    close() {
      if (!open) return;
      channel.postMessage({ kind: 'close', from: selfId, to: otherId });
      conn.closed();
    },
    deliver(data) { if (open) handlers.message.forEach((fn) => fn(data)); },
    closed() {
      if (!open) return;
      open = false;
      onDispose?.();
      handlers.close.forEach((fn) => fn());
    },
  };
  return conn;
}

export function createTransport() {
  return {
    async listen(code, onConnection) {
      const channel = new BroadcastChannel(channelName(code));
      const conns = new Map();
      channel.onmessage = ({ data: m }) => {
        if (m.kind === 'connect') {
          const conn = makeConn(channel, HOST_ID, m.from, () => conns.delete(m.from));
          conns.set(m.from, conn);
          channel.postMessage({ kind: 'accept', from: HOST_ID, to: m.from });
          onConnection(conn);
        } else if (m.to === HOST_ID && m.kind === 'msg') conns.get(m.from)?.deliver(m.data);
        else if (m.to === HOST_ID && m.kind === 'close') conns.get(m.from)?.closed();
      };
      const closeAll = () => [...conns.values()].forEach((c) => c.close());
      window.addEventListener('pagehide', closeAll);
      return {
        close() {
          closeAll();
          window.removeEventListener('pagehide', closeAll);
          channel.close();
        },
      };
    },

    connect(code) {
      return new Promise((resolve, reject) => {
        const channel = new BroadcastChannel(channelName(code)), selfId = newId();
        let conn = null;
        const onPageHide = () => conn?.close();
        const timer = setTimeout(() => { channel.close(); reject(peerError('peer-unavailable')); }, ACCEPT_TIMEOUT_MS);
        channel.onmessage = ({ data: m }) => {
          if (m.to !== selfId) return;
          if (m.kind === 'accept' && !conn) {
            clearTimeout(timer);
            conn = makeConn(channel, selfId, HOST_ID, () => { window.removeEventListener('pagehide', onPageHide); channel.close(); });
            window.addEventListener('pagehide', onPageHide);
            resolve(conn);
          } else if (m.kind === 'msg') conn?.deliver(m.data);
          else if (m.kind === 'close') conn?.closed();
        };
        channel.postMessage({ kind: 'connect', from: selfId });
      });
    },
  };
}
