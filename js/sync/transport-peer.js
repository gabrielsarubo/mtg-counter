/* Conexão direta entre aparelhos (WebRTC) com PeerJS, carregado do CDN só quando uma sala é aberta.
   O servidor gratuito do PeerJS só apresenta os aparelhos; a partida vai direto de um para o outro.

   Interface comum dos transportes (ver também transport-local.js):
     listen(code, onConnection) → Promise<{ close() }>   rejeita com err.type === 'unavailable-id' se o código já está em uso
     connect(code)              → Promise<conn>          rejeita com err.type === 'peer-unavailable' se não há sala com esse código
     conn = { send(msg), onMessage(fn), onClose(fn), close() } */
import { PEERJS_URL, PEER_ID_PREFIX, CONNECT_TIMEOUT_MS } from '../config.js';

let PeerClass = null;
async function loadPeer() {
  if (!PeerClass) {
    const mod = await import(PEERJS_URL);
    PeerClass = mod.Peer || mod.default;
  }
  return PeerClass;
}

const peerError = (type) => Object.assign(new Error(type), { type });

function wrap(dc, onDispose) {
  const handlers = { message: [], close: [] };
  let open = true;
  const finish = () => {
    if (!open) return;
    open = false;
    onDispose?.();
    handlers.close.forEach((fn) => fn());
  };
  dc.on('data', (data) => { if (open) handlers.message.forEach((fn) => fn(data)); });
  dc.on('close', finish);
  dc.on('error', finish);
  return {
    send(msg) {
      if (!open || !dc.open) return;
      try { dc.send(msg); } catch (e) { finish(); }
    },
    onMessage(fn) { handlers.message.push(fn); },
    onClose(fn) { handlers.close.push(fn); },
    close() {
      if (!open) return;
      try { dc.close(); } catch (e) {}
      finish();
    },
  };
}

export function createTransport() {
  return {
    async listen(code, onConnection) {
      const Peer = await loadPeer();
      return new Promise((resolve, reject) => {
        const peer = new Peer(PEER_ID_PREFIX + code);
        let opened = false;
        peer.on('open', () => { opened = true; resolve({ close: () => peer.destroy() }); });
        peer.on('connection', (dc) => dc.on('open', () => onConnection(wrap(dc))));
        // Perdeu o servidor que apresenta os aparelhos: as conexões abertas continuam; volta a escutar novos.
        peer.on('disconnected', () => setTimeout(() => { if (!peer.destroyed) peer.reconnect(); }, 1000));
        peer.on('error', (err) => {
          if (opened) return;
          peer.destroy();
          reject(err);
        });
      });
    },

    async connect(code) {
      const Peer = await loadPeer();
      return new Promise((resolve, reject) => {
        const peer = new Peer();
        let settled = false;
        const fail = (err) => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          peer.destroy();
          reject(err);
        };
        const timer = setTimeout(() => fail(peerError('timeout')), CONNECT_TIMEOUT_MS);
        peer.on('error', fail);
        peer.on('open', () => {
          const dc = peer.connect(PEER_ID_PREFIX + code, { reliable: true });
          dc.on('open', () => {
            if (settled) return;
            settled = true;
            clearTimeout(timer);
            resolve(wrap(dc, () => peer.destroy()));
          });
          dc.on('error', fail);
        });
      });
    },
  };
}
