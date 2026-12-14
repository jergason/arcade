import { describe, expect, it } from 'vitest';
import { GEMS, SNEAK_SPEED, STEP, TILE } from '../constants';
import { assess } from '../quality';
import { bestFor, pacer, saveRecord, type Trace } from '../records';
import { planRemix } from '../remix';
import { createRun, POWER_SECONDS, tick, type Run } from '../run';
import type { Point } from '../types';
import { initialRoute } from '../ui';

const start = (level: number, seed = 123) => createRun({ mode: 'remix', seed, level });

const move = (run: Run, x: number, y: number, seconds: number, sneak = true) => {
  for (let i = 0; i < Math.round(seconds / STEP); i++) run = tick(run, { x, y, sneak }, STEP);
  return run;
};

// Only the planned waypoints and waits come from the generator. Reproduce
// them through player controls, including collisions, patrols and pickups.
const replay = (seed: number, level: number, delay: number) => {
  const { legs } = planRemix(seed, level);
  let run = start(level, seed);
  const walk = (to: Point) => {
    const dx = Math.round(to.x - (run.player.x / TILE - 0.5));
    const dy = Math.round(to.y - (run.player.y / TILE - 0.5));
    run = move(run, Math.sign(dx), Math.sign(dy), Math.hypot(dx, dy) * TILE / SNEAK_SPEED);
  };
  for (const [i, leg] of legs.entries()) {
    walk(leg.from);
    run = move(run, 0, 0, leg.wait + (i === 0 ? delay : 0));
    walk(leg.to);
  }
  walk({ x: run.room.exit.x / TILE - 0.5, y: run.room.exit.y / TILE - 0.5 });
  return run;
};

describe('Remix', () => {
  it('restores a room from a link and handles malformed links', () => {
    const route = (query: string) => initialRoute(new URLSearchParams(query));
    expect(route('mix=0&room=7')).toEqual({ mode: 'remix', seed: 0, level: 7 });
    expect(route('mix=42&room=-4')).toEqual({ mode: 'remix', seed: 42, level: 1 });
    expect(route('mix=NaN')).toEqual({ mode: 'campaign', level: 1 });
  });

  it('varies geometry and decisions while keeping both paired crossings dangerous', () => {
    const layouts = new Set<string>();
    for (let seed = 0; seed < 24; seed++) {
      const names = new Set<string>();
      for (const level of [1, 2, 3, 4]) {
        const { room } = start(level, seed);
        names.add(room.name);
        layouts.add(room.grid.flat().map(t => Number(t === 1)).join(''));
        const facts = assess(room);
        expect(facts.bypass).toBe(false);
        expect(facts.shared).toBeGreaterThan(0);
        expect(facts.detour).toBeGreaterThan(0);
      }
      expect(names.size).toBe(4);
    }
    expect(layouts.size).toBeGreaterThan(90);
  });

  it('admits a perfect run with some leeway on either side of the planned time', () => {
    for (let seed = 0; seed < 48; seed++) {
      const level = 1 + seed % 11;
      for (const delay of [-0.2, 0.2]) {
        expect(replay(seed, level, delay), `seed ${seed}, room ${level}, delay ${delay}`)
          .toMatchObject({ phase: 'won', ghost: true, loot: GEMS });
      }
    }
  });

  it('allows a shorter escape via the relay and restores the two linked cameras if you linger', () => {
    let run = move(start(1), 0, 1, 0.8);
    run = move(run, 0, 0, 1.4);
    run = move(run, 1, 0, 4);
    run = move(run, 0, 0, 4);
    run = move(run, 0, 1, 0.4);
    run = move(run, 1, 0, 2);
    expect(run.device.kind).toBe('blackout');
    expect(run.cameras.map(cam => cam.range === 0)).toEqual([false, false, false, true, true]);
    run = move(run, 1, 0, 1.2);
    run = move(run, 0, -1, 0.6, false);
    const wait = move(run, 0, 0, POWER_SECONDS);
    expect(wait.device.kind).toBe('none');
    expect(wait.cameras.every(cam => cam.range > 0)).toBe(true);
    run = move(run, 1, 0, 2, false);
    run = move(run, 0, 1, 0.4, false);
    expect(run).toMatchObject({ phase: 'won', ghost: true, loot: 2 });
    expect(run.elapsed).toBeLessThan(replay(123, 1, 0).elapsed);
  });

  it('only enters the one-way vent while sneaking and skips loot', () => {
    let run = move(start(2), 0, -1, 0.8);
    run = move(run, 0, 0, 2);
    run = move(run, 1, 0, 4);
    run = move(run, 0, 1, 0.8);
    expect(move(run, 1, 0, 0.4, false).device.kind).toBe('duct');
    run = move(run, 1, 0, 1);
    expect(run.device.kind).toBe('none');
    run = move(run, 0, -1, 0.8);
    expect(run).toMatchObject({ phase: 'won', ghost: true, loot: 1 });
    expect(run.elapsed).toBeLessThan(replay(123, 2, 0).elapsed);
  });

  it('keeps replays distinct by seed and room, without racing through walls at a vent', () => {
    const run = replay(123, 2, 0);
    const trace: Trace = [[450, 368, 1], [944, 208, 1], [952, 208, 1]];
    saveRecord(run, trace);
    expect(bestFor(run.route)?.trace).toEqual(trace);
    expect(bestFor(start(2, 124).route)).toBeUndefined();
    expect(bestFor(start(1).route)).toBeUndefined();
    expect(pacer(trace, 0.05)).toBeNull();
    expect(pacer(trace, 0.15)?.x).toBe(948);
  });
});
