export const TILE = 32;
export const COLS = 32;
export const ROWS = 16;
export const WIDTH = COLS * TILE;
export const HEIGHT = ROWS * TILE;
export const PLAYER_SPEED = 160;
export const SNEAK_SPEED = 80;
export const SNEAK_SECONDS = 6;
export const REFILL_SECONDS = 10;
export const RADIUS = 8;
export const STEP = 1 / 120;
export const GEMS = 3;
export const SNEAK_RANGE = 0.54;
export const center = (col: number, row: number) => ({
  x: (col + 0.5) * TILE, y: (row + 0.5) * TILE,
});
