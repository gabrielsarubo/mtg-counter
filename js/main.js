/* Ponto de entrada: carrega a partida salva, liga os eventos e desenha a mesa. */
import { $, ICONS, isPhone } from './util.js';
import { APP_VERSION, STORAGE_KEYS } from './config.js';
import { readItem, writeItem } from './storage.js';
import { load, save, pruneUnusedImages } from './state.js';
import { renderAll } from './render/board.js';
import { initTimer } from './timer.js';
import { bindEvents } from './events.js';
import { initRooms } from './sync/room.js';
import { toast } from './ui/toast.js';

$('#appVersion').textContent = 'v' + APP_VERSION;
$('#icClock').innerHTML = ICONS.clock;

load();
initTimer();
pruneUnusedImages();
save();
renderAll();
bindEvents();
initRooms(); // volta para a sala desta aba, ou entra pela do link #room=CÓDIGO

// Dica de uso, só na primeira vez no celular.
if (isPhone() && !readItem(STORAGE_KEYS.tipSeen)) {
  writeItem(STORAGE_KEYS.tipSeen, '1');
  toast('Toque nas laterais para + e −. O hexágono no centro abre o menu.', { action: { label: 'Entendi', fn: () => {} } });
}
