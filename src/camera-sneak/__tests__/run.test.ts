import { describe, expect, it } from 'vitest';
import { COLS, GEMS, ROWS, STEP, TILE } from '../constants';
import { center, generateLevel, rooms, type Route } from '../procgen';
import { createRun, tick, type Input, type Run } from '../run';
import { buildConePolygon, isPointInCone, wallCorners } from '../vision';

const right = { x: 1, y: 0, sneak: false };
const stop = { ...right, x: 0 };
const advance = (run: Run, input: Input, seconds: number) => {
  for (let i = 0; i < Math.round(seconds / STEP); i++) run = tick(run, input, STEP);
  return run;
};
const first = () => createRun({ mode: 'campaign', level: 1 });

const checkMap = (route: Route) => {
  const { grid, gems, start, exit, cameras, guards } = generateLevel(route);
  expect(grid.length).toBe(ROWS);
  expect(grid.every(row => row.length === COLS)).toBe(true);
  expect(gems.length).toBe(GEMS);
  for (const { col, row, wallCol, wallRow, phase } of cameras) {
    expect(grid[row][col]).toBe(0);
    expect(grid[wallRow][wallCol]).toBe(1);
    expect(Number.isFinite(phase)).toBe(true);
  }
  for (const { waypoints: [a, b] } of guards) {
    for (let c = Math.min(a.col, b.col); c <= Math.max(a.col, b.col); c++)
      for (let r = Math.min(a.row, b.row); r <= Math.max(a.row, b.row); r++)
        expect(grid[r][c]).not.toBe(1);
  }
  const visited = new Set<number>();
  const visit = (x: number, y: number) => {
    const id = x + COLS * y;
    if (visited.has(id) || grid[y][x] === 1) return;
    visited.add(id);
    visit(x + 1, y); visit(x - 1, y); visit(x, y + 1); visit(x, y - 1);
  };
  visit(Math.floor(start.x / TILE), Math.floor(start.y / TILE));
  for (const p of [...gems, exit])
    expect(visited.has(Math.floor(p.x / TILE) + COLS * Math.floor(p.y / TILE))).toBe(true);
};

describe('routes', () => {
  it.each(rooms.map((room, i) => [room.name, i + 1] as const))('%s has clear mounts, patrols and routes', (_, level) => {
    checkMap({ mode: 'campaign', level });
  });

  it('keeps remixes connected and repeatable', () => {
    for (let level = 1; level <= 40; level++) {
      const route = { mode: 'remix', seed: 44, level } as const;
      checkMap(route);
      expect(generateLevel(route)).toEqual(generateLevel(route));
    }
  });
});

describe('crossings', () => {
  it('allows planning before the first move and identical retries', () => {
    const run = first();
    expect(advance(run, stop, 10)).toBe(run);
    expect(advance(run, right, 1.5)).toEqual(advance(first(), right, 1.5));
  });

  it('normalizes diagonals, slides along walls and makes no progress into them', () => {
    const run = first();
    const { player } = advance(run, { ...right, y: 1 }, 0.2);
    expect(Math.hypot(player.x - run.player.x, player.y - run.player.y)).toBeCloseTo(TILE);
    const wall = advance(run, { ...stop, x: -1 }, 1);
    expect(wall.moving).toBe(false);
    expect(wall.player.x).toBeGreaterThanOrEqual(TILE + 8);
    expect(advance(wall, { ...right, x: -1, y: 1 }, 0.1).player.y).toBeGreaterThan(wall.player.y);
  });

  it('casts to the face of cover and respects it on both sides', () => {
    const { room: { grid }, cameras } = first();
    const cam = { ...cameras[0], ...center(13, 7), currentAngle: 0 };
    const beam = buildConePolygon(grid, cam, wallCorners(grid));
    expect(beam.every(p => Math.abs(p.x - 14 * TILE) < 0.01)).toBe(true);
    expect(isPointInCone(grid, 14 * TILE - 1, cam.y, cam)).toBe(true);
    expect(isPointInCone(grid, 18 * TILE + 1, cam.y, cam)).toBe(false);
  });

  it('ramps up much faster in a double beam, cools in cover and keeps a lost ghost lost', () => {
    const run = first();
    const cam = { ...run.cameras[0], ...center(1, 7), baseAngle: 0, sweep: 0 };
    const exposed = { ...run, phase: 'playing' as const, cameras: [cam] };
    const graze = advance(exposed, stop, 0.25);
    expect(graze.phase).toBe('playing');
    expect(graze.exposure).toBeGreaterThan(0);
    expect(advance({ ...exposed, cameras: [cam, cam] }, stop, 0.25).phase).toBe('caught');
    const safe = advance({ ...graze, cameras: [] }, stop, 1);
    expect(safe.exposure).toBe(0);
    expect(safe.ghost).toBe(false);
  });

  it('never credits a simultaneous capture and escape', () => {
    const run = first();
    const cam = { ...run.cameras[0], ...center(29, 7), baseAngle: 0, sweep: 0 };
    const finish = { ...run, player: run.room.exit, cameras: [cam], exposure: 0.999 };
    expect(tick(finish, right, STEP).phase).toBe('caught');
    const won = tick({ ...finish, cameras: [] }, right, STEP);
    expect(won.phase).toBe('won');
    expect(tick(won, right, STEP)).toBe(won);
  });
});

// Replay real inputs through the same 120 Hz simulation as the browser.
// Each letter moves one tile, lowercase holds sneak, W waits 200 ms.
const routes = [
  'RRRRRURRrrRRDDDRRDDRRRUuuRRUrrRRrdrruULURRRRDD',
  'RRDddrdrULULUUURRRrrrrrdrrddrrrruuuuLLURRURRRDDDDwwrRURRURRRRRD',
  'RrruuUUUUUURURRRRDDDdddwrURRRDDDRrrrruUrrURURRRRRDDDDLDRUuuuuURRRU',
  'RDDDDRRDDDruURRuuUURRRRRruurDldrdrddRRRRDDDDRRRRUUUUUrdRRRRRD',
  'RURrrrruuurddddruldDDddrRRRDRRRLLLULLLwwwwwurrurrrrrurrRrRURrrrRRRR',
  'RDDDrrrrruuuurddwdrrrrrrURUDrrrrUURRRrdrrlUULudRDDRRRRR',
];

it.each(rooms.map(({ name }, i) => [name, i] as const))('can clear %s unseen with every gem', (_, index) => {
  const start = createRun({ mode: 'campaign', level: index + 1 });
  const end = [...routes[index]].reduce((run, key) => {
    const dir = key.toUpperCase();
    const sneak = key !== dir;
    const x = Number(dir === 'R') - Number(dir === 'L');
    const y = Number(dir === 'D') - Number(dir === 'U');
    return advance(run, { x, y, sneak }, sneak && dir !== 'W' ? 0.4 : 0.2);
  }, start);
  expect(end).toMatchObject({ phase: 'won', ghost: true, loot: GEMS });
});

it('lets the player preview sneak range without moving or starting the clock', () => {
  const before = first();
  const hidden = advance(before, { ...stop, sneak: true }, 2);
  expect(hidden.phase).toBe('ready');
  expect(hidden.elapsed).toBe(0);
  expect(hidden.cameras[0].range).toBeLessThan(before.cameras[0].range);
  expect(advance(hidden, stop, 1)).toEqual(before);
});

it('gives the player time to learn about exposure on the first crossing', () => {
  const run = advance(first(), right, 2.3);
  expect(run.phase).toBe('playing');
  expect(run.ghost).toBe(false);
  expect(run.player.x).toBeGreaterThan(TILE * 13);
});

it('guides a slight near miss around a corner but stops against a solid face', () => {
  const run = first();
  const x = 14 * TILE - 9;
  const lip = { ...run, player: { x, y: 6 * TILE - 4 } };
  const face = { ...run, player: { x, y: 6 * TILE + 10 } };
  expect(advance(lip, right, 0.1).player.x).toBeGreaterThan(x);
  expect(advance(face, right, 0.1).player).toEqual(face.player);
});

describe('patrols', () => {
  it('reacts to running but not to crouching or standing still', () => {
    const run = createRun({ mode: 'campaign', level: 3 });
    const nearby = { ...run, player: center(14, 5) };
    const noisy = tick(nearby, right, STEP);
    expect(noisy.guards[0].noiseTimer).toBeGreaterThan(0);
    expect(noisy.guards[0].currentAngle).toBeLessThan(-80);
    expect(tick(nearby, { ...right, sneak: true }, STEP).guards[0].noiseTimer).toBe(0);
    expect(tick(noisy, stop, STEP).guards[0].noiseTimer).toBeLessThan(noisy.guards[0].noiseTimer);
    expect(advance({ ...noisy, player: run.room.start }, stop, 1.1).guards[0].noiseTimer).toBe(0);
  });
});

it('leaves the entrance clear during the first second of play', () => {
  const campaign = rooms.map((_, i): Route => ({ mode: 'campaign', level: i + 1 }));
  const remixes = Array.from({ length: 120 }, (_, i): Route => ({ mode: 'remix', seed: i * 17, level: i + 1 }));
  for (const route of [...campaign, ...remixes]) {
    const start = createRun(route);
    expect(advance({ ...start, phase: 'playing' }, stop, 1).ghost).toBe(true);
  }
});
