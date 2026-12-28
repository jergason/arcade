import { patrol, type Run } from './run';
import { hitsLaser, laserCycle, laserDistance } from './lasers';
import { isPointInCone, nearestConeDistance } from './vision';
import { TILE, COLS, ROWS, STEP, SNEAK_RANGE, RADIUS } from './constants';
import type { CameraState, GuardState, Laser, TileType } from './types';

// --- agent input (GameScene reads these) ---

export const agentInput = {
  enabled: false,
  stepMode: false,
  pendingSteps: 0,
  fixedDt: 100,
  vx: 0,
  vy: 0,
  sneaking: false,
};

// --- internal refs for queries ---

let visionSources: (CameraState | GuardState)[] = [];
let currentGrid: TileType[][] = [];
let liveLines: readonly Laser[] = [];

const unsafe = (x: number, y: number) =>
  laserDistance(liveLines, { x, y }) <= RADIUS || visionSources.some(s => isPointInCone(currentGrid, x, y, s));

const dangerAt = (x: number, y: number) => visionSources.reduce(
  (min, s) => Math.min(min, nearestConeDistance(currentGrid, x, y, s)), laserDistance(liveLines, { x, y }));

// --- public API setup ---

export const initAgentMode = (scene: {
  restart: () => void;
  nextLevel: () => void;
}) => {
  if (!new URLSearchParams(window.location.search).has('agent')) return;

  agentInput.enabled = true;
  agentInput.stepMode = true;

  const w = window as any;

  w.__gameActions = {
    move: (dx: number, dy: number) => {
      agentInput.vx = Math.max(-1, Math.min(1, dx));
      agentInput.vy = Math.max(-1, Math.min(1, dy));
    },
    stop: () => { agentInput.vx = 0; agentInput.vy = 0; },
    sneak: (on: boolean) => { agentInput.sneaking = on; },
    restart: () => scene.restart(),
    nextLevel: () => scene.nextLevel(),
  };

  w.__step = (n = 1): Promise<any> => {
    agentInput.pendingSteps += n;
    return new Promise(resolve => {
      const check = () => {
        if (agentInput.pendingSteps <= 0) resolve(w.__gameState);
        else requestAnimationFrame(check);
      };
      requestAnimationFrame(check);
    });
  };

  w.__ascii = () => renderAscii();

  w.__query = {
    isTileSafe: (col: number, row: number) => {
      const cx = col * TILE + TILE / 2;
      const cy = row * TILE + TILE / 2;
      return (currentGrid[row]?.[col] ?? 1) !== 1 && !unsafe(cx, cy);
    },
    dangerAt,
    safeTiles: () => {
      const tiles: { col: number; row: number }[] = [];
      for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
          if (currentGrid[r][c] === 1) continue;
          const cx = c * TILE + TILE / 2;
          const cy = r * TILE + TILE / 2;
          if (!unsafe(cx, cy)) tiles.push({ col: c, row: r });
        }
      }
      return tiles;
    },
    pathToExit: (fromCol?: number, fromRow?: number) => {
      const state = w.__gameState;
      if (!state) return null;

      const sc = fromCol ?? state.player.tileCol;
      const sr = fromRow ?? state.player.tileRow;
      const ec = state.exit.tileCol;
      const er = state.exit.tileRow;

      const parent = new Map<string, string | null>();
      const start = `${sr},${sc}`;
      const end = `${er},${ec}`;
      parent.set(start, null);
      const queue = [start];

      while (queue.length > 0) {
        const key = queue.shift()!;
        if (key === end) {
          const path: { col: number; row: number }[] = [];
          let cur: string | null = key;
          while (cur != null) {
            const [r, c] = cur.split(',').map(Number);
            path.unshift({ col: c, row: r });
            cur = parent.get(cur) ?? null;
          }
          return path;
        }

        const [r, c] = key.split(',').map(Number);
        for (const [dr, dc] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
          const nr = r + dr;
          const nc = c + dc;
          const nkey = `${nr},${nc}`;
          if (parent.has(nkey)) continue;
          if (nc < 0 || nc >= COLS || nr < 0 || nr >= ROWS) continue;
          if (currentGrid[nr]?.[nc] === 1) continue;

          const cx = nc * TILE + TILE / 2;
          const cy = nr * TILE + TILE / 2;
          if (unsafe(cx, cy) && nkey !== end) continue;

          parent.set(nkey, key);
          queue.push(nkey);
        }
      }

      return null; // no safe path right now
    },
  };

  // predict if a point will be safe after N ticks
  w.__predictSafe = (px: number, py: number, ticksAhead: number = 1) => {
    const s = w.__gameState;
    if (!s) return false;
    const dt = agentInput.fixedDt / 1000;
    if (s.device.kind === 'lasers' && hitsLaser(s.device, s.elapsed + dt * ticksAhead, { x: px, y: py })) return false;

    const sneaking = s.player.sneaking && s.player.sneakSeconds - dt * ticksAhead > 1e-9;
    for (const [i, cam] of s.cameras.entries()) {
      const time = cam.time + dt * cam.speed * ticksAhead;
      const currentAngle = cam.baseAngle + Math.sin(time) * cam.sweep;
      const offline = s.device.kind === 'blackout' && s.device.linked.includes(i) &&
        s.elapsed + dt * ticksAhead < s.device.until;
      const range = offline ? 0 : cam.fullRange * (sneaking ? SNEAK_RANGE : 1);
      if (isPointInCone(currentGrid, px, py, { ...cam, range, currentAngle })) return false;
    }
    for (const source of visionSources) {
      if (!('waypoints' in source)) continue;
      let guard = source;
      for (let i = 0; i < Math.round(ticksAhead * dt / STEP); i++) guard = patrol(guard, STEP);
      if (isPointInCone(currentGrid, px, py, guard)) return false;
    }

    return true;
  };

  w.__configure = (opts: { stepMs?: number; stepMode?: boolean }) => {
    if (opts.stepMs !== undefined && Number.isFinite(opts.stepMs) && opts.stepMs > 0) agentInput.fixedDt = opts.stepMs;
    if (opts.stepMode !== undefined) agentInput.stepMode = opts.stepMode;
  };

  w.__agentReady = true;
};

// --- state push (called by GameScene each frame) ---

export const updateAgentState = (state: {
  route: Run['route']; device: Run['device']; room: Run['room'];
  playerX: number; playerY: number; playerAngle: number;
  sneak: Run['sneak']; moving: boolean;
  cams: CameraState[]; guards: GuardState[];
  exitX: number; exitY: number;
  caught: boolean; won: boolean;
  elapsed: number; level: number;
  grid: TileType[][];
  exposure: number; seenBy: number; ghost: boolean; gems: {x: number; y: number}[];
}) => {
  visionSources = [...state.cams, ...state.guards];
  currentGrid = state.grid;
  const laser = state.device.kind === 'lasers' ? laserCycle(state.device, state.elapsed) : null;
  liveLines = state.device.kind === 'lasers' && laser?.phase === 'live' ? state.device.lines : [];

  (window as any).__gameState = {
    player: {
      x: state.playerX, y: state.playerY,
      angle: state.playerAngle,
      sneaking: state.sneak.mode === 'active', moving: state.moving,
      sneakSeconds: state.sneak.seconds, sneakMode: state.sneak.mode,
      tileCol: Math.floor(state.playerX / TILE),
      tileRow: Math.floor(state.playerY / TILE),
    },
    route: state.route,
    device: state.device,
    laser,
    roomName: state.room.name,
    cameras: state.cams.map((c, i) => ({
      fullRange: state.room.cameras[i].range,
      x: c.x, y: c.y, angle: c.currentAngle,
      detected: c.detected, range: c.range, halfAngle: c.halfAngle,
      // oscillation params for prediction
      baseAngle: c.baseAngle, sweep: c.sweep, speed: c.speed, time: c.time,
    })),
    guards: state.guards.map(g => ({
      x: g.x, y: g.y, angle: g.currentAngle,
      detected: g.detected, range: g.range, halfAngle: g.halfAngle,
      paused: g.pauseTimer > 0, pauseTimer: g.pauseTimer, pauseTime: g.pauseTime,
      investigating: g.noiseAngle !== null,
      // patrol prediction data
      waypoints: g.waypoints,
      waypointIndex: g.waypointIndex,
      direction: g.direction,
      walkSpeed: g.walkSpeed,
    })),
    exit: {
      x: state.exitX, y: state.exitY,
      tileCol: Math.floor(state.exitX / TILE),
      tileRow: Math.floor(state.exitY / TILE),
    },
    status: state.caught ? 'caught' : state.won ? 'won' : 'playing',
    elapsed: state.elapsed,
    level: state.level,
    proximity: dangerAt(state.playerX, state.playerY),
    exposure: state.exposure,
    seenBy: state.seenBy,
    ghost: state.ghost,
    gems: state.gems,
    grid: state.grid.map(row => row.map(t => t === 1 ? 1 : 0)),
    gridSize: { cols: COLS, rows: ROWS, tileSize: TILE },
  };
};

// --- ASCII renderer ---

const renderAscii = (): string => {
  const state = (window as any).__gameState;
  if (!state) return '';

  const pCol = state.player.tileCol;
  const pRow = state.player.tileRow;
  const eCol = state.exit.tileCol;
  const eRow = state.exit.tileRow;

  const camTiles = new Set(
    state.cameras.map((c: any) => `${Math.floor(c.y / TILE)},${Math.floor(c.x / TILE)}`)
  );
  const guardTiles = new Set(
    state.guards.map((g: any) => `${Math.floor(g.y / TILE)},${Math.floor(g.x / TILE)}`)
  );

  const lines: string[] = [];
  for (let r = 0; r < ROWS; r++) {
    let line = '';
    for (let c = 0; c < COLS; c++) {
      if (currentGrid[r]?.[c] === 1) { line += '#'; continue; }

      const key = `${r},${c}`;
      if (c === pCol && r === pRow) { line += '@'; continue; }
      if (c === eCol && r === eRow) { line += 'E'; continue; }
      if (camTiles.has(key)) { line += 'C'; continue; }
      if (guardTiles.has(key)) { line += 'G'; continue; }

      const cx = c * TILE + TILE / 2;
      const cy = r * TILE + TILE / 2;
      if (laserDistance(liveLines, { x: cx, y: cy }) <= RADIUS) { line += 'X'; continue; }
      const { pad, landing, kind } = state.device;
      if (pad?.x === cx && pad.y === cy) { line += kind === 'duct' ? '>' : '+'; continue; }
      if (landing?.x === cx && landing.y === cy) { line += '='; continue; }
      if (state.gems.some((g: {x: number; y: number}) => g.x === cx && g.y === cy)) { line += '*'; continue; }
      const count = visionSources.filter(s => isPointInCone(currentGrid, cx, cy, s)).length;
      line += count > 1 ? '!' : count ? '~' : ' ';
    }
    lines.push(line);
  }

  return lines.join('\n');
};
