import { COLS, HEIGHT, ROWS, TILE, WIDTH } from './constants';
import { type Pen, glow, label, rect } from './art';
import type { Run } from './run';

const hash = (x: number, y: number) => {
  const n = Math.sin(x * 32.75 + y * 6.93) * 43758.545;
  return n - Math.floor(n);
};

const deck = (ctx: Pen, c: number, r: number) => {
  const n = hash(c, r);
  rect(ctx, ['#182539', '#19283c', '#19263a', '#1b293e'][Math.floor(n * 4)], 0, 0, 31, 31);
  rect(ctx, '#25354a', 1, 0, 29, 1);
  rect(ctx, '#0e1929', 0, 0, 2, 2);
  rect(ctx, '#314056', 0, 2, 2, 1);
  if (n < 0.055) {
    rect(ctx, '#2a3c50', 3, 5, 26, 22);
    rect(ctx, '#101a2b', 3, 4, 26, 22);
    for (let i = 0; i < 5; i++) rect(ctx, '#243245', 5, 6 + i * 4, 22, 2);
  }
  if (n > 0.8) {
    for (let i = 0; i < 4; i++) {
      rect(ctx, '#819dc017', Math.floor(n * 14) + i * 2, Math.floor(n * 20) - i * 2, 3, 2);
    }
  }
};

const crate = (ctx: Pen) => {
  rect(ctx, '#0a1020', 0, 0, 64, 64);
  rect(ctx, '#3e2a2b', 2, 2, 60, 60);
  rect(ctx, '#855136', 2, 2, 60, 54);
  rect(ctx, '#b67a48', 4, 2, 56, 50);
  rect(ctx, '#503332', 8, 6, 48, 42);
  rect(ctx, '#815036', 10, 10, 44, 38);
  for (let i = 0; i < 4; i++) rect(ctx, '#613c32', 10, 16 + i * 10, 44, 2);
  for (let i = 0; i < 20; i++) {
    for (const x of [8 + i * 2, 48 - i * 2]) {
      rect(ctx, '#533633', x, 8 + i * 2, 8, 4);
      rect(ctx, '#aa693f', x, 6 + i * 2, 8, 4);
      rect(ctx, '#c8884d', x, 6 + i * 2, 6, 2);
    }
  }
  rect(ctx, '#e2a766', 4, 2, 56, 2);
  rect(ctx, '#da9856', 6, 48, 52, 2);
  for (const x of [2, 52]) {
    for (const y of [2, 44]) {
      rect(ctx, '#202737', x, y, 10, 12);
      rect(ctx, '#526071', x, y, 10, 8);
      rect(ctx, '#91a2ac', x, y, 10, 2);
      rect(ctx, '#182334', x + 4, y + 4, 2, 2);
    }
    rect(ctx, '#1c2434', x, 54, 10, 8);
  }
  rect(ctx, '#e7c38b', 37, 35, 14, 9);
  for (let x = 39; x < 50; x += 3) rect(ctx, '#3b3040', x, 37, 1, 4);
};

const vent = (ctx: Pen) => {
  rect(ctx, '#080e1c', 0, 0, 64, 64);
  rect(ctx, '#1b2c43', 2, 2, 60, 60);
  rect(ctx, '#415975', 2, 2, 60, 50);
  rect(ctx, '#66809b', 2, 2, 60, 2);
  rect(ctx, '#0b1829', 6, 6, 52, 42);
  for (let i = 0; i < 6; i++) {
    rect(ctx, '#273a51', 8, 8 + i * 6, 48, 4);
    rect(ctx, '#506887', 8, 8 + i * 6, 48, 2);
  }
  rect(ctx, '#192e46', 30, 8, 4, 38);
  for (let i = 0; i < 5; i++) rect(ctx, '#83b6cd', 8 + i * 4, 56, 2, 2);
  rect(ctx, '#f3ae5e', 48, 56, 8, 2);
};

const stripes = (ctx: Pen, x: number, y: number, width: number) => {
  rect(ctx, '#131d2b', x, y, width, 6);
  for (let dx = 0; dx <= width - 10; dx += 12) {
    for (let i = 0; i < 3; i++) rect(ctx, '#c39647', x + dx + 4 - i * 2, y + i * 2, 6, 2);
  }
};

const bulkhead = (ctx: Pen, tiles: string[], c: number, r: number) => {
  const steel = (x: number, y: number) => '#v^<>E'.includes(tiles[y]?.[x] ?? '');
  const n = hash(c, r);
  const face = !steel(c, r + 1) || r === ROWS - 1;
  const h = face ? 20 : 32;
  rect(ctx, '#101929', 0, 0, 32, 32);
  rect(ctx, n > 0.45 ? '#344864' : '#314560', 0, 0, 32, h);
  if (!steel(c - 1, r) || c === 0) {
    rect(ctx, '#0b1527', 0, 0, 4, h);
    rect(ctx, '#627d99', 2, 0, 3, h);
  }
  if (!steel(c + 1, r) || c === COLS - 1) {
    rect(ctx, '#18253e', 27, 0, 5, h);
    rect(ctx, '#526985', 27, 0, 2, h);
  }
  if (!steel(c, r - 1) || !r) {
    rect(ctx, '#0c172b', 0, 0, 32, 2);
    rect(ctx, '#6883a0', 2, 2, 28, 2);
  }
  rect(ctx, '#1c304a', 6, 5, 2, 2);
  rect(ctx, '#536c87', 6, 7, 2, 1);
  rect(ctx, '#1c304a', 23, h - 6, 2, 2);
  if (face) {
    rect(ctx, '#59718b', 0, 18, 32, 2);
    rect(ctx, '#1e304b', 0, 22, 30, 7);
    rect(ctx, '#304666', 4, 22, 22, 2);
    rect(ctx, '#090f20', 0, 30, 32, 2);
    if (n < 0.25 && tiles[r][c] === '#') stripes(ctx, 3, 11, 24);
  } else if (n < 0.23) {
    rect(ctx, '#1b2e48', 8, 10, 16, 14);
    for (let i = 0; i < 3; i++) rect(ctx, '#455c77', 10, 12 + i * 4, 12, 2);
  }
};

// Change the ambient light without tinting the danger or pickup colors.
const lighting: Record<string, [string, string]> = {
  'Loading Bay': ['#263e63', '#4cdfff'],
  'Split Signal': ['#3c2865', '#ba91ff'],
  'Night Shift': ['#0d4147', '#4ae3cd'],
  'Switchyard': ['#503429', '#ffae52'],
  'Cross Talk': ['#272961', '#6ba4ff'],
  Lockdown: ['#532341', '#ff81b2'],
  'Power Cut': ['#143c55', '#4ce1ff'],
  Bypass: ['#41265c', '#c09aff'],
  Watchtower: ['#443034', '#ffb968'],
  Switchback: ['#12473f', '#78f7b5'],
};

const light = (ctx: Pen, x: number, y: number, tint: string) => {
  rect(ctx, '#091224', x - 19, y - 4, 38, 10);
  rect(ctx, '#267aa4', x - 15, y - 2, 30, 6);
  rect(ctx, tint, x - 13, y - 2, 26, 4);
  rect(ctx, '#e4fffd', x - 12, y - 2, 24, 2);
  glow(ctx, x, y, 33, tint + '60');
  glow(ctx, x, y + 18, 80, tint + '30');
};

// The floor and all its detail are painted once on entry, behind moving light.
export const scenery = (run: Run): HTMLCanvasElement => {
  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const ctx = canvas.getContext('2d')!;
  const { tiles, grid, name } = run.room;
  const [ambient, tint] = lighting[name];
  const eachTile = (paint: (c: number, r: number, s: string) => void) =>
    tiles.forEach((line, r) => [...line].forEach((s, c) => {
      ctx.setTransform(1, 0, 0, 1, c * TILE, r * TILE);
      paint(c, r, s);
    }));
  rect(ctx, '#101d30', 0, 0, WIDTH, HEIGHT);
  eachTile((c, r) => deck(ctx, c, r));
  ctx.resetTransform();
  for (const y of [5 * TILE, 10 * TILE]) {
    for (let x = TILE; x < WIDTH - TILE; x += 24) rect(ctx, '#59637655', x, y, 14, 2);
  }
  if (run.route.mode === 'campaign') {
    label(ctx, String(run.route.level).padStart(2, '0'), 154, 188, '#34445a', 4, 1);
    rect(ctx, '#34445a', 132, 220, 45, 3);
  }
  for (let i = 0; i < 2200; i++) {
    rect(ctx, i % 2 ? '#b1caef0d' : '#08122744', Math.floor(hash(i, 2) * WIDTH),
      Math.floor(hash(i, 5) * HEIGHT), 1 + i % 4, 1 + i % 2);
  }
  eachTile((c, r) => {
    if (grid[r][c] !== 1) return;
    rect(ctx, '#02081a7a', 6, 9, 32, 32);
    rect(ctx, '#02091b50', 0, 4, 32, 32);
  });
  eachTile((c, r, s) => {
    if (grid[r][c] !== 1) return;
    if (s !== 'X' && s !== 'H') bulkhead(ctx, tiles, c, r);
    else if (tiles[r - 1]?.[c] !== s && tiles[r][c - 1] !== s) (s === 'X' ? crate : vent)(ctx);
  });
  ctx.resetTransform();
  // Bolt a few control boxes to broad wall faces.
  for (let r = 1; r < ROWS - 2; r += 2) {
    for (let c = 1; c < COLS - 2; c += 3) {
      if (tiles[r].slice(c, c + 2) !== '##' || tiles[r + 1].slice(c, c + 2) !== '##') continue;
      const x = c * TILE + 10;
      const y = r * TILE + 8;
      rect(ctx, '#192944', x, y, 40, 28);
      rect(ctx, '#506781', x + 2, y + 2, 36, 22);
      rect(ctx, '#23334c', x + 4, y + 4, 32, 16);
      for (let i = 0; i < 3; i++) {
        rect(ctx, '#384d68', x + 6, y + 6 + i * 4, 16, 2);
        rect(ctx, i === 0 ? tint : '#65788b', x + 27, y + 6 + i * 4, 6, 2);
      }
    }
  }
  // Top and bottom cable runs, broken up by clamps and warning bands.
  for (const y of [6, HEIGHT - 24]) {
    rect(ctx, '#121f35', 4, y, WIDTH - 8, 12);
    for (const dy of [2, 8]) {
      rect(ctx, '#364e6b', 4, y + dy, WIDTH - 8, 4);
      rect(ctx, '#546b89', 4, y + dy, WIDTH - 8, 1);
    }
    for (let x = 8; x < WIDTH; x += 64) {
      rect(ctx, '#15253d', x, y - 2, 12, 16);
      rect(ctx, '#465e7a', x + 2, y - 2, 8, 14);
      rect(ctx, '#678099', x + 2, y - 2, 8, 2);
    }
  }
  if (name !== 'Loading Bay') {
    ctx.globalCompositeOperation = 'color';
    rect(ctx, ambient + 'a8', 0, 0, WIDTH, HEIGHT);
    ctx.globalCompositeOperation = 'source-over';
  }
  for (const c of [2, 10, 17, 28]) {
    const top = grid.findIndex(row => row[c] !== 1);
    if (tiles[top - 1]?.[c] === '#') light(ctx, c * TILE + 16, top * TILE - 8, tint);
  }
  for (const c of [4, 16, 23, 29]) light(ctx, c * TILE, HEIGHT - 11, tint);
  return canvas;
};
