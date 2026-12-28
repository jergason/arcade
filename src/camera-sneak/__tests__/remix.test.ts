import { describe, expect, it } from 'vitest';
import { GEMS, PLAYER_SPEED, SNEAK_SECONDS, SNEAK_SPEED, TILE } from '../constants';
import { assess } from '../quality';
import { bestFor, pacer, saveRecord, type Trace } from '../records';
import { planRemix } from '../remix';
import { createRun, POWER_SECONDS, type Run } from '../run';
import type { Point } from '../types';
import { initialRoute } from '../ui';
import { advance, play } from './replay';

const start = (level: number, seed = 123) => createRun({ mode: 'remix', seed, level });

const beat = TILE / PLAYER_SPEED;
const actions = [
  { walk: true, sneak: false, beats: 1 },
  { walk: false, sneak: false, beats: 1 },
  { walk: true, sneak: true, beats: PLAYER_SPEED / SNEAK_SPEED },
  { walk: false, sneak: true, beats: 1 },
];

// Keep the generator's route and gem arrival times. Between gems the player
// can run, wait in cover or spend sneak time. At the same tile and time,
// keep the quiet route with the most charge left for the next crossing.
const cross = (start: Run, steps: Point[], seconds: number) => {
  const beats = Math.round(seconds / beat);
  const states = Array.from({ length: beats + 1 }, () => new Map<number, Run>());
  states[0].set(0, start);
  for (let t = 0; t < beats; t++) {
    for (const [i, run] of states[t]) {
      for (const { walk, sneak, beats: cost } of actions) {
        if (walk ? !steps[i] : run.phase === 'ready') continue;
        const end = t + cost;
        const tile = walk ? i + 1 : i;
        if (end + steps.length - tile > beats) continue;
        const best = states[end].get(tile);
        if (best && best.sneak.seconds >= (sneak ? run.sneak.seconds : SNEAK_SECONDS)) continue;
        const direction = walk ? steps[i] : { x: 0, y: 0 };
        const next = advance(run, { ...direction, sneak }, beat * cost);
        if (!next.ghost || next.guards.some(g => g.noiseTimer) || next.sneak.mode === 'spent') continue;
        if (!best || best.sneak.seconds < next.sneak.seconds) states[end].set(tile, next);
      }
    }
  }
  const result = states[beats].get(steps.length);
  if (!result) throw new Error(`No quiet route from ${JSON.stringify(start.player)} in ${seconds}s`);
  return result;
};

const replay = (seed: number, level: number, delay: number) => {
  const { legs } = planRemix(seed, level);
  let run = start(level, seed);
  const tile = (p: Point) => ({ x: p.x / TILE - 0.5, y: p.y / TILE - 0.5 });
  let cursor = tile(run.player);
  const walk = (to: Point): Point[] => {
    const dx = to.x - cursor.x, dy = to.y - cursor.y;
    cursor = to;
    return Array.from({ length: Math.hypot(dx, dy) }, () => ({ x: Math.sign(dx), y: Math.sign(dy) }));
  };
  let steps: Point[] = [];
  for (const [i, leg] of legs.entries()) {
    steps.push(...walk(leg.from), ...walk(tile(run.room.gems[i])));
    run = cross(run, steps, steps.length * TILE / SNEAK_SPEED + leg.wait + (i === 0 ? delay : 0));
    steps = walk(leg.to);
  }
  steps.push(...walk(tile(run.room.exit)));
  return cross(run, steps, steps.length * TILE / SNEAK_SPEED);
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
        expect(room.feature.kind === 'lasers').toBe(room.name === 'Watchtower');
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

  it.each([-0.2, 0.2])('admits perfect runs with a %ss shift in crossing times', delay => {
    for (let seed = 0; seed < 48; seed++) {
      const level = 1 + seed % 11;
      expect(replay(seed, level, delay), `seed ${seed}, room ${level}`)
        .toMatchObject({ phase: 'won', ghost: true, loot: GEMS });
    }
  });

  it('allows a shorter escape via the relay and restores the two linked cameras if you linger', () => {
    const run = play(start(1), 'ddwwwwwWWWWRRrrrrrRRRWWWWWwwwwwwwwWWWWWWWWWWDWWRrrrr');
    expect(run.device.kind).toBe('blackout');
    expect(run.cameras.map(cam => cam.range === 0)).toEqual([false, false, false, true, true]);
    const pastSwitch = play(run, 'rrrUUU');
    const wait = advance(pastSwitch, { x: 0, y: 0, sneak: true }, POWER_SECONDS);
    expect(wait.device.kind).toBe('none');
    expect(wait.cameras.every(cam => cam.range > 0)).toBe(true);
    const escaped = play(pastSwitch, 'RRRRRRRRRRDD');
    expect(escaped).toMatchObject({ phase: 'won', ghost: true, loot: 2 });
    expect(escaped.elapsed).toBeLessThan(replay(123, 1, 0).elapsed);
  });

  it('only enters the one-way vent while sneaking and skips loot', () => {
    const approach = play(start(2), 'uuwwwwwwwwwWWWRRrrrrrrrRWWWDD');
    expect(play(approach, 'RR').device.kind).toBe('duct');
    const spent = { ...approach, sneak: { mode: 'spent', seconds: 0 } } as const;
    expect(play(spent, 'r').device.kind).toBe('duct');
    const vent = play(approach, 'rr');
    expect(vent.device.kind).toBe('none');
    const escaped = play(vent, 'uu');
    expect(escaped).toMatchObject({ phase: 'won', ghost: true, loot: 1 });
    expect(escaped.elapsed).toBeLessThan(replay(123, 2, 0).elapsed);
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
