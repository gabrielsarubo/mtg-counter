/* Constantes do app. */

/* Versão única: vem da <meta name="application-version"> do index.html. */
export const APP_VERSION = document.querySelector('meta[name="application-version"]')?.content ?? '';

/* Chaves do localStorage. Não mudar: as partidas salvas dependem delas. */
export const STORAGE_KEYS = {
  game: 'mtgcm:v1',
  imagePrefix: 'mtgcm:img:',
  recentCards: 'mtgcm:recent-cards:v1',
  timer: 'mtgcm:match-timer:v1',
  tipSeen: 'mtgcm:tip',
  // Partida e cronômetro de uma sala em que este aparelho entrou (a partida própria fica intacta nas chaves acima).
  roomGame: 'mtgcm:room-game:v1',
  roomTimer: 'mtgcm:room-timer:v1',
};

/* Chaves do sessionStorage: a sala desta aba volta sozinha ao recarregar a página. */
export const SESSION_KEYS = {
  roomHost: 'mtgcm:room-host',
  roomJoin: 'mtgcm:room-join',
};

/* ----- Vários aparelhos (salas) ----- */
/* Sobe quando as mensagens entre aparelhos mudam de forma incompatível. */
export const SYNC_PROTOCOL = 1;
export const ROOM_CODE_LENGTH = 4;
export const ROOM_CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // sem I, L, O, 0 e 1, que se confundem
export const PEER_ID_PREFIX = 'mtgcm-';
export const PEERJS_URL = 'https://cdn.jsdelivr.net/npm/peerjs@1.5.5/+esm';
export const BROADCAST_DELAY_MS = 50;        // agrupa mudanças seguidas num envio só
export const PENDING_ADOPT_TIMEOUT_MS = 3000; // convidado aceita a partida do anfitrião mesmo sem confirmação das suas jogadas
export const HEARTBEAT_MS = 5000;
export const SILENCE_TIMEOUT_MS = 15000;     // sem mensagens por esse tempo = conexão caiu
export const RECONNECT_EVERY_MS = 2000;
export const RECONNECT_GIVE_UP_MS = 120000;
export const CONNECT_TIMEOUT_MS = 10000;

export const MAX_HISTORY = 25;
export const MAX_PLAYERS = 8;
export const MAX_RECENT_CARDS = 6;
export const DEFAULT_START_LIFE = 20;
export const START_LIFE_OPTIONS = [20, 30, 40];
export const LETHAL_POISON = 10;

/* Toques seguidos no mesmo valor dentro desta janela são somados (aviso e histórico). */
export const MERGE_WINDOW_MS = 4000;

/* Celular em pé: sem cabeçalho, painéis girados, cronômetro acima da mesa. */
export const PORTRAIT_MQ = '(max-width: 640px) and (orientation: portrait)';

export const BASE_COUNTER_TYPES = [
  { key: 'p1p1', name: '+1/+1', pip: '#5fae6e' },
  { key: 'm1m1', name: '-1/-1', pip: '#d4624b' },
  { key: 'p1p0', name: '+1/+0', pip: '#6fae8a' },
  { key: 'p0p1', name: '+0/+1', pip: '#6f9fce' },
  { key: 'shield', name: 'Escudo', pip: '#e9dfc2' },
  { key: 'poison', name: 'Veneno', pip: '#a6c84a' },
  { key: 'stun', name: 'Atordoamento', pip: '#5b8fd0' },
  { key: 'exp', name: 'Experiência', pip: '#b48ad6' },
  { key: 'treasure', name: 'Tesouro', pip: '#cf8e3c' },
];
export const CUSTOM_COUNTER_PIP = '#9a9082';

/* Cor de destaque do painel quando o jogador não escolheu as cores do deck. */
export const PLAYER_ACCENTS = ['#d1a94c', '#6fae6a', '#5b8fd0', '#d4624b', '#b48ad6', '#cf8e3c', '#4fb6b0', '#d46aa0'];

/* Cores de mana, na ordem WUBRG + incolor. */
export const MANA_COLORS = [
  { key: 'W', name: 'Branco', hex: '#f0e6b8' },
  { key: 'U', name: 'Azul', hex: '#4a9ae0' },
  { key: 'B', name: 'Preto', hex: '#6e6e6e' },
  { key: 'R', name: 'Vermelho', hex: '#e0553f' },
  { key: 'G', name: 'Verde', hex: '#4fae62' },
  { key: 'C', name: 'Incolor', hex: '#a9a39a' },
];
export const MANA_COLOR_BY_KEY = Object.fromEntries(MANA_COLORS.map((c) => [c.key, c]));
