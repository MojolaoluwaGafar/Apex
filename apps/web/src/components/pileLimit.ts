// How a <CardPile> grid decides what to pile. Pure, so it's unit-tested (D19).

/** How many cards fit before the pile: `rows` full rows, minus a cell for the pile and one for `trailing`. */
export function pileLimit(width: number, minCol: number, gap: number, count: number, hasTrailing: boolean) {
  const cols = Math.max(1, Math.floor((width + gap) / (minCol + gap)));
  const rows = cols <= 2 ? 3 : 2;
  const room = cols * rows - (hasTrailing ? 1 : 0);
  // Everything fits: no pile. Otherwise one cell becomes the pile.
  return count <= room ? count : Math.max(1, room - 1);
}
