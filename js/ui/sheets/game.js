/* Folhas da partida: menu (celular), histórico, resetar partida e imagem ampliada. */
import { $$, esc, ICONS } from '../../util.js';
import { APP_VERSION, MAX_PLAYERS, START_LIFE_OPTIONS } from '../../config.js';
import { state, changeLog, findCard, isStorageOk } from '../../state.js';
import { dispatch } from '../../game/dispatch.js';
import { imageSrc, backHTML } from '../../render/card.js';
import { openSheet, closeSheet } from '../sheet.js';
import { roomMenuLabel } from './room.js';

function openMenu() {
  openSheet('Menu da partida', [
    '<button class="btn" data-act="room">' + roomMenuLabel() + '</button>',
    '<button class="btn" data-act="dice">🎲 Rolar dados para decidir quem começa</button>',
    '<button class="btn" data-act="timer-set">⏲ Temporizador da partida</button>',
    '<button class="btn" data-act="undo-close"' + (changeLog.length ? '' : ' disabled') + '>' + ICONS.undo + ' Desfazer a última</button>',
    '<button class="btn" data-act="history">' + ICONS.clock + ' Histórico</button>',
    '<button class="btn" data-act="menu-addp"' + (state.players.length >= MAX_PLAYERS ? ' disabled' : '') + '>' + ICONS.plus + ' Adicionar jogador</button>',
    '<button class="btn danger" data-act="new-game">Resetar partida</button>',
    '<p class="note" style="text-align:center;margin-top:8px">MTG Counter Manager · v' + APP_VERSION + '<br>Novidades: jogue em vários aparelhos, cada jogador no próprio celular.</p>',
    isStorageOk() ? '' : '<p class="note warn">Este navegador não permite salvar. A partida some ao fechar a página.</p>',
  ].join(''));
}

function openHistory() {
  const items = changeLog.slice().reverse().map((h) => {
    const time = new Date(h.t).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    return '<li><time>' + time + '</time><span>' + esc(h.label) + '</span></li>';
  }).join('');
  openSheet('Últimas alterações', items
    ? '<ul class="hist">' + items + '</ul><button class="btn primary" data-act="undo-close">' + ICONS.undo + ' Desfazer a última</button>'
    : '<p class="note">Nenhuma alteração ainda. Os toques nos marcadores aparecem aqui.</p>');
}

function openNewGame() {
  const lifeChips = START_LIFE_OPTIONS.map((v) =>
    '<button type="button" class="chip" aria-pressed="' + (state.startLife === v) + '" data-act="start-life" data-v="' + v + '">' + v + '</button>'
  ).join('');
  openSheet('Resetar partida', [
    '<p class="note">Escolha como deseja reiniciar. A alteração poderá ser desfeita logo depois.</p>',
    '<div><span class="lab">Vida inicial</span><div class="chips" id="slChips">' + lifeChips + '</div></div>',
    '<button class="btn primary" data-act="ng" data-mode="cards">Resetar mesa (manter jogadores)</button>',
    '<button class="btn danger" data-act="ng" data-mode="all">Resetar tudo (2 jogadores)</button>',
    '<button class="btn ghost" data-act="close">Cancelar</button>',
  ].join(''));
}

function openZoom(cardId) {
  const found = findCard(cardId);
  if (!found) return;
  const { card } = found, src = imageSrc(card);
  openSheet(card.name, '<div class="zoom">' + (src
    ? '<img src="' + esc(src) + '" alt="Imagem de ' + esc(card.name) + '" data-fb="' + esc(card.name) + '">'
    : backHTML(card.name)) + '</div>');
}

export const gameActions = {
  'menu': () => openMenu(),
  'menu-addp': () => { closeSheet(); dispatch('addPlayer'); },
  'history': () => openHistory(),
  'undo-close': () => { closeSheet(); dispatch('undo'); },
  'new-game': () => openNewGame(),
  'start-life': (d) => {
    dispatch('setStartLife', parseInt(d.v, 10));
    $$('#slChips .chip').forEach((c) => c.setAttribute('aria-pressed', c.dataset.v === String(state.startLife)));
  },
  'ng': (d) => { closeSheet(); dispatch('newGame', d.mode); },
  'zoom': (d) => openZoom(d.card),
};
