/* Posição de cada jogador na mesa (celular em pé, painéis em grade de 1 ou 2 colunas). */

/* A metade de cima da mesa fica virada para o lado oposto. */
export function isSeatFlipped(index, playerCount) {
  if (playerCount < 2) return false;
  const rows = playerCount < 4 ? 2 : Math.ceil(playerCount / 2);
  let row;
  if (playerCount === 2) row = index;
  else if (playerCount === 3) row = index ? 1 : 0;
  else row = Math.floor(index / 2);
  return row < Math.floor(rows / 2);
}

/* 'l' | 'r' = coluna esquerda/direita; 'c' = painel ocupa a largura toda. */
export function seatSide(index, playerCount) {
  const fullWidth = playerCount < 3 || (playerCount === 3 && index === 0) || (playerCount % 2 && playerCount > 3 && index === playerCount - 1);
  if (fullWidth) return 'c';
  if (playerCount === 3) return index === 1 ? 'l' : 'r';
  return index % 2 ? 'r' : 'l';
}
