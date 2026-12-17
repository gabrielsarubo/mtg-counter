/* HTML do painel de um jogador: cabeçalho, vida, veneno, deck e cartas. */
import { esc, hexToRgba, ICONS } from '../util.js';
import { PLAYER_ACCENTS, MANA_COLOR_BY_KEY, LETHAL_POISON } from '../config.js';
import { state, lastChangeIndexFor } from '../state.js';
import { cardHTML } from './card.js';
import { isSeatFlipped, seatSide } from './seats.js';

export function deckColors(player) {
  return (player.deck?.colors || []).map((k) => MANA_COLOR_BY_KEY[k]).filter(Boolean);
}

/* Degradê horizontal com as cores (uma cor sozinha vira faixa lisa). */
export function colorBarGradient(hexes) {
  return 'linear-gradient(90deg,' + (hexes.length > 1 ? hexes.join(',') : hexes[0] + ',' + hexes[0]) + ')';
}

/* Variáveis CSS do painel (ver .pan em css/layout.css). */
function panelStyle(player, index) {
  const hexes = deckColors(player).map((c) => c.hex);
  if (!hexes.length) return '--acc:' + PLAYER_ACCENTS[index % PLAYER_ACCENTS.length];
  const tint = hexes.length === 1
    ? 'linear-gradient(160deg,' + hexToRgba(hexes[0], 0.26) + ',' + hexToRgba(hexes[0], 0.05) + ')'
    : 'linear-gradient(160deg,' + hexes.map((h) => hexToRgba(h, 0.24)).join(',') + ')';
  return '--acc:' + hexes[0] + ';--acc-line:' + hexToRgba(hexes[0], 0.55) + ';--bar:' + colorBarGradient(hexes) + ';--pan-bg:' + tint + ',var(--surface)';
}

function deckButtonHTML(player) {
  const colors = deckColors(player), name = player.deck?.name || '';
  const pips = colors.map((c) => '<i class="pip" style="--pip:' + c.hex + '"></i>').join('');
  const label = name ? esc(name) : (colors.length ? 'Editar deck' : 'Cores do deck');
  return '<button type="button" class="deckbtn' + ((colors.length || name) ? ' set' : '') + '" data-act="deck" data-p="' + player.id + '" aria-label="Definir cores e nome do deck de ' + esc(player.name) + '">' +
    (pips || '<i class="dk-dot"></i>') + '<span>' + label + '</span></button>';
}

export function lifeHTML(player) {
  const id = player.id, name = esc(player.name), life = player.life;
  const step = (d, cls) =>
    '<button class="step ' + (d < 0 ? 'minus' : 'plus') + ' ' + cls + '" data-act="life" data-p="' + id + '" data-d="' + d + '" aria-label="' + (d < 0 ? 'Tirar ' : 'Dar ') + Math.abs(d) + ' de vida ' + (d < 0 ? 'de ' : 'a ') + name + '">' + (d < 0 ? '−' : '+') + Math.abs(d) + '</button>';
  return [
    '<div class="life" data-p="' + id + '">',
    step(-1, 'd-1'),
    '<input class="life-n' + (life <= 0 ? ' zero' : '') + '" type="number" inputmode="numeric" min="-99" max="999" value="' + life + '" data-p="' + id + '" aria-label="Vida de ' + name + '">',
    step(1, 'd1'),
    '<div class="life5">' + step(-5, 'd-5') + step(5, 'd5') + '</div>',
    '</div>',
  ].join('');
}

export function poisonHTML(player) {
  const id = player.id, name = esc(player.name), poison = player.poison || 0;
  const step = (d) =>
    '<button type="button" class="step ' + (d < 0 ? 'minus' : 'plus') + '" data-act="poison" data-p="' + id + '" data-d="' + d + '" aria-label="' + (d < 0 ? 'Tirar' : 'Dar') + ' 1 marcador de veneno ' + (d < 0 ? 'de ' : 'a ') + name + '">' + (d < 0 ? '−' : '+') + '</button>';
  return '<div class="poison' + (poison >= LETHAL_POISON ? ' lethal' : '') + '" data-p="' + id + '">' + step(-1) +
    '<span class="poison-n" title="Marcadores de veneno (10 = derrota)"><i>☠</i>' + poison + '</span>' + step(1) + '</div>';
}

function headerHTML(player) {
  const n = player.cards.length, name = esc(player.name), id = player.id;
  return [
    '<div class="sec-h">',
    '<h2>' + name + '</h2>',
    '<span class="count">' + n + (n === 1 ? ' carta' : ' cartas') + '</span>',
    deckButtonHTML(player),
    poisonHTML(player),
    '<button type="button" class="pundo" data-act="undo-player" data-p="' + id + '" aria-label="Desfazer a última jogada de ' + name + '" title="Desfazer a última jogada"' + (lastChangeIndexFor(id) < 0 ? ' disabled' : '') + '>' + ICONS.undo + '</button>',
    '<div class="tools">',
    '<button class="ico" data-act="rename-player" data-p="' + id + '" aria-label="Renomear ' + name + '">' + ICONS.edit + '</button>',
    state.players.length > 1 ? '<button class="ico danger" data-act="remove-player" data-p="' + id + '" aria-label="Remover ' + name + '">' + ICONS.trash + '</button>' : '',
    '</div>',
    '</div>',
  ].join('');
}

function cardsHTML(player) {
  const addButton = (cls) => '<button class="btn ' + cls + '" data-act="add" data-p="' + player.id + '">' + ICONS.plus + ' Adicionar carta</button>';
  if (!player.cards.length) {
    return '<div class="empty"><strong>Mesa vazia</strong><span>Busque uma carta oficial ou cadastre uma manualmente.</span>' + addButton('primary') + '</div>';
  }
  return '<div class="grid">' + player.cards.map(cardHTML).join('') + '</div>' + addButton('sec-add');
}

export function playerPanelHTML(player, index) {
  const count = state.players.length;
  return [
    '<section class="pan" data-player="' + player.id + '"' + (isSeatFlipped(index, count) ? ' data-up' : '') + ' data-side="' + seatSide(index, count) + '" style="' + panelStyle(player, index) + '">',
    '<div class="pan-top">' + headerHTML(player) + lifeHTML(player) + '</div>',
    '<div class="pan-body">' + cardsHTML(player) + '</div>',
    '<button type="button" class="pan-foot" data-act="add" data-p="' + player.id + '">＋ Adicionar carta</button>',
    '</section>',
  ].join('');
}
