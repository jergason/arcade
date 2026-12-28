import { at, boardScale, circle, gold, ink, paper, rect, shape, type Pen } from './art';
import { HEIGHT, ROWS, TILE, WIDTH } from './constants';
import type { Run } from './run';

const brass = '#e8af5d';
const velvet = '#371422';

const fan = (ctx: Pen, x: number, y: number, size: number, color: string) => {
  at(ctx, x, y, 0, () => {
    ctx.scale(size, size);
    for (let i = -3; i <= 3; i++) at(ctx, 0, 0, i * 0.38, () => {
      ctx.scale(1, 1 - Math.abs(i) * 0.115);
      shape(ctx, color, 'M0 0L-2 -13L0 -17L2 -13Z');
    });
  });
};

const safe = (ctx: Pen) => {
  rect(ctx, ink, -32, -32, 64, 64);
  rect(ctx, brass, -28, -28, 56, 56);
  rect(ctx, '#52313a', -26, -26, 52, 52);
  for (const y of [-16, 5]) rect(ctx, brass, -29, y, 7, 11);
  circle(ctx, ink, 2, 2, 20);
  circle(ctx, brass, 2, 0, 17);
  circle(ctx, ink, 2, 0, 12);
  for (let i = 0; i < 12; i++) at(ctx, 2, 0, i * Math.PI / 6, () => rect(ctx, velvet, -1, 12, 2, 3));
  circle(ctx, '#aa7547', 2, 0, 7);
  shape(ctx, paper, 'M2 1L7 -10L10 -8Z');
};

const trunk = (ctx: Pen) => {
  shape(ctx, '#85302b', 'M-30 -25L30 -27L29 29L-30 28Z', ink, 4);
  shape(ctx, '#d78840', 'M-30 -25L30 -27L29 21L-30 23Z');
  shape(ctx, '#ebaa56', 'M-29 -25L30 -27L29 -22L-29 -21Z');
  shape(ctx, null, 'M-6 -24V-30H6V-24', ink, 4);
  for (const x of [-18, 18]) {
    rect(ctx, '#633728', x - 3, -25, 6, 53);
    rect(ctx, ink, x - 4, 7, 8, 10);
    rect(ctx, gold, x - 3, 9, 6, 4);
  }
  fan(ctx, 0, 5, 1.15, '#79352a');
  fan(ctx, 0, 5, 0.7, paper);
};

const floor = (ctx: Pen) => {
  const carpet = ctx.createLinearGradient(0, 0, 0, HEIGHT);
  carpet.addColorStop(0, '#e4a660');
  carpet.addColorStop(0.36, '#ffdfaa');
  carpet.addColorStop(0.66, '#ffe4b6');
  carpet.addColorStop(1, '#efb36b');
  rect(ctx, carpet, 0, 0, WIDTH, HEIGHT);
  for (let y = 0; y <= HEIGHT; y += TILE) {
    for (let x = 0; x <= WIDTH; x += TILE) at(ctx, x, y, 0, () => {
      if ((x + y) % (2 * TILE)) {
        shape(ctx, '#fff3c424', 'M0 -31L31 0L0 31L-31 0Z', '#ae6d321f');
      } else {
        shape(ctx, '#ae6d322e', 'M0 -4L2 0L0 4L-2 0Z');
      }
    });
  }
};

const drapes = (ctx: Pen, room: Run['room']) => {
  rect(ctx, velvet, 0, 0, WIDTH, HEIGHT);
  for (let x = 0; x < WIDTH; x += 16) {
    const fold = ctx.createLinearGradient(x, 0, x + 16, 0);
    fold.addColorStop(0, '#460f23');
    fold.addColorStop(0.42, '#9f2940');
    fold.addColorStop(1, '#340e21');
    rect(ctx, fold, x, 0, 16, HEIGHT);
  }
  const shadow = ctx.createLinearGradient(0, 0, 0, HEIGHT);
  shadow.addColorStop(0, '#200e1a9d');
  shadow.addColorStop(0.15, '#200e1a0c');
  shadow.addColorStop(0.38, '#200e1acd');
  shadow.addColorStop(1, '#1e101bec');
  rect(ctx, shadow, 0, 0, WIDTH, HEIGHT);

  for (const row of [1, ROWS - 2]) {
    const line = room.grid[row].map(v => v === 1 ? '#' : '.').join('');
    for (const group of line.matchAll(/#{2,}/g)) {
      const x = group.index! * TILE;
      const width = group[0].length * TILE;
      if (row === 1) {
        at(ctx, x + 8, 0, 0, () => {
          const w = (width - 16) / 2;
          const swag = `M0 0Q${w / 2} 56 ${w} 0Q${1.5 * w} 56 ${2 * w} 0`;
          shape(ctx, null, swag, velvet, 5);
          shape(ctx, null, swag, brass, 1.5);
          for (const dx of [0.5, 1.5]) circle(ctx, brass, w * dx, 28, 2.2);
        });
      } else {
        const scale = Math.min(3.5, width / 29);
        fan(ctx, x + width / 2, HEIGHT - 10, scale, '#b07848');
        fan(ctx, x + width / 2, HEIGHT - 10, scale * 0.65, velvet);
      }
    }
  }
  for (const y of [10, HEIGHT - 10]) {
    rect(ctx, brass, 0, y, WIDTH, 1.4);
    for (let x = TILE; x < WIDTH; x += TILE * 3) at(ctx, x, y, 0, () => {
      const light = ctx.createRadialGradient(0, 0, 2, 0, 0, 46);
      light.addColorStop(0, '#ffc966a6');
      light.addColorStop(0.35, '#fe932e42');
      light.addColorStop(1, '#fe932e00');
      circle(ctx, light, 0, 0, 46);
      shape(ctx, paper, 'M0 -6L4 0L0 6L-4 0Z', brass, 2);
    });
  }
};

const grain = (ctx: Pen) => {
  const tile = document.createElement('canvas');
  tile.width = tile.height = 192;
  const brush = tile.getContext('2d')!;
  const dots = brush.createImageData(tile.width, tile.height);
  let seed = 2355;
  for (let i = 0; i < dots.data.length; i += 4) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const tone = seed >>> 31 ? 255 : 25;
    dots.data.fill(tone, i, i + 3);
    dots.data[i + 3] = (seed >>> 8) % 24;
  }
  brush.putImageData(dots, 0, 0);
  rect(ctx, ctx.createPattern(tile, 'repeat')!, 0, 0, WIDTH, HEIGHT);
};

export const scenery = ({ room }: Run) => {
  const canvas = document.createElement('canvas');
  canvas.width = WIDTH * boardScale;
  canvas.height = HEIGHT * boardScale;
  const ctx = canvas.getContext('2d')!;
  ctx.scale(boardScale, boardScale);
  floor(ctx);

  const walls = new Path2D();
  const edges = new Path2D();
  room.grid.forEach((row, j) => row.forEach((tile, i) => {
    if (tile !== 1) return;
    walls.rect(i * TILE, j * TILE, TILE, TILE);
    for (const [dx, dy] of [[0, 1], [1, 0], [0, -1], [-1, 0]]) {
      if ((room.grid[j + dy]?.[i + dx] ?? 1) === 1) continue;
      const x = (i + (dx + 1) / 2) * TILE;
      const y = (j + (dy + 1) / 2) * TILE;
      edges.moveTo(x - dy * TILE / 2, y - dx * TILE / 2);
      edges.lineTo(x + dy * TILE / 2, y + dx * TILE / 2);
    }
  }));
  at(ctx, 6, 7, 0, () => shape(ctx, '#78384349', walls));
  ctx.save();
  ctx.clip(walls);
  drapes(ctx, room);
  ctx.lineCap = 'square';
  shape(ctx, null, edges, ink, 19);
  shape(ctx, null, edges, brass, 14);
  shape(ctx, null, edges, velvet, 10);
  shape(ctx, null, edges, '#a4583d', 5);
  shape(ctx, null, edges, ink, 3);
  ctx.restore();

  room.tiles.forEach((row, j) => [...row].forEach((tile, i) => {
    if (tile !== 'X' && tile !== 'H') return;
    if (row[i - 1] === tile || room.tiles[j - 1]?.[i] === tile) return;
    at(ctx, (i + 1) * TILE, (j + 1) * TILE, tile === 'X' ? 0.023 : -0.016,
      () => tile === 'X' ? trunk(ctx) : safe(ctx));
  }));
  grain(ctx);
  return canvas;
};
