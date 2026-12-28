import { describe, expect, it } from 'vitest';
import { center, RADIUS, STEP, TILE } from '../constants';
import { hitsLaser, LASER_RADIUS, laserCycle } from '../lasers';
import { busted, createRun, tick, type Run } from '../run';
import { advance } from './replay';

const start = createRun({ mode: 'campaign', level: 4 });
const grid = start.device;
if (grid.kind !== 'lasers') throw new Error('Expected the Switchyard grid');
const crossing = center(7, 7);
const stop = { x: 0, y: 0, sneak: false };
// Isolate the tripwires from the camera watching this crossing.
const run: Run = { ...start, phase: 'playing', cameras: [], guards: [] };

describe('laser grid', () => {
  it('keeps the first move free of clock drift and repeats the warning on every cycle', () => {
    expect(advance(start, stop, 10)).toBe(start);
    for (const open of [grid.opensAt, grid.opensAt + grid.period]) {
      const close = open + grid.openSeconds;
      expect(laserCycle(grid, open - STEP).phase).toBe('live');
      expect(laserCycle(grid, open).phase).toBe('off');
      expect(laserCycle(grid, close - 0.6).phase).toBe('warning');
      expect(hitsLaser(grid, close - STEP, crossing)).toBe(false);
      expect(hitsLaser(grid, close, crossing)).toBe(true);
    }
  });

  it.each([false, true])('catches the edge of the cat immediately with sneak = %s', sneak => {
    const x = crossing.x - RADIUS - LASER_RADIUS;
    const player = { x: x - 0.5, y: crossing.y - TILE };
    expect(hitsLaser(grid, 0, player)).toBe(false);
    const caught = tick({ ...run, player }, { ...stop, x: 1, sneak }, STEP);
    expect(caught).toMatchObject({ phase: 'caught', elapsed: STEP, seenBy: 0, exposure: 0, ghost: false });
    expect(busted(caught)).toBe(true);
    expect(tick(caught, stop, STEP)).toBe(caught);
  });

  it('stops at the emitters and lets the cat cross either line while off', () => {
    for (const player of [center(7, 5), center(9, 7)]) {
      expect(hitsLaser(grid, 0, player)).toBe(true);
      expect(hitsLaser(grid, grid.opensAt, player)).toBe(false);
    }
    expect(hitsLaser(grid, 0, center(7, 11))).toBe(false);
    expect(hitsLaser(grid, 0, center(3, 7))).toBe(false);
    const safe = advance({ ...run, elapsed: grid.opensAt, player: center(6, 6) }, { ...stop, x: 1, y: 1 }, 0.6);
    expect(safe).toMatchObject({ phase: 'playing', ghost: true });
    expect(safe.player.x).toBeGreaterThan(crossing.x + RADIUS);
    expect(safe.player.y).toBeGreaterThan(crossing.y + RADIUS);
  });

  it('catches a stationary cat the tick the grid comes back on', () => {
    const waiting = { ...run, elapsed: grid.opensAt, player: crossing };
    const lastSafe = advance(waiting, stop, grid.openSeconds - STEP);
    expect(lastSafe.phase).toBe('playing');
    expect(busted(tick(lastSafe, stop, STEP))).toBe(true);
  });
});
