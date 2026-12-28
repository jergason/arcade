import { FLOOR, GAME_W, STEP, TILE } from './constants';
import { BOSS_HP, type BossType } from './levels';
import type { Point } from './levelgen';

export type HostileShot = 'plasma' | 'fire' | 'ice' | 'spore';
export type Blast = (source: Point, angle: number, speed: number, kind: HostileShot) => void;
export const fissure = { fistOffset: 84, speed: 320, halfWidth: 22, height: 64, windup: 720, recoverDistance: 120 };
export const swing = { reach: 196, windup: 680, sweep: 210, impact: 100, recovery: 380 };
type Strike =
  | { type: 'ready'; remaining: number }
  | { type: 'target' | 'blast'; x: number; remaining: number }
  | { type: 'fissure'; x: number; origin: number; dir: -1 | 1 }
  | { type: 'swing'; elapsed: number; dir: -1 | 1 };
export interface IceWall {
  x: number;
  hp: number;
  time: number;
}

const sizes: Record<BossType, [number, number]> = {
  mech: [44, 39],
  brute: [36, 41],
  drone: [50, 26],
  wyrm: [56, 28],
  overlord: [34, 43],
  maw: [44, 44],
  titan: [62, 84],
};

export function makeBoss(type: BossType, arena: number) {
  const [rx, ry] = sizes[type];
  return {
    type,
    rx,
    ry,
    arena,
    x: arena + 540,
    y: FLOOR - ry,
    hp: BOSS_HP[type],
    age: 0,
    flash: 0,
    next: type === 'titan' ? 1050 : 1350,
    volleys: 0,
    moveTime: 0,
    direction: -1,
    walls: [] as IceWall[],
    strike: { type: 'ready', remaining: 1900 } as Strike,
  };
}
export type Boss = ReturnType<typeof makeBoss>;

export const aim = (source: Point, target: Point) => Math.atan2(target.y - source.y, target.x - source.x);
export const clamp = (x: number, lo: number, hi: number) => Math.max(lo, Math.min(x, hi));

function updateTitan(b: Boss, target: Point, enraged: boolean, slam: () => void) {
  const strike = b.strike;
  const dx = target.x - b.x;
  const dir = dx < 0 ? -1 : 1;
  const wall = b.arena + GAME_W - TILE;
  if (b.next <= 0) {
    if (strike.type === 'fissure') {
      // Commit to one side before the backswing. Crossing over beats the punch.
      b.strike = { type: 'swing', elapsed: 0, dir };
      b.next = swing.windup + (enraged ? 1550 : 1900);
    } else {
      const origin = b.x + dir * fissure.fistOffset;
      b.strike = { type: 'fissure', x: origin, origin, dir };
      // Finish the wave even if the marine has crossed to the far corner.
      const distance = dir < 0 ? origin - b.arena : wall - origin;
      b.next = Math.max(enraged ? 1250 : 1500, (distance + fissure.halfWidth) * 1000 / fissure.speed);
      slam();
    }
    return;
  }

  if (strike.type === 'swing') {
    strike.elapsed += STEP;
    if (strike.elapsed >= swing.windup && strike.elapsed - STEP < swing.windup) slam();
    if (strike.elapsed < swing.windup + swing.recovery || b.next < fissure.windup) return;
  } else if (strike.type === 'fissure') {
    strike.x += strike.dir * fissure.speed * STEP / 1000;
    if (Math.abs(strike.x - strike.origin) < fissure.recoverDistance) return;
  } else return;

  // Close to punching distance between attacks, leaving room to escape either corner.
  const gap = 156;
  const stride = (enraged ? 240 : 195) * STEP / 1000;
  const travel = clamp(Math.abs(dx) - gap, 0, stride);
  b.x = clamp(b.x + dir * travel, b.arena + gap, wall - gap);
}

export function updateBoss(b: Boss, target: Point, shoot: Blast, slam: () => void) {
  b.age += STEP;
  b.next -= STEP;
  b.flash = Math.max(0, b.flash - STEP);
  const attacking = b.next <= 0;
  if (attacking) b.volleys++;
  const enraged = b.hp <= BOSS_HP[b.type] / 2;

  // Lock onto a position, not the player. After the tell they can run or dash clear.
  if ((b.type === 'overlord' || b.type === 'wyrm' || b.type === 'maw') && 'remaining' in b.strike) {
    const strike = b.strike;
    strike.remaining -= STEP;
    if (strike.remaining <= 0) {
      switch (strike.type) {
        case 'ready':
          b.strike = { type: 'target', x: target.x, remaining: 900 };
          break;
        case 'target':
          b.strike = { type: 'blast', x: strike.x, remaining: 320 };
          slam();
          break;
        case 'blast':
          b.strike = { type: 'ready', remaining: enraged ? 1200 : 2000 };
          break;
      }
    }
  }
  const floor = FLOOR - b.ry;
  const left = b.arena + b.rx + 8,
    right = b.arena + GAME_W - b.rx - 40;
  const fire = (count: number, speed: number, kind: HostileShot = 'plasma') => {
    const angle = aim(b, target);
    for (let i = 0; i < count; i++) shoot(b, angle + (i - (count - 1) / 2) * 0.29, speed, kind);
  };
  const wave = (kind: HostileShot) => {
    slam();
    shoot(b, 0, 270, kind);
    shoot(b, Math.PI, 270, kind);
  };

  switch (b.type) {
    case 'titan': {
      const x = b.x;
      updateTitan(b, target, enraged, slam);
      b.moveTime = b.x === x ? 0 : b.moveTime + STEP;
      break;
    }
    case 'mech':
      if (attacking) {
        fire(b.volleys % 3 === 0 ? 5 : enraged ? 3 : 1, 235);
        b.next = enraged ? 760 : 1050;
      }
      break;
    case 'brute': {
      if (attacking) {
        b.direction = target.x < b.x ? -1 : 1;
        b.moveTime = 800;
        b.next = enraged ? 1470 : 1920;
      }
      if (b.moveTime > 0) {
        b.moveTime = Math.max(0, b.moveTime - STEP);
        const leap = b.volleys % 2 === 0;
        b.x = clamp(b.x + (b.direction * (leap ? 300 : 465) * STEP) / 1000, left, right);
        b.y = floor - (leap ? Math.sin((b.moveTime / 800) * Math.PI) * 170 : 0);
        if (!b.moveTime && leap) wave('plasma');
      }
      break;
    }
    case 'drone': {
      const t = b.age * 0.00135;
      b.x = b.arena + 380 + Math.sin(t) * 252;
      b.y = 220 + Math.sin(2 * t) * 82;
      if (attacking) {
        fire(b.volleys % 3 === 0 ? 5 : 1, 225);
        b.next = enraged ? 710 : 970;
      }
      break;
    }
    case 'wyrm': {
      const t = b.age * 0.001;
      const dive = enraged && (b.volleys + (attacking ? 0 : 1)) % 3 === 0;
      b.x = b.arena + 380 + Math.sin(t) * 252;
      b.y = 172 + Math.sin(2 * t) * 51;
      if (dive && b.next < 520) b.y += (300 - b.y) * (1 - b.next / 520) ** 2;
      if (attacking) {
        if (dive) {
          wave('fire');
          b.moveTime = 480;
        } else fire(enraged ? 5 : 3, 191, 'fire');
        b.next = enraged ? 1160 : 1350;
      }
      if (b.moveTime > 0) {
        b.y += (300 - b.y) * (b.moveTime / 480) ** 2;
        b.moveTime -= STEP;
      }
      break;
    }
    case 'overlord':
      b.walls = b.walls.filter((w) => (w.time -= STEP) > 0 && w.hp > 0);
      if (attacking) {
        fire(enraged ? 5 : 3, 189, 'ice');
        if (b.volleys % 3 === 0) {
          const flank = b.x > b.arena + 380 ? 122 : 638;
          const landing = Math.abs(b.arena + flank - target.x) < 120 ? 380 : flank;
          b.x = b.arena + landing;
          b.moveTime = 560;
          slam();
          // Leave room to dodge. The wall absorbs shots from either side.
          b.walls = [{ x: (b.x + target.x) / 2, hp: 3, time: 3400 }];
        }
        b.next = enraged ? 910 : 1190;
      }
      b.moveTime = Math.max(0, b.moveTime - STEP);
      // Break the ground-level firing lane halfway through the fight.
      const hover = 147 + Math.sin(b.age * 0.003) * 30;
      const targetY = enraged ? hover : floor - 100 * (b.moveTime / 560);
      b.y += clamp(targetY - b.y, -6, 6);
      break;
    case 'maw':
      if (attacking) {
        if (b.volleys % 3 === 0) {
          const flank = b.x > b.arena + 380 ? 150 : 610;
          const landing = Math.abs(b.arena + flank - target.x) < 130 ? 380 : flank;
          b.x = b.arena + landing;
          b.moveTime = 460;
          if (enraged) wave('spore');
          else slam();
        } else {
          fire(enraged ? 5 : 3, 195, 'spore');
        }
        b.next = enraged ? 920 : 1220;
      }
      b.moveTime = Math.max(0, b.moveTime - STEP);
      b.y = floor - Math.abs(Math.sin(b.age * 0.0028)) * 18 - 44 * (b.moveTime / 460);
      break;
  }
}
