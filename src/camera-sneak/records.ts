import type { Run } from './run';
import { rooms, type Route } from './procgen';
import { scenarioFor } from './remix';
import { GEMS, TILE } from './constants';

export const SAMPLE_RATE = 10;
const MAX_SAMPLES = SAMPLE_RATE * 180;

// One point every tenth of a second, including whether the player crouched.
// Bound storage even if someone leaves the game open for hours.
export type Trace = [x: number, y: number, crouched: number][];
export interface Best {
  time: number;
  gems: number;
  perfect: boolean;
  trace: Trace;
}

// Old clears still unlock the next room. Only race ghosts recorded under
// the same rules, keeping times for every room without a grid.
const oldKey = (level: number) => 'camera-sneak-v2-' + level;
const key = (level: number) => rooms[level - 1].lasers ? 'camera-sneak-v3-' + level : oldKey(level);
const records = new Map<number, Best | 'legacy'>();
export const unlocked = (level: number) => level === 1 || records.has(level - 1);

// Version just the affected Remix IDs when only one scenario changes.
const remixKey = 'camera-sneak-remix-v1';
const historySize = 12;
const mixes = new Map<string, Best>();
const id = ({ seed, level }: Extract<Route, { mode: 'remix' }>) =>
  seed + '/' + level + (scenarioFor(seed, level) === 'patrol' ? '/lasers' : '');

export const loadRecords = () => {
  for (let level = 1; level <= rooms.length; level++) {
    try {
      const current = window.localStorage.getItem(key(level));
      const legacy = current === null && rooms[level - 1].lasers !== undefined;
      const record = JSON.parse((legacy ? window.localStorage.getItem(oldKey(level)) : current) ?? 'null');
      if (record && Number.isFinite(record.time) && Array.isArray(record.trace)) {
        records.set(level, legacy ? 'legacy' : record);
      }
    } catch { /* Keep session records if storage is unavailable. */ }
  }
  try {
    const recent = JSON.parse(window.localStorage.getItem(remixKey) ?? '[]');
    for (const [key, record] of recent.slice(-historySize)) {
      if (typeof key === 'string' && Number.isFinite(record.time) && Array.isArray(record.trace)) mixes.set(key, record);
    }
  } catch { /* Keep session records if storage is unavailable. */ }
};

export const bestFor = (route: Route) => {
  const best = route.mode === 'campaign' ? records.get(route.level) : mixes.get(id(route));
  return best === 'legacy' ? undefined : best;
};

export const sample = (trace: Trace, run: Run) => {
  if (trace.length > MAX_SAMPLES || run.elapsed * SAMPLE_RATE + 1e-7 < trace.length) return;
  trace.push([Math.round(run.player.x), Math.round(run.player.y), Number(run.sneak.mode === 'active')]);
};

export const pacer = (trace: Trace, time: number) => {
  const frame = time * SAMPLE_RATE;
  const index = Math.floor(frame);
  const a = trace[index];
  const b = trace[index + 1];
  if (!a || !b) return null;
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  // Hide the runner in transit instead of interpolating across a vent jump.
  if (Math.hypot(dx, dy) > TILE) return null;
  return {
    x: a[0] + dx * (frame - index),
    y: a[1] + dy * (frame - index),
    angle: Math.atan2(dy, dx),
    sneak: !!a[2], moving: !!(dx || dy),
  };
};

export const saveRecord = (run: Run, trace: Trace) => {
  if (run.phase !== 'won') return;
  const prev = bestFor(run.route);
  const faster = !prev || run.elapsed < prev.time;
  const record: Best = {
    gems: Math.max(prev?.gems ?? 0, run.loot),
    time: faster ? run.elapsed : prev.time,
    perfect: !!prev?.perfect || (run.ghost && run.loot === GEMS),
    trace: faster ? (trace.length > MAX_SAMPLES ? [] : trace) : prev.trace,
  };
  if (run.route.mode === 'campaign') {
    records.set(run.route.level, record);
    try { window.localStorage.setItem(key(run.route.level), JSON.stringify(record)); } catch { /* Session only. */ }
  } else {
    const room = id(run.route);
    mixes.delete(room);
    mixes.set(room, record);
    if (mixes.size > historySize) mixes.delete(mixes.keys().next().value!);
    try { window.localStorage.setItem(remixKey, JSON.stringify([...mixes])); } catch { /* Session only. */ }
  }
};
