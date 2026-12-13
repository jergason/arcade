import { expect, it } from 'vitest';
import { bestFor, pacer, sample, saveRecord, type Trace } from '../records';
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
