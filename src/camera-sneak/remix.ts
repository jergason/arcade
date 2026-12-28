import { center, COLS, ROWS, SNEAK_RANGE, SNEAK_SPEED, TILE } from './constants';
import { vertical } from './lasers';
import { score, sealPockets } from './quality';
import type { CameraDef, Feature, GeneratedLevel, GuardDef, Point, TileType } from './types';

const mulberry32 = (seed: number) => () => {
  seed = seed + 0x6D2B79F5 | 0;
  let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
  t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
  return ((t ^ t >>> 14) >>> 0) / 4294967296;
};

const beat = TILE / SNEAK_SPEED;
const tau = Math.PI * 2;
interface Crossing {
  col: number;
  row: number;
  arrival: number;
  period: number;
}

// The lens sits two pixels out from the wall face. At sneak range it
// reaches half the mount depth to either side of the target on that row.
const mountDepth = (tiles: number) => tiles - 0.5 - 2 / TILE;
const leadingEdge = (dx: number, depth: number) => dx - Math.sign(dx) * mountDepth(depth) / 2;

// Work backwards from the moment the player passes the gem. At that
// instant the two lenses point inwards, past the crouching player's lane.
// Cap their reach just beyond the lane, so a sweep still closes the gap.
const lens = (gate: Crossing, dx: number, dy: number, skew: number): CameraDef => {
  const wallCol = gate.col + dx;
  const wallRow = gate.row + dy;
  const direction = Math.sign(dy);
  const depth = mountDepth(Math.abs(dy));
  const distance = Math.hypot(depth, depth * 0.5);
  const speed = tau / gate.period;
  const peak = Math.sign(dx || 1) * -direction * Math.PI / 2;
  return {
    col: wallCol, row: wallRow - direction, wallCol, wallRow,
    x: center(wallCol, wallRow).x,
    y: center(wallCol, wallRow).y - direction * (TILE / 2 + 2),
    baseAngle: -direction * 90, speed,
    phase: peak - (gate.arrival + skew) * speed,
    range: distance * TILE / SNEAK_RANGE,
    sweep: 54, halfAngle: 18,
  };
};

export interface Leg {
  // Tile coordinates. Approach the first point, wait, then cross in a
  // straight line to the second. The replay tests use ordinary inputs.
  from: Point;
  to: Point;
  wait: number;
}

// Rotate the main decision, so two successive rooms never share it.
export const scenarioFor = (seed: number, level: number) => {
  const scenarios = ['duct', 'patrol', 'switchback', 'relay'] as const;
  const stride = seed & 4 ? -1 : 1;
  const offset = ((seed >>> 0) + stride * (level - 1)) % scenarios.length;
  return scenarios[(offset + scenarios.length) % scenarios.length];
};

const layout = (seed: number, level: number, rng: () => number) => {
  const pick = <T>(items: readonly T[]): T => items[Math.floor(rng() * items.length)];
  const coin = () => rng() < 0.5;
  const scenario = scenarioFor(seed, level);
  const flip = coin();
  const mirror = (r: number) => flip ? ROWS - 1 - r : r;
  const middle = mirror(scenario === 'patrol' ? pick([6, 7]) : pick([4, 5]));
  const returning = scenario === 'switchback';
  const entry = returning ? mirror(4) : mirror(pick([6, 7, 8, 9, 10]));
  const finish = returning ? mirror(11) : pick([6, 7, 8, 9, 10].map(mirror).filter(r => Math.abs(r - entry) >= 2));
  const approach = coin() ? 1 : -1;
  const startRow = entry + approach * (returning ? 2 : pick([2, 3]));
  const exitRow = returning ? finish + (coin() ? 2 : -2)
    : pick([4, 6, 8, 10, 12].filter(r => Math.abs(finish - r) >= 2 && Math.abs(startRow - r) >= 2));
  const exitCol = returning ? 1 : 30;
  return {
    level, rng, pick, coin, scenario, mirror, middle, flip, returning,
    entry, finish, approach, startRow, exitCol, exitRow,
  };
};
type Layout = ReturnType<typeof layout>;

// Keep a running schedule in tile units. Each room describes the gems in
// traversal order, the clock supplies the phase target for each mount.
const schedule = ({ level, startRow, rng, pick }: Layout) => {
  const legs: Leg[] = [];
  let time = 0;
  let cursor = { x: 2, y: startRow };
  const crossing = (col: number, row: number, to: Point): Crossing => {
    const from = col === to.x ? { ...cursor, x: col } : { ...cursor, y: row };
    const wait = 0.2 * (2 + Math.floor(rng() * 10));
    const period = pick([6.4, 6.8, 7.2, 7.6]) - Math.min(level - 1, 4) * 0.12;
    time += beat * Math.hypot(cursor.x - from.x, cursor.y - from.y) + wait;
    const arrival = time + beat * Math.hypot(col - from.x, row - from.y);
    legs.push({ from, to, wait });
    time += beat * Math.hypot(to.x - from.x, to.y - from.y);
    cursor = to;
    return { col, row, arrival, period };
  };
  return { legs, crossing };
};

const builder = (spec: Layout) => {
  const { coin, startRow } = spec;
  const start = center(2, startRow);
  const board = Array.from({ length: ROWS }, (_, r) => Array.from({ length: COLS }, (_, c): string =>
    !c || !r || c === COLS - 1 || r === ROWS - 1 ? '#' : '.'));
  const block = (x: number, y: number, w: number, h: number, tile = '#') => {
    for (let r = y; r < y + h; r++) board[r].fill(tile, x, x + w);
  };
  const cover = (x: number, y: number) => block(x, y, 2, 2, coin() ? 'X' : 'H');
  const cameras: CameraDef[] = [];
  const guards: GuardDef[] = [];
  const gems: Point[] = [];
  const route = schedule(spec);
  const crossing = (col: number, row: number, to: Point) => {
    gems.push(center(col, row));
    board[row][col] = '*';
    return route.crossing(col, row, to);
  };

  const mount = (cam: CameraDef) => {
    board[cam.wallRow][cam.wallCol] = cam.baseAngle === 180 ? '<' : cam.baseAngle > 0 ? 'v' : '^';
    const safeRange = Math.hypot(cam.x - start.x, cam.y - start.y) - TILE / 2;
    cameras.push({ ...cam, range: Math.min(cam.range, safeRange) });
  };

  // Cut away unused corners. Keep the approach, exit, and the vertical
  // movement between crossings clear. The long walls step down into cover.
  const recess = (x: number, width: number, fromTop: boolean, depth: number) =>
    block(x, fromTop ? 1 : ROWS - depth - 1, width, depth);
  const guard = (row: number, left = 14, right = 18) => {
    const [a, b] = coin() ? [left, right] : [right, left];
    guards.push({
      waypoints: [{ col: a, row }, { col: b, row }],
      speed: 1.55, halfAngle: 26, range: TILE * 4.2, pauseTime: 0.75,
    });
  };
  return { board, start, cameras, guards, gems, legs: route.legs, crossing, block, cover, mount, recess, guard };
};
type Builder = ReturnType<typeof builder>;

const switchback = (spec: Layout, build: Builder): Feature => {
  const { entry, finish, flip, mirror, exitCol, pick, coin } = spec;
  const { block, cover, guard, recess, mount, crossing } = build;
  // Fold the route back on itself. Cutting through the break in the
  // partition saves a long trip around the end, but crosses the patrol.
  const gap = pick([15, 16, 17]);
  const turn = pick([26, 27, 28]);
  block(1, 7, gap - 1, 2);
  block(gap + 5, 7, turn - gap - 6, 2);
  guard(mirror(7), gap, gap + 4);
  // Funnel the outside route towards the camera on the bend.
  for (const top of [true, false]) {
    recess(23, 8, top, 2);
    recess(turn + 2, 29 - turn, top, 5);
  }
  for (const row of [entry, finish]) {
    const col = pick([8, 9, 10]);
    const outward = row === entry;
    const direction = outward ? 1 : -1;
    const gate = crossing(col, row, { x: outward ? turn : exitCol, y: row });
    const handedness = coin() ? -1 : 1;
    for (const edge of [-1, 1]) {
      const dx = handedness * edge * pick([1, 2]);
      const cam = lens(gate, dx, edge * 3, direction * leadingEdge(dx, 3) * beat);
      block(cam.wallCol - 1, cam.wallRow, 3, 1);
      mount(cam);
    }
    cover(col - 4, row + (handedness > 0 ? 1 : -2));
    cover(col + 3, row + (handedness > 0 ? -2 : 1));
    cover(pick([19, 20, 21]), row + (coin() ? 1 : -2));
    recess(14, 4, row === 4, pick([1, 2]));
    if (outward) {
      // Rotate a single lens to face the vertical leg around the bend.
      const bend = crossing(turn, mirror(7), { x: turn, y: finish });
      const cam = lens({ ...bend, col: bend.row, row: bend.col }, 0, 3, (flip ? 1 : -1) * 0.46);
      block(turn + 3, bend.row - 1, COLS - turn - 3, 3);
      mount({ ...cam, x: cam.y, y: cam.x, col: cam.row, row: cam.col,
        wallCol: cam.wallRow, wallRow: cam.wallCol, baseAngle: 180, phase: cam.phase + Math.PI });
    }
  }
  return { kind: 'none' };
};

const throughRoom = (spec: Layout, build: Builder): Feature => {
  const { entry, finish, startRow, exitRow, scenario, middle, approach, flip, mirror, coin, pick, rng } = spec;
  const { block, cover, guard, recess, mount, cameras, crossing } = build;

  // Each wing alternates between a short diagonal pinch and a broad atrium.
  // Shoulders extend all the way to the perimeter so there's no edge bypass.
  const wing = (gate: Crossing) => {
    const handedness = gate.col === 7 ? approach : coin() ? 1 : -1;
    const tight = coin();
    for (const side of [-1, 1]) {
      const depth = tight || coin() ? 3 : 4;
      const dx = handedness * side * (depth === 4 ? 1 : pick([1, 2]));
      const edge = leadingEdge(dx, depth);
      const cam = lens(gate, dx, depth * side, edge * beat * 0.7 + (rng() - 0.5) * 0.18);
      const width = pick([2, 3, 4]);
      const x = cam.wallCol - (dx > 0 ? width - 2 : 1);
      const y = cam.wallRow;
      block(x, side < 0 ? 1 : y, width, side < 0 ? y : ROWS - 1 - y);
      mount(cam);
      // Recessed cargo stacks make shelter on either side of the crossing.
      const stack = gate.col + (dx < 0 ? 2 : gate.col === 7 ? -3 : -4);
      cover(stack, side < 0 ? gate.row - pick([3, 4]) : gate.row + pick([2, 3]));
    }
  };

  recess(1, 3, approach > 0, Math.max(2, (approach > 0 ? entry : 15 - entry) - 3));
  recess(1, 3, approach < 0, Math.max(0, (approach < 0 ? startRow : 15 - startRow) - 2));
  recess(28, 3, true, Math.min(finish, exitRow) - 2);
  recess(28, 3, false, 13 - Math.max(finish, exitRow));
  for (const x of [10, 19]) {
    recess(x, 4, true, pick([1, 2, 3]));
    recess(x, 4, false, pick([1, 2, 3]));
  }
  wing(crossing(7, entry, { x: 12, y: entry }));
  const hub = crossing(16, middle, { x: 20, y: middle });
  if (scenario === 'patrol') {
    // A third, tighter crossing. Skirting its flank puts you on patrol turf.
    const sign = coin() ? -1 : 1;
    for (const side of [-1, 1]) {
      const cam = lens(hub, sign * side, side * 3, 0);
      block(cam.wallCol - 1, cam.wallRow - Number(side < 0), 3, 2);
      mount(cam);
    }
    guard(mirror(12));
    recess(14, 5, !flip, 2);
    cover(13, mirror(2) - Number(flip));
    cover(18, mirror(2) - Number(flip));
    recess(14, 5, flip, 1);
  } else {
    // A fork. One side holds a gem, the other a tool for skipping
    // the next crossing. Going for both costs a trip around the island.
    const depth = middle === 4 || middle === 11 ? 3 : 4;
    const cam = lens(hub, 0, flip ? depth : -depth, -0.46);
    block(15, cam.wallRow, 3, 1);
    mount(cam);
    if (scenario === 'relay') {
      // The switch is tucked into the inside corner of the transformer.
      block(14, 6, 5, 4);
      cover(15, 7);
      block(14, mirror(10), 2, 1);
      recess(16, 3, flip, 1);
    } else {
      // The vent is an early commitment. The far side of the room stays
      // open, but the patrol can see the grate from the other end.
      block(15, 6, 3, 4);
      cover(16, 7);
      cover(18, mirror(10) - Number(flip));
      recess(13, 4, flip, 1);
    }
    guard(mirror(12));
  }
  const linked = [cameras.length, cameras.length + 1] as const;
  wing(crossing(25, finish, { x: 30, y: finish }));

  // Leave the longer patrol route open. The grid drops around the
  // scheduled gem crossing, with room for a slightly early or late cat.
  if (scenario === 'patrol') return {
    kind: 'lasers', period: 4, opensAt: hub.arrival - 1, openSeconds: 2,
    lines: [vertical(15, middle - 1, middle + 2), vertical(17, middle - 1, middle + 2)],
  };
  const pad = center(scenario === 'relay' ? 17 : 14, mirror(11));
  return scenario === 'relay' ? { kind: 'relay', pad, linked }
    : { kind: 'duct', pad, landing: center(29, finish) };
};

const candidate = (seed: number, level: number, rng: () => number) => {
  const spec = layout(seed, level, rng);
  const { scenario, returning, startRow, exitRow, exitCol } = spec;
  const build = builder(spec);
  const feature = returning ? switchback(spec, build) : throughRoom(spec, build);
  const { board, cameras, guards, gems, legs, start } = build;
  const exit = center(exitCol, exitRow);
  board[startRow][2] = '@';
  board[exitRow][returning ? 0 : 31] = 'E';
  sealPockets(board, start, exit);
  const grid = board.map((line, row) => line.map((tile, col): TileType => {
    if (tile === '@') return 2;
    if (row === exitRow && col === exitCol) return 3;
    return tile === '.' || tile === '*' ? 0 : 1;
  }));
  const room: GeneratedLevel = {
    name: { relay: 'Power Cut', duct: 'Bypass', patrol: 'Watchtower', switchback: 'Switchback' }[scenario],
    grid, tiles: board.map(line => line.join('')), gems, start, exit, cameras, guards, feature,
  };
  return { room, legs };
};

// A fixed number of trials keeps the result reproducible on slow phones.
// Every candidate comes with its own route, even when no score is perfect.
export const planRemix = (seed: number, level: number) => {
  const rng = mulberry32(seed ^ Math.imul(level, 0x9e3779b1));
  return Array.from({ length: 6 }, () => {
    const plan = candidate(seed, level, rng);
    return { plan, rating: score(plan.room) };
  }).reduce((a, b) => b.rating > a.rating ? b : a).plan;
};

export const generateRemix = (seed: number, level: number) => planRemix(seed, level).room;
