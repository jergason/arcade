import { expect, it } from 'vitest';
import { TILE } from '../constants';
import { captureView, CAPTURE_SECONDS } from '../render';
import { createRun, type Run } from '../run';
import { bearing, offset } from '../vision';
import { advance } from './replay';

const start = createRun({ mode: 'campaign', level: 3 });
const spotted = advance(start, { x: 1, y: 0, sneak: false }, 1.65);
const caught = advance(spotted, { x: 0, y: 0, sneak: false }, 1);

it('only locks on after capture and preserves the original sighting', () => {
  expect(spotted.phase).toBe('playing');
  expect(spotted.seenBy).toBeGreaterThan(0);
  expect(captureView(spotted, 1)).toBe(spotted);
  const win: Run = { ...spotted, phase: 'won' };
  expect(captureView(win, 1)).toBe(win);
  expect(caught.phase).toBe('caught');
  const original = structuredClone(caught);
  const locked = captureView(caught, 0.125);
  for (const source of [...locked.cameras, ...locked.guards]) {
    const dx = locked.player.x - source.x;
    const dy = locked.player.y - source.y;
    expect(offset(source.currentAngle - bearing(dx, dy))).toBeCloseTo(0);
    expect(source.range).toBeGreaterThanOrEqual(Math.hypot(dx, dy) + TILE);
    expect(source.detected).toBe(true);
  }
  expect(captureView(caught, CAPTURE_SECONDS)).toEqual(locked);
  expect(caught).toEqual(original);
});

it('takes the short turn across 180 degrees and leaves unpowered cameras dark', () => {
  const camera = { ...caught.cameras[0], x: 300, y: 100, currentAngle: 179 };
  const offline = { ...caught.cameras[1], range: 0, detected: false };
  const scene = { ...caught, player: { x: 100, y: 96 }, cameras: [camera, offline] };
  const halfway = captureView(scene, 0.0625);
  expect(halfway.cameras[0].currentAngle).toBeGreaterThan(179);
  expect(halfway.cameras[0].currentAngle).toBeLessThan(182);
  expect(halfway.cameras[1]).toEqual(offline);
});
