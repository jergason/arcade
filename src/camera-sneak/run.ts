import { PLAYER_SPEED, RADIUS, REFILL_SECONDS, SNEAK_RANGE, SNEAK_SECONDS, SNEAK_SPEED, TILE } from './constants';
import { center, generateLevel, type Route } from './procgen';
import { hitsLaser } from './lasers';
import { bearing, isPointInCone } from './vision';
import type { CameraDef, CameraState, Feature, GeneratedLevel, GuardDef, GuardState, Point, TileType } from './types';

export interface Input extends Point {
  sneak: boolean;
}

export const POWER_SECONDS = 4.5;
export type Device = Feature | { kind: 'blackout'; linked: readonly [number, number]; until: number };

type Sneak = { mode: 'ready' | 'active' | 'spent'; seconds: number };

// Once empty, recharge even if Shift is still down. Wait for a fresh press
// so the first sliver of charge doesn't toggle the cat in and out of cover.
const advanceSneak = (sneak: Sneak, held: boolean, dt: number): Sneak => {
  if (held && sneak.mode !== 'spent') {
    const left = sneak.seconds - dt;
    return left > 1e-9 ? { mode: 'active', seconds: left } : { mode: 'spent', seconds: 0 };
  }
  const recharged = sneak.seconds + dt * SNEAK_SECONDS / REFILL_SECONDS;
  return { mode: held ? 'spent' : 'ready', seconds: recharged >= SNEAK_SECONDS - 1e-9 ? SNEAK_SECONDS : recharged };
};

export interface Run {
  device: Device;
  route: Route;
  room: GeneratedLevel;
  phase: 'ready' | 'playing' | 'caught' | 'won';
  player: Point;
  angle: number;
  moving: boolean;
  sneak: Sneak;
  elapsed: number;
  travel: number;
  exposure: number;
  seenBy: number;
  ghost: boolean;
  loot: number;
  gems: Point[];
  cameras: CameraState[];
  guards: GuardState[];
}

export const busted = (run: Run) =>
  run.phase === 'caught' && run.device.kind === 'lasers' && hitsLaser(run.device, run.elapsed, run.player);

const spawnCamera = (def: CameraDef): CameraState => ({
  ...def,
  time: def.phase, currentAngle: def.baseAngle + Math.sin(def.phase) * def.sweep,
  detected: false,
});

const spawnGuard = (def: GuardDef): GuardState => {
  const [a, b] = def.waypoints;
  return {
    ...center(a.col, a.row), currentAngle: bearing(b.col - a.col, b.row - a.row),
    range: def.range, halfAngle: def.halfAngle,
    waypoints: def.waypoints, waypointIndex: 1, direction: 1,
    walkSpeed: def.speed, pauseTimer: 0, pauseTime: def.pauseTime,
    noiseAngle: null, noiseTimer: 0, detected: false,
  };
};

export const createRun = (route: Route): Run => {
  const room = generateLevel(route);
  return {
    route, room, device: room.feature, phase: 'ready', player: room.start, angle: 0,
    moving: false, sneak: { mode: 'ready', seconds: SNEAK_SECONDS }, elapsed: 0, travel: 0,
    exposure: 0, seenBy: 0, ghost: true, loot: 0, gems: room.gems,
    cameras: room.cameras.map(spawnCamera), guards: room.guards.map(spawnGuard),
  };
};

const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

export const patrol = (g: GuardState, dt: number, noise?: Point): GuardState => {
  if (noise && distance(g, noise) < TILE * 2.65 && g.noiseAngle === null) {
    const angle = bearing(noise.x - g.x, noise.y - g.y);
    return { ...g, currentAngle: angle, noiseAngle: angle, noiseTimer: 0.85 };
  }
  if (g.noiseTimer > 0) {
    const noiseTimer = Math.max(0, g.noiseTimer - dt);
    return { ...g, noiseTimer, noiseAngle: noiseTimer > 0 ? g.noiseAngle : null };
  }
  if (g.pauseTimer > 0) return { ...g, pauseTimer: Math.max(0, g.pauseTimer - dt) };
  const wp = g.waypoints[g.waypointIndex];
  const target = center(wp.col, wp.row);
  const dist = distance(g, target);
  const step = g.walkSpeed * TILE * dt;
  if (dist <= step) {
    return { ...g, ...target, pauseTimer: g.pauseTime, waypointIndex: g.waypointIndex === 1 ? 0 : 1,
      direction: g.direction === 1 ? -1 : 1 };
  }
  const dx = target.x - g.x;
  const dy = target.y - g.y;
  return { ...g, currentAngle: bearing(dx, dy), x: g.x + dx * step / dist, y: g.y + dy * step / dist };
};

const clear = (grid: TileType[][], x: number, y: number) => {
  const left = Math.floor((x - RADIUS) / TILE);
  const right = Math.floor((x + RADIUS) / TILE);
  const top = Math.floor((y - RADIUS) / TILE);
  const bottom = Math.floor((y + RADIUS) / TILE);
  return grid[top][left] !== 1 && grid[top][right] !== 1 && grid[bottom][left] !== 1 && grid[bottom][right] !== 1;
};

export const move = (grid: TileType[][], from: Point, input: Input, dt: number): Point => {
  const step = (input.sneak ? SNEAK_SPEED : PLAYER_SPEED) * dt / Math.max(1, Math.hypot(input.x, input.y));
  const nx = from.x + input.x * step;
  const ny = from.y + input.y * step;
  const x = clear(grid, nx, from.y) ? nx : from.x;
  const y = clear(grid, x, ny) ? ny : from.y;
  // Slide along the lip of a doorway if a straight input just grazes it.
  // Test both ends of the nudge so a corner can't push us through cover.
  if (x === from.x && y === from.y && !!input.x !== !!input.y) {
    const travel = Math.hypot(nx - x, ny - y);
    for (const sign of [-1, 1]) {
      const dx = input.y ? sign : 0;
      const dy = input.x ? sign : 0;
      const target = { x: x + travel * dx, y: y + travel * dy };
      if (clear(grid, nx + 7 * dx, ny + 7 * dy) && clear(grid, target.x, target.y)) return target;
    }
  }
  return { x, y };
};

// One beam allows a short crossing. Two beams together lock on much faster.
// Sneaking is quiet and takes longer to spot, but trades away crossing speed.
export const exposureRate = (seenBy: number, sneaking: boolean) =>
  seenBy === 0 ? -1.25 : (seenBy === 1 ? 1.5 : 4.5) * (sneaking ? 0.72 : 1);

export const tick = (run: Run, input: Input, dt: number): Run => {
  if (run.phase === 'caught' || run.phase === 'won') return run;
  const waiting = run.phase === 'ready' && !input.x && !input.y;
  if (waiting && input.sneak === (run.sneak.mode === 'active')) return run;
  const sneak = advanceSneak(run.sneak, input.sneak, waiting ? 0 : dt);
  const sneaking = sneak.mode === 'active';
  const { grid, exit } = run.room;
  const elapsed = waiting ? 0 : run.elapsed + dt;
  const step = move(grid, run.player, { ...input, sneak: sneaking }, dt);
  const moved = distance(step, run.player);
  const device = run.device;
  const useDuct = device.kind === 'duct' && sneaking && distance(step, device.pad) <= 17;
  const player = useDuct ? device.landing : step;
  const nextDevice: Device =
    device.kind === 'relay' && distance(player, device.pad) <= 17
      ? { kind: 'blackout', until: elapsed + POWER_SECONDS, linked: device.linked }
      : useDuct || (device.kind === 'blackout' && elapsed >= device.until)
        ? { kind: 'none' } : device;
  const cameras = run.cameras.map((cam, index) => {
    const time = cam.phase + elapsed * cam.speed;
    const currentAngle = cam.baseAngle + Math.sin(time) * cam.sweep;
    const offline = nextDevice.kind === 'blackout' && nextDevice.linked.includes(index);
    const range = offline ? 0 : run.room.cameras[index].range * (sneaking ? SNEAK_RANGE : 1);
    return { ...cam, time, currentAngle, range };
  });
  if (waiting) return { ...run, cameras, sneak };
  const guards = run.guards.map(g => patrol(g, dt, moved && !sneaking ? player : undefined));
  let seenBy = 0;
  for (const source of [...cameras, ...guards]) {
    source.detected = isPointInCone(grid, player.x, player.y, source);
    if (source.detected) seenBy++;
  }
  const exposure = Math.min(1, Math.max(0, run.exposure + dt * exposureRate(seenBy, sneaking)));
  const gems = run.gems.filter(g => distance(player, g) > 22);
  const escaped = Math.abs(exit.y - player.y) <= TILE && Math.abs(exit.x - player.x) <= TILE / 2;
  const tripped = device.kind === 'lasers' && hitsLaser(device, elapsed, player);
  const phase = tripped || exposure >= 1 ? 'caught' : escaped ? 'won' : 'playing';
  return {
    ...run, player, device: nextDevice, cameras, guards, elapsed, phase, exposure, seenBy,
    ghost: run.ghost && !seenBy && !tripped, gems, loot: run.loot + run.gems.length - gems.length,
    angle: moved ? Math.atan2(input.y, input.x) : run.angle,
    travel: run.travel + moved, moving: moved > 0, sneak,
  };
};
