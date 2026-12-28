import { expect, it, vi } from 'vitest';
import { bestFor, loadRecords, pacer, sample, saveRecord, unlocked, type Trace } from '../records';
import { createRun } from '../run';

it('replays the fastest line while keeping the best gem and stealth results', () => {
  const route = { mode: 'campaign', level: 1 } as const;
  const start = createRun(route);
  const trace: Trace = [];
  sample(trace, start);
  sample(trace, { ...start, elapsed: 0.1, player: { ...start.player, x: start.player.x + 16 } });
  expect(pacer(trace, 0.05)?.x).toBe(start.player.x + 8);
  expect(pacer(trace, 0.21)).toBeNull();
  saveRecord({ ...start, phase: 'won', ghost: false, elapsed: 8 }, trace);
  saveRecord({ ...start, phase: 'won', loot: 3, elapsed: 12 }, []);
  expect(bestFor(route)).toEqual({ time: 8, gems: 3, perfect: true, trace });
  saveRecord({ ...start, phase: 'caught', elapsed: 1 }, []);
  expect(bestFor(route)?.time).toBe(8);
  expect(bestFor({ ...route, mode: 'remix', seed: 1 })).toBeUndefined();
});

it('keeps old unlocks and only retires ghosts in rooms that gained lasers', () => {
  const best = { time: 6, gems: 2, perfect: false, trace: [[80, 80, 0]] };
  const storage = new Map([
    ['camera-sneak-v2-2', JSON.stringify(best)],
    ['camera-sneak-v2-3', JSON.stringify(best)],
    ['camera-sneak-remix-v1', JSON.stringify([['123/2', best], ['123/3', best]])],
  ]);
  const localStorage = { getItem: (key: string) => storage.get(key) ?? null, setItem: storage.set.bind(storage) };
  vi.stubGlobal('window', { localStorage });
  try {
    loadRecords();
    const split = { mode: 'campaign', level: 2 } as const;
    const tower = { mode: 'remix', seed: 123, level: 3 } as const;
    expect(unlocked(3)).toBe(true);
    expect(bestFor(split)).toBeUndefined();
    expect(bestFor(tower)).toBeUndefined();
    expect(bestFor({ ...split, level: 3 })).toEqual(best);
    expect(bestFor({ ...tower, level: 2 })).toEqual(best);
    for (const route of [split, tower]) {
      saveRecord({ ...createRun(route), phase: 'won', elapsed: 12 }, []);
      expect(bestFor(route)?.time).toBe(12);
    }
  } finally {
    vi.unstubAllGlobals();
  }
});
