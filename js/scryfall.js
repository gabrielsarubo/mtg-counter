/* Busca de cartas na API pública do Scryfall. */
import { clampInt } from './util.js';

const API = 'https://api.scryfall.com/cards/search';
const MAX_RESULTS = 24;

/* Converte uma carta do Scryfall no formato usado pela folha de adicionar. */
function normalizeCard(c) {
  const face = c.image_uris ? c : (c.card_faces?.[0]?.image_uris ? c.card_faces[0] : null);
  const images = face?.image_uris || {};
  const oracle = c.oracle_text || (c.card_faces || []).map((f) => f.oracle_text || '').join('\n—\n');
  const typeLine = c.type_line || '';
  return {
    name: c.printed_name || c.name,
    type_line: c.printed_type_line || typeLine,
    oracle: c.printed_text || oracle,
    small: images.small || '',
    normal: images.normal || images.large || images.small || '',
    loyalty: clampInt(c.loyalty, 0, 99, 0),
    isPW: typeLine.includes('Planeswalker'),
    isToken: c.layout === 'token' || c.layout === 'double_faced_token' || typeLine.startsWith('Token'),
    power: c.power != null ? String(c.power) : '',
    toughness: c.toughness != null ? String(c.toughness) : '',
    pt: (c.power != null && c.toughness != null) ? c.power + '/' + c.toughness : '',
  };
}

/* kind: 'cards' | 'tokens'. Resolve com a lista (vazia se nada for encontrado); rejeita em erro de rede. */
export function searchCards(text, kind) {
  let query = text, extras = '';
  if (kind === 'tokens') {
    // cada palavra precisa aparecer no nome ou no tipo (ex.: "human soldier")
    query = 't:token ' + text.split(/\s+/).map((w) => {
      w = w.replace(/["():]/g, '');
      return w ? '(name:' + w + ' OR t:' + w + ')' : '';
    }).join(' ');
    extras = '&include_extras=true';
  }
  return fetch(API + '?q=' + encodeURIComponent(query) + extras + '&unique=cards&order=name&include_multilingual=true')
    .then((r) => {
      if (r.status === 404) return { data: [] };
      if (!r.ok) throw new Error('http ' + r.status);
      return r.json();
    })
    .then((json) => (json.data || []).slice(0, MAX_RESULTS).map(normalizeCard));
}
