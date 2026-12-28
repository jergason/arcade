import { RADIUS, TILE } from './constants';
import type { Laser, LaserGrid, Point } from './types';

// Run down the center of a lane, from one tile edge to another.
export const vertical = (col: number, top: number, bottom: number): Laser => ({
  x: (col + 0.5) * TILE, y: top * TILE, vertical: true, length: (bottom - top) * TILE,
});

export const horizontal = (row: number, left: number, right: number): Laser => ({
  x: left * TILE, y: (row + 0.5) * TILE, vertical: false, length: (right - left) * TILE,
});

// The countdown includes the warning. Only the solid beam is dangerous.
export const laserCycle = ({ opensAt, openSeconds, period }: LaserGrid, elapsed: number) => {
  const offset = (elapsed - opensAt + 1e-9) % period;
  const sinceOpen = offset < 0 ? offset + period : offset;
  const left = openSeconds - sinceOpen;
  if (left <= 0) return { phase: 'live', seconds: period - sinceOpen } as const;
  return { phase: left <= 0.6 ? 'warning' : 'off', seconds: left } as const;
};

export const LASER_RADIUS = 3;

export const laserDistance = (lines: readonly Laser[], point: Point) =>
  lines.reduce((nearest, { vertical, x, y, length }) => {
    const along = vertical ? point.y - y : point.x - x;
    const across = vertical ? point.x - x : point.y - y;
    const distance = Math.hypot(across, Math.max(0, -along, along - length));
    return Math.min(nearest, Math.max(0, distance - LASER_RADIUS));
  }, Infinity);

export const hitsLaser = (grid: LaserGrid, elapsed: number, player: Point) =>
  laserCycle(grid, elapsed).phase === 'live' && laserDistance(grid.lines, player) <= RADIUS;
