/* Folha "Jogar em vários aparelhos": criar sala, entrar com o código, situação da conexão e sair.
   Também mantém o selo da sala no cabeçalho (computador) e o texto do item no menu (celular). */
import { $, esc } from '../../util.js';
import { openSheet, isSheetOpen } from '../sheet.js';
import { toast } from '../toast.js';
import { getRoomStatus, onRoomStatus, createRoom, joinRoom, closeRoom, leaveRoom, retryRoom, roomLink } from '../../sync/room.js';
import { parseRoomCode } from '../../sync/protocol.js';

const TITLE = 'Jogar em vários aparelhos';

const plural = (n, one, many) => n + ' ' + (n === 1 ? one : many);

/* Situação do convidado, em texto simples. */
function guestMessage(s) {
  return {
    connecting: 'Conectando à sala ' + s.code + '…',
    open: 'Conectado à sala ' + s.code + '. As jogadas de todos aparecem aqui.',
    reconnecting: 'Reconectando à sala ' + s.code + '…',
    closed: 'Quem criou a sala ' + s.code + ' encerrou a sala.',
    lost: 'Não foi possível falar com quem criou a sala ' + s.code + '.',
  }[s.phase] || '';
}

function bodyHTML(s) {
  const code = esc(s.code || '');
  if (s.role === 'host' && s.phase === 'starting') return '<p class="note">Criando a sala…</p>';
  if (s.role === 'host') {
    return [
      '<div class="room-code" aria-label="Código da sala">' + code + '</div>',
      '<p class="note">Nos outros celulares, abra o app, toque em “' + TITLE + '” e digite o código. Ou mande o link:</p>',
      '<div class="row2"><button type="button" class="btn" data-act="room-copy">Copiar link</button>' +
        (navigator.share ? '<button type="button" class="btn" data-act="room-share">Compartilhar</button>' : '') + '</div>',
      '<p class="room-count">' + (s.guests ? plural(s.guests, 'aparelho conectado', 'aparelhos conectados') : 'Nenhum aparelho conectado ainda') + '</p>',
      '<p class="note">A partida deste aparelho é a que vale: deixe-o aberto, com a tela ligada.</p>',
      '<button type="button" class="btn danger" data-act="room-close">Encerrar sala</button>',
    ].join('');
  }
  if (s.role === 'guest') {
    const ended = s.phase === 'closed' || s.phase === 'lost';
    return [
      '<p class="room-status" data-phase="' + esc(s.phase) + '">' + esc(guestMessage(s)) + '</p>',
      ended
        ? (s.phase === 'lost' ? '<button type="button" class="btn primary" data-act="room-retry">Tentar de novo</button>' : '') +
          '<button type="button" class="btn" data-act="room-keep">Ficar com esta partida</button>' +
          '<button type="button" class="btn ghost" data-act="room-leave">Voltar para a minha partida</button>'
        : '<p class="note">Sua partida fica guardada neste aparelho e volta quando você sair da sala.</p>' +
          '<button type="button" class="btn danger" data-act="room-leave">Sair da sala</button>',
    ].join('');
  }
  return [
    '<p class="note">Cada jogador abre o app no próprio celular. Um cria a sala e os outros entram com o código. A partida de quem cria a sala é a que vale.</p>',
    '<button type="button" class="btn primary" data-act="room-create">Criar sala</button>',
    '<form id="roomJoinForm" class="field"><label class="lab" for="roomCode">Entrar numa sala</label>',
    '<div class="row2"><input id="roomCode" class="inp room-code-inp" maxlength="6" placeholder="Código" autocomplete="off" autocapitalize="characters" spellcheck="false" enterkeyhint="go">',
    '<button class="btn" type="submit">Entrar</button></div></form>',
    '<p class="note">Sua partida fica guardada neste aparelho e volta quando você sair da sala.</p>',
  ].join('');
}

function renderBody() {
  const el = $('#roomBody');
  if (!el) return;
  el.innerHTML = bodyHTML(getRoomStatus());
  $('#roomJoinForm')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const code = parseRoomCode($('#roomCode').value);
    if (!code) { toast('Digite o código de 4 letras da sala.'); return; }
    joinRoom(code);
  });
}

function openRoomSheet() {
  openSheet(TITLE, '<div id="roomBody" class="sheet-c"></div>');
  renderBody();
}

/* Selo no cabeçalho: "Sala ABCD · 2". */
function renderBadge(s) {
  const el = $('#roomBadge');
  if (!el) return;
  el.hidden = s.role === 'none';
  if (el.hidden) return;
  const ok = s.phase === 'open', warn = s.phase === 'connecting' || s.phase === 'reconnecting' || s.phase === 'starting';
  el.classList.toggle('warn', warn);
  el.classList.toggle('off', !ok && !warn);
  $('b', el).textContent = 'Sala ' + s.code + (s.role === 'host' && ok ? ' · ' + s.guests : '');
  el.title = s.role === 'host' ? plural(s.guests, 'aparelho conectado', 'aparelhos conectados') : guestMessage(s);
}

/* Texto do item no menu da partida (celular). */
export function roomMenuLabel() {
  const s = getRoomStatus();
  if (s.role === 'none') return '📱 ' + TITLE;
  return '📱 Sala ' + esc(s.code) + (s.role === 'host' ? ' · ' + plural(s.guests, 'aparelho', 'aparelhos') : s.phase === 'open' ? ' · conectado' : '');
}

onRoomStatus((s) => {
  renderBadge(s);
  if ($('#roomBody')) renderBody();
  // O anfitrião sumiu: pergunta ao convidado o que fazer com a partida.
  else if (s.role === 'guest' && (s.phase === 'closed' || s.phase === 'lost') && !isSheetOpen()) openRoomSheet();
  else if (s.role === 'guest' && (s.phase === 'closed' || s.phase === 'lost')) toast(s.phase === 'closed' ? 'A sala foi encerrada.' : 'A conexão com a sala caiu.', { action: { label: 'Ver', fn: openRoomSheet } });
});

function copyLink() {
  const link = roomLink();
  const done = () => toast('Link copiado.');
  const fail = () => toast('Não foi possível copiar. O link é: ' + link, { duration: 10000 });
  try { navigator.clipboard.writeText(link).then(done, fail); } catch (e) { fail(); }
}

export const roomActions = {
  'room': () => openRoomSheet(),
  'room-create': () => createRoom(),
  'room-copy': () => copyLink(),
  'room-share': () => navigator.share?.({ title: 'MTG Counter', text: 'Entre na sala ' + getRoomStatus().code + ' do MTG Counter', url: roomLink() }).catch(() => {}),
  'room-close': () => closeRoom(),
  'room-leave': () => leaveRoom(),
  'room-keep': () => { leaveRoom({ keepGame: true }); toast('A partida da sala agora é a deste aparelho.'); },
  'room-retry': () => retryRoom(),
};
