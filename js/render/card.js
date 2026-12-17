/* HTML de uma carta na mesa. */
import { esc, ICONS } from '../util.js';
import { getImage } from '../storage.js';
import { counterType, findCard } from '../state.js';

const LOYALTY_STEPS = [-5, -2, -1, 1, 2, 5];

/* Imagem guardada no aparelho; se não houver, a URL do Scryfall. */
export function imageSrc(card) {
  return getImage(card.id) || card.imgUrl || '';
}

/* Verso genérico com a inicial do nome, para cartas sem imagem. */
export function backHTML(name) {
  const initial = (String(name).trim().charAt(0) || '?').toUpperCase();
  return '<div class="back" aria-hidden="true"><span>' + esc(initial) + '</span></div>';
}

function counterRowHTML(card, key) {
  const type = counterType(key);
  if (!type) return '';
  const v = card.counters[key] || 0, name = esc(type.name);
  const attrs = 'data-act="inc" data-card="' + card.id + '" data-key="' + key + '"';
  return [
    '<div class="crow" style="--pip:' + type.pip + '">',
    '<span class="lbl"><i class="pip"></i><em title="' + name + '">' + name + '</em>',
    '<button type="button" class="rmx" data-act="rm-counter" data-card="' + card.id + '" data-key="' + key + '" aria-label="Remover o contador ' + name + ' desta carta" title="Remover este contador">×</button></span>',
    '<button class="step" ' + attrs + ' data-d="-1" aria-label="Remover marcador ' + name + '"' + (v === 0 ? ' disabled' : '') + '>−</button>',
    '<output class="val' + (v > 0 ? ' on' : '') + '" aria-label="' + name + ': ' + v + '">' + v + '</output>',
    '<button class="step plus" ' + attrs + ' data-d="1" aria-label="Adicionar marcador ' + name + '">+</button>',
    '</div>',
  ].join('');
}

/* "4" + 2 → "6"; "*" + 2 → "*+2" (poder/resistência variável) */
function statWithDelta(base, delta) {
  if (!/^-?\d+$/.test(String(base))) return String(base) + (delta ? (delta > 0 ? '+' : '') + delta : '');
  return String(parseInt(base, 10) + delta);
}

function powerToughnessHTML(card) {
  if (card.basePower == null || card.baseToughness == null || card.basePower === '' || card.baseToughness === '') return '';
  const c = card.counters;
  const both = (c.p1p1 || 0) - (c.m1m1 || 0);
  const power = statWithDelta(card.basePower, both + (c.p1p0 || 0));
  const toughness = statWithDelta(card.baseToughness, both + (c.p0p1 || 0));
  return '<div class="pt-display"><small>P / R</small><span>' + esc(power) + '/' + esc(toughness) + '</span></div>';
}

/* Saldo quando a carta tem +1/+1 e -1/-1 ao mesmo tempo. */
function netHTML(card) {
  const plus = card.counters.p1p1 || 0, minus = card.counters.m1m1 || 0;
  if (!(plus > 0 && minus > 0)) return '';
  const n = plus - minus;
  return '<span class="net">Líquido ' + (n >= 0 ? '+' + n + '/+' + n : '−' + Math.abs(n) + '/−' + Math.abs(n)) + '</span>';
}

function loyaltyHTML(card) {
  return '<div class="loy"><input class="loy-n' + (card.loyalty === 0 ? ' zero' : '') + '" type="number" inputmode="numeric" min="0" max="99" value="' + card.loyalty + '" data-card="' + card.id + '" aria-label="Lealdade atual de ' + esc(card.name) + '"><span class="loy-l">Lealdade</span></div>';
}

function loyaltyButtonsHTML(card) {
  return '<div class="lbtns">' + LOYALTY_STEPS.map((s) =>
    '<button class="step ' + (s < 0 ? 'minus' : 'plus') + '" data-act="loy" data-card="' + card.id + '" data-d="' + s + '" aria-label="' + (s < 0 ? 'Remover ' : 'Adicionar ') + Math.abs(s) + ' de lealdade">' + (s < 0 ? '−' : '+') + Math.abs(s) + '</button>'
  ).join('') + '</div>';
}

function toolsHTML(card) {
  const name = esc(card.name), id = card.id;
  return [
    '<div class="tools">',
    '<button class="ico deadbtn" data-act="dead" data-card="' + id + '" aria-pressed="' + !!card.dead + '" aria-label="' + (card.dead ? 'Reviver ' : 'Marcar como morta: ') + name + '" title="' + (card.dead ? 'Reviver (voltar às cores)' : 'Deixar em preto e branco (carta morta)') + '">◐</button>',
    '<button class="ico" data-act="reset" data-card="' + id + '" aria-label="Zerar marcadores de ' + name + '" title="Zerar marcadores">' + ICONS.reset + '</button>',
    card.manual ? '<button class="ico" data-act="rename" data-card="' + id + '" aria-label="Editar nome de ' + name + '" title="Editar nome">' + ICONS.edit + '</button>' : '',
    '<button class="ico danger" data-act="remove" data-card="' + id + '" aria-label="Remover ' + name + ' da mesa" title="Remover da mesa">' + ICONS.trash + '</button>',
    '</div>',
  ].join('');
}

export function cardHTML(card) {
  const isPW = card.type === 'pw', src = imageSrc(card);
  const art = src
    ? '<img src="' + esc(src) + '" alt="" loading="lazy" decoding="async" data-fb="' + esc(card.name) + '">'
    : backHTML(card.name);
  const rows = card.show.map((key) => counterRowHTML(card, key)).join('');
  const rowsBlock = rows ? '<div class="rows">' + rows + '</div>' : '';

  // Planeswalker: lealdade ao lado da imagem, botões e marcadores embaixo.
  // Outras cartas: marcadores e P/R ao lado da imagem.
  const side = isPW
    ? loyaltyHTML(card)
    : (rowsBlock || '<p class="hint">Sem marcadores. Toque em “Marcadores” para escolher.</p>') + powerToughnessHTML(card);
  const below = isPW ? loyaltyButtonsHTML(card) + rowsBlock : '';

  return [
    '<article class="card' + (isPW ? ' pw' : '') + (card.dead ? ' dead' : '') + '" data-card="' + card.id + '">',
    '<header class="card-h">',
    '<h3 class="card-name">' + esc(card.name) + '</h3>',
    card.example ? '<span class="tag">Exemplo</span>' : '',
    card.token ? '<span class="tag">Token</span>' : '',
    toolsHTML(card),
    '</header>',
    '<div class="card-b">',
    '<button class="art" data-act="zoom" data-card="' + card.id + '" aria-label="Ampliar imagem de ' + esc(card.name) + '">' + art + '</button>',
    '<div class="ctrl">' + side + '</div>',
    '</div>',
    below,
    '<footer class="card-f"><button class="btn ghost sm" data-act="markers" data-card="' + card.id + '">' + ICONS.plus + ' Marcadores</button>' + netHTML(card) + '</footer>',
    '</article>',
  ].join('');
}

/* Re-renderiza uma carta onde quer que ela apareça (mesa e folha de cartas). */
export function refreshCard(id) {
  const found = findCard(id);
  document.querySelectorAll('.card[data-card="' + id + '"]').forEach((el) => {
    if (found) el.outerHTML = cardHTML(found.card); else el.remove();
  });
}
