import { burglar, camera, exitGate, gem, marker, watchman } from './actors';
import { at, circle, ink, paper, rect, shape, type Pen } from './art';
import { HEIGHT, SNEAK_SPEED, TILE, WIDTH } from './constants';
import type { CameraState, GuardState, Point, VisionSource } from './types';
import { bearing, buildConePolygon, offset, radians, wallCorners } from './vision';
import { pacer, type Trace } from './records';
import { drawDevice } from './pads';
import { scenery } from './scenery';
import type { Run } from './run';

export const CAPTURE_SECONDS = 1;

// Animate from the frozen frame. The actual sighting and the reason for
// capture stay intact even when the whole room turns to look at the cat.
export const captureView = (run: Run, seconds: number): Run => {
  if (run.phase !== 'caught') return run;
  const turn = 1 - Math.max(0, 1 - seconds / 0.125) ** 2;
  const ease = (from: number, to: number) => from + (to - from) * turn;
  const aim = <T extends CameraState | GuardState>(source: T): T => {
    if (!source.range) return source;
    const dx = run.player.x - source.x;
    const dy = run.player.y - source.y;
    const distance = Math.hypot(dx, dy);
    const delta = offset(bearing(dx, dy) - source.currentAngle);
    // Focus even the longest searchlights into a small pool around the cat.
    const focus = bearing(distance, TILE * 1.4);
    return {
      ...source, detected: true, currentAngle: source.currentAngle + delta * turn,
      range: ease(source.range, Math.max(source.range, distance + TILE)),
      halfAngle: ease(source.halfAngle, Math.min(source.halfAngle, focus)),
    };
  };
  return { ...run, cameras: run.cameras.map(aim), guards: run.guards.map(aim) };
};

const shake = (ctx: Pen, seconds: number) => {
  const kick = 6 * Math.max(0, 1 - seconds / 0.65) ** 2;
  // Keep the edges covered as the board shakes inside its frame.
  const zoom = 1 + 2 * kick / HEIGHT;
  ctx.translate(WIDTH / 2 + kick * Math.cos(seconds * 113), HEIGHT / 2 + kick * Math.sin(seconds * 83));
  ctx.scale(zoom, zoom);
  ctx.translate(-WIDTH / 2, -HEIGHT / 2);
};

const halftone = (ctx: Pen) => {
  const tile = document.createElement('canvas');
  tile.width = tile.height = 8;
  const brush = tile.getContext('2d')!;
  for (const offset of [2, 6]) circle(brush, '#91291a42', offset, offset, 1.15);
  return ctx.createPattern(tile, 'repeat')!;
};

const spotlight = (ctx: Pen, source: CameraState | GuardState, path: Path2D, dots: CanvasPattern, locked: boolean) => {
  const { x, y, range, detected } = source;
  const guard = 'waypoints' in source;
  const gradient = ctx.createRadialGradient(x, y, 0, x, y, range);
  gradient.addColorStop(0, detected ? '#f92d19' : '#ffce65');
  gradient.addColorStop(0.25, detected ? '#e12419' : guard ? '#fc9025ea' : '#fa512ddd');
  gradient.addColorStop(1, detected ? '#e12419de' : guard ? '#ffad32aa' : '#ff512fb0');
  shape(ctx, gradient, path, detected ? '#ab1716' : guard ? '#c55b16' : '#ce3823', 2.5);
  shape(ctx, dots, path);
  ctx.save();
  ctx.clip(path);
  ctx.translate(x, y);
  ctx.rotate(radians(source.currentAngle));
  if (locked) {
    shape(ctx, '#ffb958b0', `M0 0L${range} -4L${range} 4Z`);
  } else {
    for (const angle of [-0.21, 0.1, 0.23]) at(ctx, 0, 0, angle, () => {
      shape(ctx, '#ffef9d26', 'M0 0L320 -12L320 12Z');
    });
  }
  ctx.restore();
};

const beams = (ctx: Pen, initial: Run) => {
  const { grid } = initial.room;
  const corners = wallCorners(grid);
  const dots = halftone(ctx);
  const stripes = new Path2D();
  for (let x = -HEIGHT; x < WIDTH; x += 9) {
    stripes.moveTo(x, HEIGHT);
    stripes.lineTo(x + HEIGHT, 0);
  }
  const cone = (source: VisionSource) => {
    const path = new Path2D();
    path.moveTo(source.x, source.y);
    for (const p of buildConePolygon(grid, source, corners)) path.lineTo(p.x, p.y);
    path.closePath();
    return path;
  };

  return (run: Run) => {
    const locked = run.phase === 'caught';
    const sources = [...run.cameras, ...run.guards];
    const paths = sources.map((source, index) => {
      if (!source.range) return new Path2D();
      if (!locked && run.sneak.mode === 'active' && index < run.cameras.length) {
        const full = cone({ ...source, range: run.room.cameras[index].range });
        ctx.setLineDash([5, 5]);
        shape(ctx, null, full, '#a33323c4', 1.6);
        ctx.setLineDash([]);
      }
      const path = cone(source);
      spotlight(ctx, source, path, dots, locked);
      return path;
    });
    if (locked) return;
    sources.forEach((a, i) => {
      if (!a.range) return;
      for (let j = i + 1; j < sources.length; j++) {
        const b = sources[j];
        if (!b.range || Math.hypot(a.x - b.x, a.y - b.y) >= a.range + b.range) continue;
        ctx.save();
        ctx.clip(paths[i]);
        ctx.clip(paths[j]);
        rect(ctx, '#af241e', 0, 0, WIDTH, HEIGHT);
        shape(ctx, null, stripes, '#ffd289', 3.2);
        ctx.restore();
      }
    });
  };
};

const flecks = (ctx: Pen, position: Point, age: number, color: string) => {
  ctx.save();
  ctx.globalAlpha = 1 - age;
  for (let i = 0; i < 12; i++) {
    const angle = i * Math.PI / 6;
    const dist = (i % 2 ? 31 : 49) * (1 - (1 - age) ** 3);
    const x = position.x + Math.cos(angle) * dist;
    const y = position.y + Math.sin(angle) * dist + 12 * age ** 2;
    at(ctx, x, y, angle + age * 3, () => rect(ctx, i % 3 ? color : paper, -2, -3, 4, 6));
  }
  ctx.restore();
};

export const renderer = (ctx: Pen, initial: Run) => {
  const background = scenery(initial);
  const drawBeams = beams(ctx, initial);
  let previous = initial;
  let sparks: (Point & { born: number; color: string })[] = [];
  let tracks: (Point & { born: number })[] = [];
  let endTime = 0;

  return (state: Run, t: number, rival: Trace, reduced: boolean) => {
    if (state.phase !== previous.phase) endTime = t;
    const seconds = t - endTime;
    const run = captureView(state, reduced ? CAPTURE_SECONDS : seconds);
    const caught = run.phase === 'caught';
    ctx.save();
    if (caught && !reduced) shake(ctx, seconds);
    ctx.lineJoin = 'round';
    ctx.drawImage(background, 0, 0, WIDTH, HEIGHT);
    if (previous.device.kind === 'duct' && run.device.kind === 'none') {
      const flash = { born: t, color: '#7c35a1' };
      sparks.push({ ...previous.device.pad, ...flash }, { ...previous.device.landing, ...flash });
    }
    if (previous.device.kind === 'relay' && run.device.kind === 'blackout') {
      sparks.push({ ...previous.device.pad, born: t, color: '#1160bb' });
    }
    if (run.loot > previous.loot) {
      sparks.push(...previous.gems.filter(g => !run.gems.includes(g)).map(g => ({ ...g, born: t, color: '#225cc2' })));
    }
    if (Math.floor(previous.travel / 14) < Math.floor(run.travel / 14) && run.sneak.mode !== 'active') {
      tracks.push({ ...run.player, born: t });
    }
    previous = state;
    tracks = tracks.filter(p => t - p.born < 0.62);
    for (const p of tracks) {
      ctx.globalAlpha = (0.62 - t + p.born) * 0.55;
      circle(ctx, ink, p.x, p.y + 6, 2.5, 2);
    }
    ctx.globalAlpha = 1;
    drawBeams(run);
    exitGate(ctx, run.room.exit);
    drawDevice(ctx, run, t);
    run.gems.forEach(p => gem(ctx, p, reduced ? 0 : t));
    run.cameras.forEach(cam => camera(ctx, cam, caught));
    run.guards.forEach(g => watchman(ctx, g, reduced || caught ? 0 : t));
    sparks = sparks.filter(p => t - p.born < 0.38);
    if (!reduced) sparks.forEach(p => flecks(ctx, p, (t - p.born) / 0.38, p.color));
    const best = pacer(rival, run.elapsed);
    if (best && Math.hypot(best.x - run.player.x, best.y - run.player.y) > 13) {
      ctx.globalAlpha = 0.5;
      burglar(ctx, best, best.angle, best.sneak
        ? { travel: best.moving ? run.elapsed * SNEAK_SPEED : 0 }
        : { step: best.moving ? Math.sin(t * 12) : 0 });
      ctx.globalAlpha = 1;
    }
    const pose = run.sneak.mode !== 'active' ? { step: run.moving ? Math.sin(run.travel * 0.22) : 0 }
      : run.moving ? { travel: run.travel } : { idle: reduced ? 0 : t };
    burglar(ctx, run.player, run.angle, pose);
    marker(ctx, run, reduced ? 0 : t);
    if (!reduced && (run.phase === 'won' || caught)) {
      const age = Math.min(1, seconds / 0.33);
      const color = run.phase === 'won' ? '#28cf9e' : '#df3825';
      flecks(ctx, run.player, age, color);
      const flash = Math.max(0, Math.min(seconds / 0.15, 1 - (seconds - 0.15) * 1.5));
      ctx.globalAlpha = caught ? 0.36 * flash : 0.18 * (1 - age);
      rect(ctx, color, 0, 0, WIDTH, HEIGHT);
    }
    ctx.restore();
  };
};
