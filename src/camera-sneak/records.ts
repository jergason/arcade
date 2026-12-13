import type { Run } from './run';
import { rooms, type Route } from './procgen';
import { GEMS } from './constants';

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

const key = (level: number) => 'camera-sneak-v2-' + level;
const records = new Map<number, Best>();

export const loadRecords = () => {
  for (let level = 1; level <= rooms.length; level++) {
    try {
      const record = JSON.parse(window.localStorage.getItem(key(level)) ?? 'null');
      if (record && Number.isFinite(record.time) && Array.isArray(record.trace)) records.set(level, record);
    } catch { /* Keep session records if storage is unavailable. */ }
  }
};

export const bestFor = (route: Route) => route.mode === 'campaign' ? records.get(route.level) : undefined;

export const sample = (trace: Trace, run: Run) => {
  if (trace.length > MAX_SAMPLES || run.elapsed * SAMPLE_RATE + 1e-7 < trace.length) return;
  trace.push([Math.round(run.player.x), Math.round(run.player.y), Number(run.sneaking)]);
};

export const pacer = (trace: Trace, time: number) => {
  const frame = time * SAMPLE_RATE;
  const index = Math.floor(frame);
  const a = trace[index];
  const b = trace[index + 1];
  if (!a || !b) return null;
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  return {
    x: a[0] + dx * (frame - index),
    y: a[1] + dy * (frame - index),
    angle: Math.atan2(dy, dx),
    sneak: !!a[2], moving: !!(dx || dy),
  };
};

export const saveRecord = (run: Run, trace: Trace) => {
  if (run.phase !== 'won' || run.route.mode !== 'campaign') return;
  const prev = bestFor(run.route);
  const faster = !prev || run.elapsed < prev.time;
  const record: Best = {
    gems: Math.max(prev?.gems ?? 0, run.loot),
    time: faster ? run.elapsed : prev.time,
    perfect: !!prev?.perfect || (run.ghost && run.loot === GEMS),
    trace: faster ? (trace.length > MAX_SAMPLES ? [] : trace) : prev.trace,
  };
  records.set(run.route.level, record);
  try { window.localStorage.setItem(key(run.route.level), JSON.stringify(record)); } catch { /* Session only. */ }
};
