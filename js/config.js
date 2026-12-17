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
};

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
