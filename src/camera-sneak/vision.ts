import { TILE } from './constants';
import type { TileType, VisionSource, Point } from './types';

export const radians = (angle: number) => angle * Math.PI / 180;
export const bearing = (dx: number, dy: number) => Math.atan2(dy, dx) * 180 / Math.PI;
export const offset = (angle: number) => ((angle + 540) % 360) - 180;
type Grid = TileType[][];

// Walk tile boundaries, so the first solid face stops the beam exactly.
const raycast = (grid: Grid, origin: Point, angle: number, range: number): number => {
  const dx = Math.cos(radians(angle));
  const dy = Math.sin(radians(angle));
  const stepX = Math.sign(dx);
  const stepY = Math.sign(dy);
  const strideX = TILE / Math.abs(dx);
  const strideY = TILE / Math.abs(dy);
  let col = Math.floor(origin.x / TILE);
  let row = Math.floor(origin.y / TILE);
  let toX = dx ? ((col + Number(dx > 0)) * TILE - origin.x) / dx : Infinity;
  let toY = dy ? ((row + Number(dy > 0)) * TILE - origin.y) / dy : Infinity;
  while (Math.min(toX, toY) < range) {
    const distance = Math.min(toX, toY);
    if (toX < toY) {
      col += stepX;
      toX += strideX;
    } else {
      row += stepY;
      toY += strideY;
    }
    if ((grid[row]?.[col] ?? 1) === 1) return distance;
  }
  return range;
};

export const isPointInCone = (grid: Grid, px: number, py: number, cam: VisionSource): boolean => {
  const dx = px - cam.x;
  const dy = py - cam.y;
  const dist = Math.hypot(dx, dy);
  if (cam.range === 0 || dist > cam.range) return false;
  const angle = bearing(dx, dy);
  return Math.abs(offset(angle - cam.currentAngle)) <= cam.halfAngle &&
    raycast(grid, cam, angle, dist) >= dist;
};

// Sample both sides of every silhouette corner. Even a very thin sliver of
// shadow then has the same edge on screen and in the simulation.
export const wallCorners = (grid: Grid): Point[] => grid.flatMap((line, r) =>
  line.flatMap((_, c) => {
    if (!r || !c) return [];
    const cells = [line[c], line[c - 1], grid[r - 1][c], grid[r - 1][c - 1]];
    const walls = cells.filter(tile => tile === 1).length;
    return walls % 2 || (walls === 2 && cells[0] === cells[3]) ? [{ x: c * TILE, y: r * TILE }] : [];
  })
);

export const buildConePolygon = (grid: Grid, cam: VisionSource, corners: Point[]): Point[] => {
  const angles = Array.from({ length: 33 }, (_, i) => cam.halfAngle * (i / 16 - 1));
  for (const point of corners) {
    const dx = point.x - cam.x;
    const dy = point.y - cam.y;
    if (dx * dx + dy * dy > cam.range * cam.range) continue;
    const delta = offset(bearing(dx, dy) - cam.currentAngle);
    if (Math.abs(delta) < cam.halfAngle) {
      angles.push(Math.max(-cam.halfAngle, delta - 0.001), Math.min(cam.halfAngle, delta + 0.001));
    }
  }
  return angles.sort((a, b) => a - b).map(delta => {
    const angle = cam.currentAngle + delta;
    const dist = raycast(grid, cam, angle, cam.range);
    return { x: cam.x + Math.cos(radians(angle)) * dist, y: cam.y + Math.sin(radians(angle)) * dist };
  });
};

export const nearestConeDistance = (grid: Grid, px: number, py: number, cam: VisionSource): number => {
  const dx = px - cam.x;
  const dy = py - cam.y;
  const dist = Math.hypot(dx, dy);
  if (!cam.range) return Infinity;
  const delta = offset(bearing(dx, dy) - cam.currentAngle);
  const angle = Math.max(-cam.halfAngle, Math.min(cam.halfAngle, delta));
  const gap = radians(delta - angle);
  const range = raycast(grid, cam, cam.currentAngle + angle, cam.range);
  const projection = Math.max(0, Math.min(range, dist * Math.cos(gap)));
  return Math.hypot(dist * Math.sin(gap), dist * Math.cos(gap) - projection);
};
