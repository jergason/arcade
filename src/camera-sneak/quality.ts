import { COLS, ROWS, TILE, SNEAK_RANGE, center } from './constants';
import type { GeneratedLevel, Point } from './types';
import { isPointInCone } from './vision';

const index = (p: Point) => Math.floor(p.y / TILE) * COLS + Math.floor(p.x / TILE);

// The border is solid. Count walking distance without beams or shortcuts so
// we can distinguish a gem on the critical path from a genuine detour.
const distances = (floor: boolean[], start: Point) => {
  const steps = new Int16Array(ROWS * COLS).fill(-1);
  const queue = [index(start)];
  steps[queue[0]] = 0;
  for (let i = 0; i < queue.length; i++) {
    const at = queue[i];
    for (const next of [at - 1, at + 1, at - COLS, at + COLS]) {
      if (steps[next] >= 0 || !floor[next]) continue;
      steps[next] = steps[at] + 1;
      queue.push(next);
    }
  }
  return steps;
};

// Wall off slivers behind cargo stacks and narrow, dead-end seams. These
// spaces look like shortcuts but lead nowhere. Keep the actual passages.
export const sealPockets = (board: string[][], start: Point, exit: Point) => {
  const floor = board.flat().map(c => '.@*'.includes(c));
  const steps = distances(floor, start);
  const goal = index(exit);
  const pending = floor.flatMap((open, i) => open ? [i] : []);
  while (pending.length) {
    const i = pending.pop()!;
    const row = Math.floor(i / COLS);
    const col = i % COLS;
    if (board[row][col] !== '.' || i === goal) continue;
    const adjacent = [i - 1, i + 1, i - COLS, i + COLS].filter(j => floor[j]);
    if (steps[i] < 0 || adjacent.length <= 1) {
      board[row][col] = '#';
      floor[i] = false;
      pending.push(...adjacent);
    }
  }
};

export const assess = (room: GeneratedLevel) => {
  const { start, exit, grid, cameras, gems } = room;
  const floor = grid.flat().map(t => t !== 1);
  const fromStart = distances(floor, start);
  const [first, second, third] = gems;
  const fromMiddle = distances(floor, second);
  const direct = fromStart[index(exit)];
  const heist = fromStart[index(first)] + fromMiddle[index(first)] +
    fromMiddle[index(third)] + distances(floor, exit)[index(third)];

  // Union of the full sweep arcs at crouching height. Discount layouts
  // where the first gate can be skirted without ever checking the timing.
  const arcs = cameras.map(c => ({
    ...c, currentAngle: c.baseAngle, halfAngle: c.halfAngle + c.sweep, range: c.range * SNEAK_RANGE,
  }));
  const safe = floor.map((open, i) => {
    if (!open || i % COLS > 12) return false;
    const p = center(i % COLS, Math.floor(i / COLS));
    return !arcs.some(c => isPointInCone(grid, p.x, p.y, c));
  });
  const bypass = distances(safe, start).some((cost, i) => i % COLS === 12 && cost >= 0);

  // Prefer a visible striped crossing on first sight, and pairs which
  // actually watch the same prize for a meaningful part of each cycle.
  const overlap = (gem: Point, pair: typeof cameras) => {
    const shared = Array.from({ length: 32 }, (_, i) => pair.every(c => {
      const currentAngle = c.baseAngle + c.sweep * Math.sin(c.phase + i * Math.PI / 16);
      return isPointInCone(grid, gem.x, gem.y, { ...c, currentAngle });
    }));
    return { opening: shared[0], frames: shared.filter(Boolean).length };
  };
  const a = overlap(first, cameras.slice(0, 2));
  const b = overlap(third, cameras.slice(-2));
  return {
    detour: heist - direct,
    bypass,
    opening: a.opening || b.opening,
    shared: Math.min(a.frames, b.frames),
  };
};

export const score = (room: GeneratedLevel) => {
  const { detour, bypass, opening, shared } = assess(room);
  // Every candidate is playable. Give priority to a real tradeoff and
  // sustained overlap before rewarding the composition at time zero.
  const penalty = (bypass ? 30 : 0) + (shared < 2 ? 25 : 0) + (detour < 2 ? 10 : 0);
  return Math.min(8, detour) + Math.min(5, shared) + (opening ? 6 : 0) - penalty;
};
