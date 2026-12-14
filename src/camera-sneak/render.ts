import { type Pen, glow, label, pixels, rect } from './art';
import { HEIGHT, WIDTH } from './constants';
import type { CameraState, Point, VisionSource } from './types';
import { buildConePolygon, radians, wallCorners } from './vision';
import { pacer, type Trace } from './records';
import { drawDevice } from './pads';
import { scenery } from './scenery';
import type { Run } from './run';

const agent = [
  '.....######.....',
  '...##aaaaaa##...',
  '..#aabbbbbbba#..',
  '..#abbbbbbbbb#..',
  '..#bbbb#######..',
  '..#bbb#ttttttt#.',
  '..#bbb#twwwctw#.',
  '..#dbbb#######..',
  '...#dddddddd#...',
  '.ttt#tttttt#....',
  'tt#baabbbbba#...',
  '..#bbabbb#ab#...',
  '..#dd#bbb#dd#...',
  '...##dddd###....',
];
const runner = { '#': '#040b1b', a: '#788ca8', b: '#344260', d: '#172037',
  t: '#00d9c3', c: '#83ffff', w: '#ecffff' };
const raceColors = { ...runner, a: '#ecdeff', b: '#ac81ee', d: '#584084', t: '#dfb8ff', c: '#faeeff' };
const patrolColors = { ...runner, a: '#c69976', b: '#75475c', d: '#472c44', t: '#ff7335', c: '#ffca5e' };
const diamond = [
  '.....kkk.....',
  '....kwwwk....',
  '...kwyywwk...',
  '..kwyyylwwk..',
  '.kwyyyyllywk.',
  'kwyyyyylllywk',
  'kwlllllooooyk',
  '.kylleloooyk.',
  '..kylloooyk..',
  '...kylooyk...',
  '....kyoyk....',
  '.....kyk.....',
  '......k......',
];

const gem = (ctx: Pen, point: Point, t: number) => {
  ctx.save();
  const wave = Math.sin(t * 3.5 + point.x);
  ctx.translate(point.x, point.y);
  glow(ctx, 0, 0, 38, '#ffa41648');
  rect(ctx, '#101428a1', -9, 14, 18, 4);
  ctx.translate(-13, -15 + Math.round(wave * 3));
  pixels(ctx, diamond, { k: '#653620', w: '#ffffbe', y: '#ffde48', l: '#ffb423', o: '#ec7619', e: '#fff183' });
  if (wave > 0) {
    const d = Math.ceil(wave * 4);
    rect(ctx, '#fff9b2', 26, 2 - d, 2, 2 * d + 2);
    rect(ctx, '#fff9b2', 26 - d, 2, 2 * d + 2, 2);
  }
  ctx.restore();
};

const exitGate = (ctx: Pen, point: Point, t: number) => {
  ctx.save();
  ctx.translate(point.x, point.y);
  const left = point.x < WIDTH / 2;
  if (left) ctx.scale(-1, 1);
  glow(ctx, 8, 0, 90, '#19edad52');
  rect(ctx, '#091926', 12, -40, 36, 80);
  rect(ctx, '#105057', 16, -32, 32, 64);
  for (let i = -30; i < 32; i += 6) rect(ctx, '#153343', 18, i, 30, 3);
  for (const y of [-40, 32]) {
    rect(ctx, '#395c6e', 14, y, 34, 8);
    rect(ctx, '#5df6ba', 14, y + 2, 24, 3);
  }
  rect(ctx, '#57ffb7', 13, -32, 3, 64);
  for (let i = 0; i < 3; i++) {
    ctx.globalAlpha = 0.6 + 0.4 * Math.sin(t * 5 - i * 1.4);
    for (let k = -4; k <= 4; k++) {
      rect(ctx, '#68ffc1', i * 13 - 20 - Math.abs(k) * 2, k * 2 - 1, 6, 2);
    }
  }
  ctx.globalAlpha = 1;
  rect(ctx, '#081f29', -14, -68, 60, 24);
  rect(ctx, '#1c645c', -14, -68, 60, 2);
  glow(ctx, 20, -56, 50, '#21ef9e21');
  if (left) ctx.scale(-1, 1);
  label(ctx, 'EXIT', left ? -16 : 16, -63, '#65ffc2');
  ctx.restore();
};

const camera = (ctx: Pen, cam: CameraState) => {
  ctx.save();
  ctx.translate(cam.x, cam.y);
  ctx.rotate(radians(cam.baseAngle));
  rect(ctx, '#091225', -19, -11, 10, 22);
  rect(ctx, '#7491aa', -17, -9, 5, 18);
  rect(ctx, '#10192d', -13, -5, 14, 10);
  rect(ctx, '#52647c', -13, -3, 14, 6);
  if (!cam.range) {
    rect(ctx, '#0c182a', -10, -9, 20, 18);
    rect(ctx, '#3c5870', -8, -7, 16, 14);
    rect(ctx, '#63dbec', -5, -2, 10, 4);
    ctx.restore();
    return;
  }
  ctx.rotate(radians(cam.currentAngle - cam.baseAngle));
  rect(ctx, '#070f20', -9, -11, 22, 22);
  rect(ctx, '#070f20', -11, -8, 30, 16);
  rect(ctx, '#7182a1', -7, -9, 18, 18);
  rect(ctx, '#dce8e8', -7, -9, 18, 13);
  rect(ctx, '#fbffef', -5, -9, 16, 3);
  rect(ctx, '#394959', -4, -2, 6, 4);
  rect(ctx, '#ff4e5f', -3, -2, 4, 3);
  rect(ctx, '#253049', 8, -8, 6, 16);
  rect(ctx, '#ff3553', 13, -6, 3, 12);
  rect(ctx, '#ffcfb6', 13, -3, 3, 6);
  glow(ctx, 15, 0, 23, '#ff2b4780');
  // A small tick on the leading side signals which way the lens will pan.
  const turn = Math.cos(cam.time);
  if (Math.abs(turn) > 0.12) {
    ctx.scale(1, Math.sign(turn));
    ctx.beginPath();
    ctx.moveTo(25, 1);
    ctx.lineTo(29, 6);
    ctx.lineTo(34, 3);
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#ffc5b3';
    ctx.stroke();
  }
  ctx.restore();
};

const actor = (ctx: Pen, x: number, y: number, facing: number, stride: number, sneak: boolean, guard: boolean, rival = false) => {
  ctx.save();
  ctx.translate(Math.round(x), Math.round(y));
  ctx.fillStyle = '#040918a8';
  ctx.beginPath();
  ctx.ellipse(0, 11, 16, 6, 0, 0, Math.PI * 2);
  ctx.fill();
  if (!guard) glow(ctx, 0, 0, 42, '#05ffdf22');
  if (Math.cos(facing) < -0.01) ctx.scale(-1, 1);
  const hop = stride && stride % 2 ? -2 : 0;
  const swing = stride === 1 ? 3 : stride === 3 ? -3 : 0;
  ctx.translate(-16, sneak ? -14 : -21 + hop);
  if (sneak) ctx.scale(1, 0.8);
  const colors = guard ? patrolColors : rival ? raceColors : runner;
  rect(ctx, colors['#'], 7 - swing, 27, 8, 6 - hop);
  rect(ctx, colors['#'], 17 + swing, 27, 9, 6 - hop);
  rect(ctx, colors.b, 9 - swing, 28, 5, 3);
  rect(ctx, colors.b, 19 + swing, 28, 5, 3);
  pixels(ctx, agent, colors);
  if (guard) {
    rect(ctx, '#161424', 3, 6, 28, 4);
    rect(ctx, '#f99b54', 6, 6, 22, 2);
  } else {
    rect(ctx, rival ? raceColors.t : '#55fcdc', -2, 18 + hop, 9, 3);
    rect(ctx, rival ? raceColors.b : '#14bbae', -6, 20 + hop, 5, 3);
  }
  ctx.restore();
};

const drawBeam = (ctx: Pen, source: VisionSource, path: Path2D, detected: boolean, t: number, guard: boolean) => {
  ctx.save();
  const { x, y, range } = source;
  const color = detected ? '#ff163f' : guard ? '#ff9934' : '#ff4058';
  const gradient = ctx.createRadialGradient(x, y, 0, x, y, range);
  gradient.addColorStop(0, color + (detected ? 'eb' : 'ae'));
  gradient.addColorStop(0.6, color + (detected ? '99' : '55'));
  gradient.addColorStop(1, color + (detected ? '77' : '34'));
  ctx.fillStyle = gradient;
  ctx.fill(path);
  ctx.lineWidth = detected ? 2.5 : 1.6;
  ctx.strokeStyle = detected ? '#ff9897' : guard ? '#ffb055be' : '#ff616ed6';
  ctx.stroke(path);
  ctx.clip(path);
  for (let sy = Math.floor((y - range) / 5) * 5; sy < y + range; sy += 5) {
    rect(ctx, '#ffab990e', x - range, sy, range * 2, 1);
  }
  ctx.beginPath();
  ctx.arc(x, y, range * ((t * 0.47 + x / 173) % 1), 0, Math.PI * 2);
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#ffb2a736';
  ctx.stroke();
  ctx.restore();
};

const overlap = (ctx: Pen, a: Path2D, b: Path2D, source: VisionSource) => {
  ctx.save();
  ctx.clip(a);
  ctx.clip(b);
  const { x, y, range } = source;
  rect(ctx, '#ff332f53', x - range, y - range, range * 2, range * 2);
  ctx.beginPath();
  for (let i = -range * 2; i <= range * 2; i += 9) {
    ctx.moveTo(x + i - range, y + range);
    ctx.lineTo(x + i + range, y - range);
  }
  ctx.strokeStyle = '#ff997980';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();
};

const marker = (ctx: Pen, run: Run, t: number) => {
  const { x, y } = run.player;
  const bob = Math.round(2 * Math.cos(t * 5));
  if (run.phase === 'ready') {
    rect(ctx, '#0a192b', x - 24, y - 60 + bob, 48, 22);
    label(ctx, 'YOU', x, y - 56 + bob, '#75ffef');
    for (let i = 0; i < 4; i++) rect(ctx, '#70ffed', x - 8 + i * 2, y - 34 + bob + i * 2, 16 - i * 4, 2);
  }
  if (run.exposure <= 0) return;
  ctx.beginPath();
  ctx.arc(x, y, 23, -Math.PI / 2, Math.PI * (run.exposure * 2 - 0.5));
  ctx.lineWidth = 6;
  ctx.strokeStyle = '#07111f';
  ctx.stroke();
  ctx.lineWidth = 3;
  ctx.strokeStyle = run.seenBy ? '#ffdf85' : '#6dffe4';
  ctx.stroke();
  if (run.seenBy) {
    rect(ctx, '#ff354b', x - 9, y - 51, 18, 22);
    label(ctx, '!', x, y - 47, '#ffffff', 2, 1);
  }
};

const flecks = (ctx: Pen, position: Point, age: number, color: string) => {
  ctx.save();
  ctx.globalAlpha = 1 - age;
  for (let i = 0; i < 12; i++) {
    const angle = i * Math.PI / 6;
    const dist = (i % 2 ? 31 : 49) * (1 - (1 - age) ** 3);
    const x = Math.round(position.x + Math.cos(angle) * dist);
    const y = Math.round(position.y + Math.sin(angle) * dist + 12 * age ** 2);
    rect(ctx, i % 3 ? color : '#fffedf', x, y, 4, 4);
  }
  ctx.restore();
};

export const renderer = (ctx: Pen, initial: Run) => {
  const background = scenery(initial);
  const { grid } = initial.room;
  const corners = wallCorners(grid);
  let previous = initial;
  let sparks: (Point & { born: number; color: string })[] = [];
  let tracks: (Point & { born: number })[] = [];
  let endTime = 0;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  return (run: Run, t: number, rival: Trace) => {
    ctx.drawImage(background, 0, 0);
    if (previous.device.kind === 'duct' && run.device.kind === 'none') {
      const flash = { born: t, color: '#d4a1ff' };
      sparks.push({ ...previous.device.pad, ...flash }, { ...previous.device.landing, ...flash });
    }
    if (previous.device.kind === 'relay' && run.device.kind === 'blackout') {
      sparks.push({ ...previous.device.pad, born: t, color: '#58e2ff' });
    }
    if (previous.gems !== run.gems && run.loot > previous.loot) {
      sparks.push(...previous.gems.filter(g => !run.gems.includes(g)).map(g => ({ ...g, born: t, color: '#ffdb44' })));
    }
    if (Math.floor(previous.travel / 14) < Math.floor(run.travel / 14) && !run.sneaking) {
      tracks.push({ ...run.player, born: t });
    }
    if (run.phase !== previous.phase) endTime = t;
    previous = run;
    tracks = tracks.filter(p => t - p.born < 0.62);
    for (const p of tracks) {
      ctx.globalAlpha = (0.62 - t + p.born) * 0.55;
      rect(ctx, '#63edd5', Math.round(p.x) - 2, Math.round(p.y) + 5, 4, 4);
    }
    ctx.globalAlpha = 1;
    exitGate(ctx, run.room.exit, t);
    const sources = [...run.cameras, ...run.guards];
    const paths = sources.map((s, index) => {
      if (!s.range) return new Path2D();
      if (run.sneaking && index < run.cameras.length) {
        const full = { ...s, range: run.room.cameras[index].range };
        ctx.save();
        ctx.setLineDash([5, 6]);
        ctx.strokeStyle = '#ff899792';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(s.x, s.y);
        for (const p of buildConePolygon(grid, full, corners)) ctx.lineTo(p.x, p.y);
        ctx.closePath();
        ctx.stroke();
        ctx.restore();
      }
      const path = new Path2D();
      path.moveTo(s.x, s.y);
      for (const p of buildConePolygon(grid, s, corners)) path.lineTo(p.x, p.y);
      path.closePath();
      drawBeam(ctx, s, path, s.detected, t, index >= run.cameras.length);
      return path;
    });
    sources.forEach((a, i) => {
      for (let j = i + 1; j < sources.length; j++) {
        const b = sources[j];
        if (Math.hypot(a.x - b.x, a.y - b.y) < a.range + b.range) overlap(ctx, paths[i], paths[j], a);
      }
    });
    drawDevice(ctx, run, t);
    run.gems.forEach(p => gem(ctx, p, t));
    run.cameras.forEach(cam => camera(ctx, cam));
    run.guards.forEach(g => {
      actor(ctx, g.x, g.y, radians(g.currentAngle), g.pauseTimer || g.noiseTimer ? 0 : Math.floor(t * 7) % 4, false, true);
      if (g.noiseTimer > 0) label(ctx, '!', g.x, g.y - 38, '#ffa13d');
    });
    sparks = sparks.filter(p => t - p.born < 0.38);
    if (!reduced) sparks.forEach(p => flecks(ctx, p, (t - p.born) / 0.38, p.color));
    const best = pacer(rival, run.elapsed);
    if (best && Math.hypot(best.x - run.player.x, best.y - run.player.y) > 13) {
      ctx.save();
      ctx.globalAlpha = 0.68;
      actor(ctx, best.x, best.y, best.angle, best.moving ? Math.floor(t * 12) % 4 : 0, best.sneak, false, true);
      ctx.restore();
    }
    actor(ctx, run.player.x, run.player.y, run.angle, run.moving ? Math.floor(run.travel / 8) % 4 : 0, run.sneaking, false);
    marker(ctx, run, t);
    if (!reduced && (run.phase === 'won' || run.phase === 'caught')) {
      const age = Math.min(1, (t - endTime) / 0.33);
      const color = run.phase === 'won' ? '#5bffd4' : '#ff4058';
      flecks(ctx, run.player, age, color);
      ctx.globalAlpha = 0.18 * (1 - age);
      rect(ctx, color, 0, 0, WIDTH, HEIGHT);
      ctx.globalAlpha = 1;
    }
  };
};
