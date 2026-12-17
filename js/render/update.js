/* Redesenha a mesa depois de uma mudança, comparando os jogadores antes e depois:
   só vida, veneno ou dados de cartas mudaram → atualiza só esses pedaços; mudou a estrutura → renderAll(). */
import { scaleImageToJpeg } from '../util.js';
import { state } from '../state.js';
import { getImage, saveImage } from '../storage.js';
import { renderAll, refreshLife, refreshPoison, updateControls, renderSaveStatus } from './board.js';
import { refreshCard } from './card.js';
import { renderTimer } from '../timer.js';

/* Cópia dos jogadores para comparar depois (passar para updateView). */
export const viewSnapshot = () => JSON.parse(JSON.stringify(state.players));

/* O que, se mudar, pede a mesa inteira de novo: jogadores (ordem, nome, deck) e a lista de cartas de cada um. */
const structureKey = (players) => JSON.stringify(players.map((p) => [p.id, p.name, p.deck || null, p.cards.map((c) => c.id)]));

export function updateView(before) {
  if (!before || structureKey(before) !== structureKey(state.players)) {
    renderAll();
  } else {
    state.players.forEach((p, i) => {
      const old = before[i];
      if (old.life !== p.life) refreshLife(p.id);
      if ((old.poison || 0) !== (p.poison || 0)) refreshPoison(p.id);
      p.cards.forEach((c, j) => { if (JSON.stringify(old.cards[j]) !== JSON.stringify(c)) refreshCard(c.id); });
    });
    updateControls();
    renderSaveStatus();
  }
  renderTimer();
  if (before) cacheNewCardImages(before);
}

/* Cartas novas com imagem do Scryfall: guarda uma cópia reduzida para funcionarem sem internet. */
function cacheNewCardImages(before) {
  const known = new Set(before.flatMap((p) => p.cards.map((c) => c.id)));
  state.players.forEach((p) => p.cards.forEach((c) => { if (!known.has(c.id)) cacheRemoteImage(c); }));
}

function cacheRemoteImage(card) {
  if (!card.imgUrl || getImage(card.id)) return;
  fetch(card.imgUrl)
    .then((r) => r.blob())
    .then((blob) => createImageBitmap(blob))
    .then((bitmap) => {
      if (saveImage(card.id, scaleImageToJpeg(bitmap, 320))) refreshCard(card.id);
    })
    .catch(() => {});
}
