/* Cronômetro da partida, com limite de tempo opcional.
   toggleTimer, resetTimerState e setTimerLimit só mudam o cronômetro; os botões passam por js/game/dispatch.js. */
import { $, esc, isPhone, vibrate } from './util.js';
import { STORAGE_KEYS, PORTRAIT_MQ } from './config.js';
import { readJSON, writeItem } from './storage.js';
import { state } from './state.js';
import { toast } from './ui/toast.js';
import { openSheet, closeSheet } from './ui/sheet.js';
import { dispatch } from './game/dispatch.js';

const LIMIT_PRESETS_MIN = [30, 45, 50, 60, 90];
const LOW_TIME_MS = 5 * 60000;

/* startedAt = 0 quando pausado; elapsed = tempo acumulado até a última pausa. */
const timer = { elapsed: 0, startedAt: 0, limit: 0, ended: false };

/* Onde o cronômetro é salvo (numa sala de outro aparelho, STORAGE_KEYS.roomTimer). */
let timerKey = STORAGE_KEYS.timer;

function load() {
  const saved = readJSON(timerKey, {});
  timer.elapsed = Math.max(0, Number(saved.elapsed) || 0);
  timer.startedAt = Number(saved.startedAt) || 0;
  timer.limit = Math.max(0, Number(saved.limit) || 0);
  timer.ended = !!saved.ended;
}
function save() {
  writeItem(timerKey, JSON.stringify(timer));
}

/* Passa a salvar em outra chave e carrega o cronômetro guardado nela. */
export function useTimerStorage(key) {
  timerKey = key;
  load();
  render();
}
const elapsedNow = () => timer.elapsed + (timer.startedAt ? Date.now() - timer.startedAt : 0);
const minutes = (ms) => Math.round(ms / 60000);

function format(ms) {
  const sec = Math.floor(ms / 1000), h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
  const pad = (n) => String(n).padStart(2, '0');
  return (h ? pad(h) + ':' : '') + pad(m) + ':' + pad(s);
}

function render() {
  let now = elapsedNow();
  if (timer.limit && !timer.ended && now >= timer.limit) { endMatch(); now = timer.limit; }
  const running = !!timer.startedAt;

  const out = $('#timerValue');
  // Com limite, mostra o tempo restante; sem limite, o tempo decorrido.
  out.textContent = format(timer.limit ? Math.max(0, timer.limit - now) : now);
  out.classList.toggle('low', !!timer.limit && (timer.ended || timer.limit - now <= LOW_TIME_MS));
  $('#timerLim').textContent = timer.ended ? 'Fim' : (timer.limit ? '/ ' + minutes(timer.limit) + ' min' : '');

  const toggle = $('#timerToggle');
  toggle.textContent = running ? 'Ⅱ' : '▶';
  toggle.setAttribute('aria-label', running ? 'Pausar cronômetro' : 'Iniciar cronômetro');
  $('#timerDot').classList.toggle('running', running);
}

export function renderTimer() { render(); }

/* Inicia ou pausa. Retorna { running } ou null quando o tempo já acabou. */
export function toggleTimer() {
  if (timer.ended) return null;
  if (timer.startedAt) { timer.elapsed = elapsedNow(); timer.startedAt = 0; }
  else timer.startedAt = Date.now();
  save();
  return { running: !!timer.startedAt };
}

export function resetTimerState() {
  timer.elapsed = 0; timer.startedAt = 0; timer.ended = false;
  save();
  return {};
}

/* min = 0 remove o limite. Retorna { min } ou null quando o tempo decorrido já passou do limite. */
export function setTimerLimit(min) {
  const ms = min * 60000;
  if (min && elapsedNow() >= ms) return null;
  timer.limit = ms; timer.ended = false;
  save();
  return { min };
}

/* Cópia do cronômetro e substituição dele (para levar a outro aparelho). */
export const getTimerState = () => ({ ...timer });
export function applyTimerState(next) {
  timer.elapsed = Math.max(0, Number(next.elapsed) || 0);
  timer.startedAt = Number(next.startedAt) || 0;
  timer.limit = Math.max(0, Number(next.limit) || 0);
  timer.ended = !!next.ended;
  save();
}

function endMatch() {
  timer.elapsed = timer.limit; timer.startedAt = 0; timer.ended = true;
  save(); render();
  openEndSheet();
}

/* Placar de vida quando o tempo acaba. */
function openEndSheet() {
  const ranked = state.players.slice().sort((a, b) => b.life - a.life);
  const top = ranked.length ? ranked[0].life : 0;
  const leaders = ranked.filter((p) => p.life === top).map((p) => p.name);
  const rows = ranked.map((p) => '<li><time>' + p.life + '</time><span>' + esc(p.name) + '</span></li>').join('');
  vibrate([250, 120, 250]);
  openSheet('Tempo esgotado', [
    '<p class="note">O temporizador chegou a zero e a partida terminou. Vida de cada jogador:</p>',
    '<ul class="hist">' + rows + '</ul>',
    '<p class="dice-winner">' + (leaders.length > 1 ? 'Empate na vida: ' : 'Maior vida: ') + esc(leaders.join(', ')) + ' · ' + top + '</p>',
    '<button class="btn primary" data-act="new-game">Nova partida</button>',
    '<button class="btn ghost" data-act="close">Fechar</button>',
  ].join(''));
}

function openLimitSheet() {
  const cur = timer.limit ? minutes(timer.limit) : 0;
  const chips = LIMIT_PRESETS_MIN.map((m) =>
    '<button type="button" class="chip" aria-pressed="' + (cur === m) + '" data-act="timer-limit" data-v="' + m + '">' + m + ' min</button>'
  ).join('');
  const customValue = cur && !LIMIT_PRESETS_MIN.includes(cur) ? cur : '';
  openSheet('Temporizador da partida', [
    '<p class="note">Escolha a duração da partida. Quando o tempo chegar a zero, a partida termina.</p>',
    '<div><span class="lab">Duração</span><div class="chips">' + chips + '</div></div>',
    '<form id="tmForm" class="field"><label class="lab" for="tmMin">Outro valor (minutos)</label>',
    '<div class="row2"><input id="tmMin" class="inp" type="number" inputmode="numeric" min="1" max="600" placeholder="Ex.: 75" value="' + customValue + '" autocomplete="off"><button class="btn primary" type="submit">Definir</button></div></form>',
    cur ? '<button class="btn danger" data-act="timer-limit" data-v="0">Remover limite</button>' : '',
    '<button class="btn ghost" data-act="close">Cancelar</button>',
  ].join(''));
  $('#tmForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const v = parseInt($('#tmMin').value, 10);
    if (!(v >= 1 && v <= 600)) { toast('Informe de 1 a 600 minutos.'); return; }
    chooseLimit(v);
  });
}

/* Cronômetro no topo: dentro da barra superior quando ela existe; no celular em pé (sem barra), numa faixa acima da mesa. */
function placeTimer() {
  const el = $('#matchTimer'), header = $('.hdr-top'), board = $('#main');
  if (isPhone()) {
    if (el.parentNode !== document.body || el.nextSibling !== board) document.body.insertBefore(el, board);
    el.classList.remove('in-hdr');
  } else {
    if (el.parentNode !== header) header.insertBefore(el, $('#save'));
    el.classList.add('in-hdr');
  }
}

export function initTimer() {
  load();
  setInterval(render, 250);
  render();
  placeTimer();
  const mq = window.matchMedia(PORTRAIT_MQ);
  if (mq.addEventListener) mq.addEventListener('change', placeTimer);
  else mq.addListener(placeTimer); // Safari antigo
  window.addEventListener('resize', placeTimer);
}

function chooseLimit(min) {
  closeSheet();
  dispatch('setTimerLimit', min);
}

export const timerActions = {
  'timer-toggle': () => dispatch('toggleTimer'),
  'timer-reset': () => dispatch('resetTimer'),
  'timer-set': () => openLimitSheet(),
  'timer-limit': (d) => chooseLimit(parseInt(d.v, 10)),
};
