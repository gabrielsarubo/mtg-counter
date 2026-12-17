/* Folha "Adicionar carta": busca no Scryfall, cadastro manual e cartas recentes. */
import { $, esc, clampInt, scaleImageToJpeg } from '../../util.js';
import { MAX_RECENT_CARDS } from '../../config.js';
import { state, findPlayer } from '../../state.js';
import { getRecentCards } from '../../storage.js';
import { searchCards } from '../../scryfall.js';
import { dispatch } from '../../game/dispatch.js';
import { backHTML } from '../../render/card.js';
import { toast } from '../toast.js';
import { openSheet, closeSheet } from '../sheet.js';
import { revealCard } from './playerCards.js';

const SEARCH_DEBOUNCE_MS = 380;
const MIN_QUERY_LENGTH = 2;

/*
  Estado da folha enquanto está aberta (null quando fechada):
  pid: jogador que recebe a carta; tab: 'scry' | 'manual'; kind: 'cards' | 'tokens';
  status: 'idle' | 'busy' | 'ok' | 'none' | 'error'; results: cartas normalizadas; selected: carta na pré-visualização;
  requestSeq: descarta respostas de buscas antigas; imageDataUrl: imagem do cadastro manual; planeswalker: tipo do cadastro manual.
*/
let form = null;
let searchTimer = null;
let lastPlayerId = null; // quem recebeu a última carta adicionada

/* Jogador sugerido na folha de adicionar carta. */
function defaultPlayerId() {
  if (state.active !== 'all') return state.active;
  return findPlayer(lastPlayerId) ? lastPlayerId : state.players[0].id;
}

function addAndReveal(pid, data, imageDataUrl) {
  closeSheet();
  const { player, card } = dispatch('addCard', pid, data, imageDataUrl);
  lastPlayerId = player.id;
  revealCard(player, card);
}

/* Lê a imagem escolhida e reduz para no máximo maxWidth de largura. */
function fileToDataURL(file, maxWidth) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file), img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); resolve(scaleImageToJpeg(img, maxWidth)); };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('imagem')); };
    img.src = url;
  });
}

const SHEET_HTML = [
  '<div id="plWrap"></div>',
  '<div class="seg" role="group" aria-label="Forma de cadastro"><button type="button" data-act="sheet-tab" data-tab="scry" id="tabScry">Buscar no Scryfall</button><button type="button" data-act="sheet-tab" data-tab="manual" id="tabManual">Cadastro manual</button></div>',
  // Busca no Scryfall
  '<div id="paneScry" class="sheet-c">',
  '<div id="recentCards" class="recent-wrap" hidden></div>',
  '<div id="qWrap" class="field"><label class="lab" for="q">Nome da carta</label><input id="q" class="inp" type="search" placeholder="Ex.: Jace, the Mind Sculptor" autocomplete="off" autocapitalize="off" enterkeyhint="search">',
  '<div class="seg" role="group" aria-label="O que buscar"><button type="button" data-act="kind" data-v="cards" id="kCards">Cartas</button><button type="button" data-act="kind" data-v="tokens" id="kTokens">Tokens</button></div></div>',
  '<div id="results" aria-live="polite"></div><div id="preview" hidden></div>',
  '</div>',
  // Cadastro manual
  '<form id="paneManual" class="sheet-c" hidden>',
  '<div class="field"><label class="lab" for="mname">Nome da carta</label><input id="mname" class="inp" maxlength="60" autocomplete="off" required></div>',
  '<div class="field"><span class="lab">Tipo</span><div class="seg" role="group" aria-label="Tipo da carta"><button type="button" data-act="m-type" data-v="card" id="mtCard">Carta comum</button><button type="button" data-act="m-type" data-v="pw" id="mtPw">Planeswalker</button></div></div>',
  '<div class="field" id="mLoyWrap" hidden><label class="lab" for="mloy">Lealdade inicial</label><input id="mloy" class="inp" type="number" inputmode="numeric" min="0" max="99" value="3"></div>',
  '<div class="field" id="mPtWrap"><span class="lab">Poder e resistência (opcional)</span><div class="row2"><input id="mPower" class="inp" inputmode="text" maxlength="6" placeholder="Poder (ex.: 2)"><input id="mToughness" class="inp" inputmode="text" maxlength="6" placeholder="Resistência (ex.: 2)"></div><p class="note">Preencha para exibir e atualizar o poder/resistência da criatura.</p></div>',
  '<div class="field"><label class="lab" for="mfile">Imagem (opcional)</label><input id="mfile" class="inp" type="file" accept="image/*" style="padding:10px 14px;min-height:50px"><img id="mthumb" class="thumb" alt="" hidden></div>',
  '<button class="btn primary" type="submit">Adicionar à mesa</button>',
  '</form>',
].join('');

function openAddCard(pid) {
  form = { pid: pid || defaultPlayerId(), tab: 'scry', kind: 'cards', status: 'idle', results: [], selected: null, requestSeq: 0, imageDataUrl: null, planeswalker: false };
  openSheet('Adicionar carta', SHEET_HTML, { onClose: () => { form = null; } });
  renderPlayerChips();
  syncTabs();
  renderRecentCards();
  bindInputs();
  renderResults();
  setTimeout(() => $('#q')?.focus(), 60);
}

function bindInputs() {
  const query = $('#q');
  query.addEventListener('input', () => {
    clearTimeout(searchTimer);
    const text = query.value.trim();
    if (text.length < MIN_QUERY_LENGTH) { form.requestSeq++; form.status = 'idle'; renderResults(); return; }
    searchTimer = setTimeout(() => search(text), SEARCH_DEBOUNCE_MS);
  });
  query.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    clearTimeout(searchTimer);
    const text = query.value.trim();
    if (text.length >= MIN_QUERY_LENGTH) search(text);
  });

  $('#mfile').addEventListener('change', (e) => {
    const file = e.target.files?.[0], thumb = $('#mthumb');
    if (!file) { form.imageDataUrl = null; thumb.hidden = true; return; }
    fileToDataURL(file, 320)
      .then((dataUrl) => { form.imageDataUrl = dataUrl; thumb.src = dataUrl; thumb.hidden = false; })
      .catch(() => { form.imageDataUrl = null; thumb.hidden = true; toast('Não foi possível ler essa imagem.'); });
  });

  $('#paneManual').addEventListener('submit', (e) => {
    e.preventDefault();
    const name = $('#mname').value.trim();
    if (!name) { $('#mname').focus(); return; }
    const pw = form.planeswalker;
    addAndReveal(form.pid, {
      name, type: pw ? 'pw' : 'card', manual: true, imgUrl: '',
      loyalty: pw ? clampInt($('#mloy').value, 0, 99, 3) : 0,
      power: pw ? '' : $('#mPower').value.trim(),
      toughness: pw ? '' : $('#mToughness').value.trim(),
    }, form.imageDataUrl);
  });
}

function renderPlayerChips() {
  const el = $('#plWrap');
  if (!el) return;
  if (state.players.length < 2) { el.innerHTML = ''; return; }
  el.innerHTML = '<span class="lab">Para qual jogador?</span><div class="chips">' + state.players.map((p) =>
    '<button type="button" class="chip" aria-pressed="' + (p.id === form.pid) + '" data-act="pick-player" data-p="' + p.id + '">' + esc(p.name) + '</button>'
  ).join('') + '</div>';
}

/* Reflete form.tab, form.kind e form.planeswalker nos botões e painéis. */
function syncTabs() {
  const press = (sel, on) => $(sel).setAttribute('aria-pressed', on);
  press('#tabScry', form.tab === 'scry');
  press('#tabManual', form.tab === 'manual');
  $('#paneScry').hidden = form.tab !== 'scry';
  $('#paneManual').hidden = form.tab !== 'manual';
  press('#mtCard', !form.planeswalker);
  press('#mtPw', form.planeswalker);
  $('#mLoyWrap').hidden = !form.planeswalker;
  $('#mPtWrap').hidden = form.planeswalker;
  press('#kCards', form.kind === 'cards');
  press('#kTokens', form.kind === 'tokens');
  $('#q').placeholder = form.kind === 'tokens' ? 'Ex.: Dragon, Human Soldier, Treasure' : 'Ex.: Jace, the Mind Sculptor';
}

function renderRecentCards() {
  const el = $('#recentCards'), recent = getRecentCards();
  if (!el) return;
  if (!recent.length) { el.innerHTML = ''; el.hidden = true; return; }
  el.hidden = false;
  el.innerHTML = '<div class="recent-head"><span class="lab">Usadas recentemente</span><span class="recent-count">' + recent.length + '/' + MAX_RECENT_CARDS + '</span></div>' +
    '<div class="recent-list">' + recent.map((r, i) =>
      '<button type="button" class="recent-card" data-act="recent-add" data-i="' + i + '" title="Adicionar ' + esc(r.name) + '">' +
      (r.imgUrl ? '<img src="' + esc(r.imgUrl) + '" alt="" loading="lazy">' : '<span class="recent-back">' + esc(r.name.slice(0, 2).toUpperCase()) + '</span>') +
      '<span>' + esc(r.name) + '</span></button>'
    ).join('') + '</div>';
}

function search(text) {
  const seq = ++form.requestSeq;
  form.status = 'busy'; form.selected = null;
  renderResults();
  const isStale = () => !form || seq !== form.requestSeq;
  searchCards(text, form.kind)
    .then((results) => {
      if (isStale()) return;
      form.results = results;
      form.status = results.length ? 'ok' : 'none';
      renderResults();
    })
    .catch(() => {
      if (isStale()) return;
      form.status = 'error';
      renderResults();
    });
}

const STATUS_HTML = {
  idle: '<p class="note">Digite o nome da carta (em inglês ou português) para buscar a versão oficial, com imagem.</p>',
  busy: '<p class="note">Buscando…</p>',
  none: '<p class="note">Nenhuma carta encontrada. Confira o nome ou use o cadastro manual.</p>',
  error: '<div class="note warn">Não foi possível consultar o Scryfall agora (sem internet ou acesso bloqueado). Você pode cadastrar a carta manualmente.</div><button type="button" class="btn sm" style="margin-top:10px" data-act="sheet-tab" data-tab="manual">Cadastrar manualmente</button>',
};

function renderResults() {
  const el = $('#results');
  if (!el || !form) return;
  $('#preview').hidden = true; $('#qWrap').hidden = false; el.hidden = false;
  el.innerHTML = STATUS_HTML[form.status] || '<div class="results">' + form.results.map((r, i) =>
    '<button type="button" class="res" data-act="pick" data-i="' + i + '">' + (r.small ? '<img src="' + esc(r.small) + '" alt="" loading="lazy">' : backHTML(r.name)) + '<span>' + esc(r.name) + (r.pt ? ' · ' + esc(r.pt) : '') + '</span></button>'
  ).join('') + '</div>';
}

function showPreview(index) {
  const r = form.results[index];
  if (!r) return;
  form.selected = r;
  $('#results').hidden = true; $('#qWrap').hidden = true;
  const pv = $('#preview');
  pv.hidden = false;
  pv.className = 'preview';
  pv.innerHTML = [
    r.normal ? '<img src="' + esc(r.normal) + '" alt="Imagem de ' + esc(r.name) + '">' : backHTML(r.name),
    '<div><div class="ttl">' + esc(r.name) + '</div><div class="tl">' + esc(r.type_line) + (r.pt ? ' · ' + esc(r.pt) : '') + '</div></div>',
    r.oracle ? '<div class="oracle">' + esc(r.oracle) + '</div>' : '',
    r.isPW ? '<div class="field" style="width:100%;text-align:left"><label class="lab" for="pvLoy">Lealdade inicial</label><input id="pvLoy" class="inp" type="number" inputmode="numeric" min="0" max="99" value="' + r.loyalty + '"></div>' : '',
    '<div class="row2"><button type="button" class="btn" data-act="pv-back">Voltar</button><button type="button" class="btn primary" data-act="pv-add">Adicionar à mesa</button></div>',
  ].join('');
}

export const addCardActions = {
  'add': (d) => openAddCard(d.p),
  'pick-player': (d) => { form.pid = d.p; renderPlayerChips(); },
  'sheet-tab': (d) => {
    form.tab = d.tab;
    syncTabs();
    const field = d.tab === 'scry' ? '#q' : '#mname';
    setTimeout(() => $(field)?.focus(), 30);
  },
  'm-type': (d) => { form.planeswalker = d.v === 'pw'; syncTabs(); },
  'kind': (d) => {
    form.kind = d.v;
    syncTabs();
    const text = $('#q').value.trim();
    if (text.length >= MIN_QUERY_LENGTH) search(text);
    else { form.status = 'idle'; renderResults(); }
  },
  'pick': (d) => showPreview(parseInt(d.i, 10)),
  'pv-back': () => renderResults(),
  'pv-add': () => {
    const r = form?.selected;
    if (!r) return;
    const loyalty = r.isPW ? clampInt($('#pvLoy')?.value, 0, 99, r.loyalty) : 0;
    addAndReveal(form.pid, { name: r.name, type: r.isPW ? 'pw' : 'card', manual: false, token: r.isToken, imgUrl: r.normal, loyalty, power: r.power, toughness: r.toughness }, null);
  },
  'recent-add': (d) => {
    const r = getRecentCards()[parseInt(d.i, 10)];
    if (!r || !form) return;
    addAndReveal(form.pid, { name: r.name, type: r.type, manual: r.manual, token: r.token, imgUrl: r.imgUrl, loyalty: r.loyalty, power: r.power, toughness: r.toughness }, null);
  },
};
