import {
  GAME_W,
  GAME_H,
  TILE,
  FLOOR,
  GRAVITY,
  PLAYER_SPEED,
  JUMP_VEL,
  BULLET_SPEED,
  ENEMY_SPEED,
  FIRE_RATE,
  MAX_HP,
  MAX_LIVES,
  COYOTE_TIME,
  JUMP_BUFFER,
  STEP,
  DASH_TIME,
  DASH_COOLDOWN,
  feel,
} from './constants';
import { generateLevel, type Point, type EnemyDef, type PowerupDef } from './levelgen';
import { BOSS_HP, BOSS_NAMES, LEVELS } from './levels';
import { aim, clamp, makeBoss, updateBoss, type Boss, type HostileShot } from './boss';

export interface Input {
  axis: -1 | 0 | 1;
  jump: boolean;
  held: boolean;
  dash: boolean;
  shoot: boolean;
  shootHeld: boolean;
}
export interface Progress {
  level: number;
  score: number;
  kills: number;
  lives: number;
  doubleJump: boolean;
}

type Phase =
  { type: 'playing' | 'lost' | 'won' | 'cleared' } | { type: 'respawning' | 'clearing'; remaining: number };
type Sound =
  | 'jump'
  | 'dash'
  | 'dashReady'
  | 'shoot'
  | 'hit'
  | 'enemyDie'
  | 'playerHit'
  | 'death'
  | 'crystal'
  | 'powerup'
  | 'bossHit'
  | 'bossShoot'
  | 'bossSlam'
  | 'freeze'
  | 'lavaWarn';
interface Enemy extends EnemyDef {
  home: Point;
  hp: number;
  next: number;
  flash: number;
  dir: number;
}
interface Shot extends Point {
  vx: number;
  vy: number;
  kind: 'bolt' | HostileShot;
}
type IcicleWave =
  | { type: 'waiting'; remaining: number }
  | { type: 'warning'; remaining: number; targets: Point[] }
  | { type: 'falling'; y: number; vy: number; targets: Point[] };
interface Particle extends Point {
  vx: number;
  vy: number;
  color: string;
  time: number;
}
interface Caption extends Point {
  text: string;
  color: string;
  time: number;
}

const dt = STEP / 1000;
const halfHeight = 18;
const icicleHalfHeight = 20;
const nextWave = (): IcicleWave => ({ type: 'waiting', remaining: 1100 });
const start = { x: 92, y: FLOOR - halfHeight };
const near = (a: Point, b: Point, w: number, h: number) => Math.abs(a.x - b.x) < w && Math.abs(a.y - b.y) < h;
const tick = (v: number) => Math.max(0, v - STEP);
const sign = (v: number) => (v < 0 ? -1 : 1);

function acceleration(vx: number, axis: number, onIce: boolean) {
  if (onIce) return axis ? 1420 : 860;
  if (!feel.enabled) return feel.runAccelPxPerSec2;
  if (!axis) return feel.brakePxPerSec2;
  return axis * vx < 0 ? feel.turnAccelPxPerSec2 : feel.runAccelPxPerSec2;
}

export function newRun(level = 0): Progress {
  return { level, score: 0, kills: 0, lives: MAX_LIVES, doubleJump: level > 0 };
}

// One fixed simulation tick. Timers, physics, enemy patterns and animation all
// stop together when the scene is paused, including the death/clear sequences.
export class Run {
  readonly layout;
  readonly theme;
  private readonly bossType;
  private readonly surfaces = new Map<number, number[]>();
  readonly player = {
    ...start,
    vx: 0,
    vy: 0,
    facing: 1,
    hp: MAX_HP,
    grounded: true,
    grace: COYOTE_TIME,
    buffer: 0,
    airJump: false,
    dash: 0,
    cooldown: 0,
    dashReadyMs: 0,
    reload: 0,
    spread: 0,
    shield: 0,
    chill: 0,
  };
  phase: Phase = { type: 'playing' };
  enemies: Enemy[];
  items: PowerupDef[];
  shots: Shot[] = [];
  icicles = nextWave();
  particles: Particle[] = [];
  captions: Caption[] = [];
  sounds: Sound[] = [];
  boss: Boss | null = null;
  camera = 0;
  time = 0;
  shake = 0;
  lava = GAME_H + 10;
  combo = 0;
  chain = 0;
  checkpoint = start.x;
  private safe = start.x;
  private dashHit = false;
  private queuedAction: { type: 'dash' | 'shoot'; untilMs: number } | null = null;

  constructor(
    readonly progress: Progress,
    random = Math.random,
  ) {
    this.theme = LEVELS[progress.level];
    this.layout = generateLevel(progress.level, progress.doubleJump, random);
    this.bossType = this.theme.bossPool[Math.floor(random() * this.theme.bossPool.length)];
    for (const tile of this.layout.tiles) {
      if (tile.type === 'arena_wall' || tile.y > 12) continue;
      const floors = this.surfaces.get(tile.x) ?? [];
      floors.push(tile.y * TILE);
      this.surfaces.set(tile.x, floors);
    }
    this.enemies = this.layout.enemies.map((e) => ({
      ...e,
      home: { x: e.x, y: e.y },
      hp: e.type === 'grunt' ? 1 : 2,
      next: 950,
      flash: 0,
      dir: -1,
    }));
    this.items = [...this.layout.powerups, ...this.layout.loot];
    this.player.airJump = progress.doubleJump;
  }

  private burst(pos: Point, color: string, count = 9) {
    for (let i = 0; i < count; i++) {
      const angle = (i * 2 * Math.PI) / count;
      const speed = 70 + Math.random() * 125;
      this.particles.push({
        x: pos.x,
        y: pos.y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 55,
        color: i % 3 === 0 ? '#fff5bd' : color,
        time: 190 + Math.random() * 210,
      });
    }
  }

  private caption(pos: Point, text: string, color = '#ffdf77') {
    this.captions.push({ x: pos.x, y: pos.y - 38, text, color, time: 890 });
  }

  private effects() {
    this.shake = tick(this.shake);
    this.particles = this.particles.filter((p) => {
      p.x += p.vx * dt;
      p.vy += 540 * dt;
      p.y += p.vy * dt;
      return (p.time -= STEP) > 0;
    });
    this.captions = this.captions.filter((c) => {
      c.y -= 38 * dt;
      return (c.time -= STEP) > 0;
    });
  }

  private groundAt(x: number) {
    return this.surfaces.get(Math.floor(x / TILE))?.includes(FLOOR);
  }

  clearBufferedInput() {
    if (!feel.enabled) return;
    this.player.buffer = 0;
    this.queuedAction = null;
  }

  // Only a fresh press can replace the pending action. Auto-fire never queues a parting shot.
  private bufferAction(input: Input) {
    if (!feel.enabled) return;
    if (input.dash) this.queuedAction = { type: 'dash', untilMs: this.time + feel.dashBufferMs };
    else if (input.shoot) this.queuedAction = { type: 'shoot', untilMs: this.time + feel.fireBufferMs };
    else if (this.queuedAction && this.time > this.queuedAction.untilMs) this.queuedAction = null;
  }

  private jump() {
    const p = this.player;
    if (!p.grounded && !p.grace) {
      this.burst({ x: p.x, y: p.y + 16 }, '#42cdff');
      p.airJump = false;
    }
    p.grounded = false;
    p.vy = JUMP_VEL;
    p.grace = p.buffer = 0;
    this.sounds.push('jump');
  }

  private land(floor: number, held: boolean) {
    const p = this.player;
    p.y = floor - halfHeight;
    p.vy = 0;
    p.grounded = true;
    p.airJump = this.progress.doubleJump;
    if (feel.enabled && p.buffer && !p.dash) {
      this.jump();
      if (!held) p.vy = feel.shortHopVelocityPxPerSec;
    }
  }

  private updateDash(input: Input) {
    const p = this.player;
    p.dash = tick(p.dash);
    const recharging = p.cooldown > 0;
    p.cooldown = tick(p.cooldown);
    // Floating point residue shouldn't cost another tick on a one-second cooldown.
    if (feel.enabled && p.cooldown < 1e-6) p.cooldown = 0;
    p.dashReadyMs = tick(p.dashReadyMs);
    if (input.axis && !p.dash) p.facing = input.axis;
    if ((input.dash || this.queuedAction?.type === 'dash') && !p.cooldown) {
      this.queuedAction = null;
      this.dashHit = false;
      p.dash = DASH_TIME;
      p.cooldown = DASH_COOLDOWN;
      p.dashReadyMs = 0;
      p.chill = 0;
      this.sounds.push('dash');
      this.burst(p, '#4effee', 6);
    } else if (feel.enabled && recharging && !p.cooldown) {
      p.dashReadyMs = feel.dashReadyCueMs;
      this.sounds.push('dashReady');
    }
  }

  private move(input: Input) {
    const p = this.player;
    p.shield = tick(p.shield);
    p.chill = tick(p.chill);
    p.reload = tick(p.reload);
    p.spread = tick(p.spread);
    p.buffer = input.jump ? JUMP_BUFFER : tick(p.buffer);
    p.grace = p.grounded ? COYOTE_TIME : tick(p.grace);
    this.updateDash(input);

    if (p.dash) {
      p.vx = 770 * p.facing;
      p.vy = 0;
    } else {
      const target = input.axis * PLAYER_SPEED * (p.chill ? 0.64 : 1);
      p.vx = clamp(p.vx, -PLAYER_SPEED, PLAYER_SPEED);
      const accel = acceleration(p.vx, input.axis, this.theme.slippery && p.grounded);
      p.vx += clamp(target - p.vx, -accel * dt, accel * dt);
      if (p.buffer && (p.grace || p.airJump)) this.jump();
      if (!input.held && !input.jump) p.vy = Math.max(p.vy, feel.shortHopVelocityPxPerSec);
      p.vy += GRAVITY * dt;
    }
    const minX = this.boss ? this.layout.bossArenaX + 12 : 12;
    p.x = clamp(p.x + p.vx * dt, minX, this.layout.bossArenaX + GAME_W - TILE - 12);
    const feet = p.y + halfHeight;
    for (const wall of this.boss?.walls ?? []) {
      if (Math.abs(p.x - wall.x) >= 26 || wall.hp <= 0) continue;
      if (p.dash && feet > FLOOR - 96) {
        this.burst({ x: wall.x, y: p.y }, '#80eaff');
        wall.hp = 0;
      } else if (feet > FLOOR - 96) {
        p.x = wall.x + 26 * sign(p.x - wall.x);
        p.vx = 0;
      } else if (feet + p.vy * dt >= FLOOR - 96) {
        this.land(FLOOR - 96, input.held);
        return;
      }
    }
    p.y += p.vy * dt;
    p.grounded = false;
    // Only collide with a top face crossed while descending. Adjacent tiles
    // share the same surface, so their seams can't snag the player.
    if (p.vy >= 0) {
      for (const x of [p.x - 8, p.x + 8]) {
        const floors = this.surfaces.get(Math.floor(x / TILE));
        const floor = floors?.find((y) => feet <= y && p.y + halfHeight >= y);
        if (floor === undefined) continue;
        if (p.vy > 435) this.burst({ x: p.x, y: floor - 2 }, '#958bd1', 4);
        this.land(floor, input.held);
        if (floor === FLOOR && [-108, -54, 0, 54, 108].every((dx) => this.groundAt(p.x + dx)))
          this.safe = p.x;
        break;
      }
    }
    if (p.y < 72) {
      p.y = 72;
      p.vy = Math.max(0, p.vy);
    }
    for (const x of this.layout.checkpoints) {
      if (x > this.checkpoint && p.x >= x) {
        this.checkpoint = x;
        this.safe = x;
        this.caption(p, 'CHECKPOINT', '#70ffdf');
        this.sounds.push('powerup');
      }
    }
    if (p.y > GAME_H + 16) this.damage('pit');
  }

  private damage(source: 'ice' | 'pit' | 'hit') {
    const p = this.player;
    if (this.phase.type !== 'playing' || (source !== 'pit' && (p.shield || p.dash))) return;
    this.shake = 145;
    this.combo = this.chain = 0;
    this.burst(p, '#ff6872');
    p.hp--;
    if (!p.hp || source === 'pit') this.clearBufferedInput();
    if (p.hp === 0) {
      this.sounds.push('death');
      this.phase = --this.progress.lives === 0 ? { type: 'lost' } : { type: 'respawning', remaining: 900 };
      this.shots = [];
      this.icicles = nextWave();
      return;
    }
    this.sounds.push(source === 'ice' ? 'freeze' : 'playerHit');
    if (source === 'ice') p.chill = 520;
    p.shield = 1000;
    if (source === 'pit') {
      p.x = this.safe;
      p.y = FLOOR - halfHeight;
      p.vx = p.vy = p.dash = 0;
      p.grounded = true;
    }
  }

  private respawn() {
    const island = this.boss && this.theme.hazard === 'lava';
    Object.assign(this.player, {
      x: this.checkpoint,
      y: FLOOR - halfHeight - (island ? 3 * TILE : 0),
      hp: MAX_HP,
      vx: 0,
      vy: 0,
      dash: 0,
      cooldown: 0,
      dashReadyMs: 0,
      buffer: 0,
      shield: 2100,
      chill: 0,
      facing: 1,
      grounded: true,
      airJump: this.progress.doubleJump,
    });
    this.safe = this.checkpoint;
    this.camera = this.boss
      ? this.layout.bossArenaX
      : clamp(this.checkpoint - 265, 0, this.layout.bossArenaX);
    this.phase = { type: 'playing' };
    this.caption(this.player, this.progress.lives === 1 ? 'LAST LIFE' : 'BACK ONLINE', '#78fff2');
  }

  private collect(item: PowerupDef) {
    const p = this.player;
    if (!near(p, item, 25, 32)) return false;
    if (item.type === 'crystal') {
      this.progress.score += 50;
      this.burst(item, '#ffd447', 5);
      this.sounds.push('crystal');
    } else {
      this.burst(item, '#5fffe2');
      this.sounds.push('powerup');
      if (item.type === 'double_jump') {
        this.progress.doubleJump = p.airJump = true;
        this.caption(p, 'DOUBLE JUMP', '#75ffeb');
      } else if (item.type === 'spread') {
        p.spread = 8500;
        this.caption(p, 'TRIPLE SHOT');
      } else if (p.hp < MAX_HP) {
        p.hp = Math.min(MAX_HP, p.hp + 2);
        this.caption(p, 'REPAIR', '#ff93a0');
      } else {
        this.progress.score += 250;
        this.caption(p, '+250');
      }
    }
    return true;
  }

  private shoot(pos: Point, angle: number, speed: number, kind: Shot['kind']) {
    this.shots.push({ x: pos.x, y: pos.y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, kind });
  }

  private fire() {
    const p = this.player;
    if (p.reload || p.dash) return;
    if (this.queuedAction?.type === 'shoot') this.queuedAction = null;
    const muzzle = { x: p.x + p.facing * 18, y: p.y - 2 };
    // Snap to the nearest visible target ahead. Elevated enemies still reward
    // jumping for a clear shot. Flying bosses get a wider aiming cone.
    const candidates = this.boss ? [this.boss] : this.enemies;
    const target = candidates
      .filter((e) => {
        const dx = (e.x - muzzle.x) * p.facing;
        return (
          dx > 0 &&
          dx < 510 &&
          e.x > this.camera &&
          e.x < this.camera + GAME_W &&
          Math.abs(e.y - muzzle.y) < (this.boss ? 154 + dx * 0.2 : 30 + dx * 0.218)
        );
      })
      .sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))[0];
    const angle = target ? aim(muzzle, target) : p.facing === 1 ? 0 : Math.PI;
    for (const spread of p.spread ? [-0.18, 0, 0.18] : [0])
      this.shoot(muzzle, angle + spread, BULLET_SPEED, 'bolt');
    p.reload = FIRE_RATE;
    this.sounds.push('shoot');
  }

  private hitEnemy(e: Enemy, dash: boolean) {
    e.hp -= dash ? 2 : 1;
    e.flash = 78;
    if (e.hp > 0) {
      this.burst(e, '#ff85e4', 4);
      this.sounds.push('hit');
      return;
    }
    this.sounds.push('enemyDie');
    this.burst(e, e.type === 'shooter' ? '#f659d2' : '#ff724e', 13);
    this.combo = Math.min(5, this.combo + 1);
    this.chain = 2400;
    const points = (e.type === 'grunt' ? 100 : 200) * this.combo;
    this.progress.score += points;
    this.progress.kills++;
    this.caption(e, '+' + points);
    if (dash) this.player.cooldown = this.player.dash;
  }

  private updateEnemies() {
    const p = this.player;
    for (const e of this.enemies) {
      if (e.x < this.camera - 56 || e.x > this.camera + GAME_W + 56) continue;
      e.flash = tick(e.flash);
      if (e.type === 'grunt') {
        e.x += e.dir * ENEMY_SPEED * this.theme.enemySpeedMult * dt;
        if (Math.abs(e.x - e.home.x) >= e.patrol) e.dir = sign(e.home.x - e.x);
      } else {
        e.dir = sign(p.x - e.x);
        if (e.type === 'drone') {
          e.x = e.home.x + e.patrol * Math.sin(this.time * 0.0017 + e.home.x);
          e.y = e.home.y + Math.sin(this.time * 0.003 + e.home.x) * 30;
        }
        if (Math.abs(p.x - e.x) < 370 && e.x >= this.camera && e.x <= this.camera + GAME_W) {
          e.next -= STEP;
          if (e.next <= 0) {
            this.shoot(e, aim(e, p), e.type === 'drone' ? 163 : 197, 'plasma');
            e.next = (e.type === 'drone' ? 2350 : 1800) * this.theme.enemyShootMult;
            this.sounds.push('bossShoot');
          }
        } else e.next = Math.max(540, e.next);
      }
      if (near(e, p, 23, 28)) {
        if (p.dash) this.hitEnemy(e, true);
        else this.damage('hit');
      }
    }
  }

  private updateIcicles() {
    const wave = this.icicles;
    if (wave.type !== 'falling' && (wave.remaining -= STEP) > 0) return;
    if (wave.type === 'waiting') {
      // Leave the spawn safe and lock each drop to the first surface below it.
      const startX = Math.max(5 * TILE, this.player.x);
      const targets = [0, 6, 12]
        .map((offset) => startX + offset * TILE)
        .filter((x) => x < this.layout.bossArenaX)
        .map((x) => {
          const floors = this.surfaces.get(Math.floor(x / TILE));
          return { x, y: floors ? Math.min(...floors) : GAME_H + 2 * icicleHalfHeight };
        });
      this.icicles = { type: 'warning', remaining: 600, targets };
      return;
    }
    if (wave.type === 'warning') {
      this.icicles = { type: 'falling', y: -icicleHalfHeight, vy: 180, targets: wave.targets };
      return;
    }
    wave.vy += GRAVITY * dt;
    wave.y += wave.vy * dt;
    wave.targets = wave.targets.filter((target) => {
      if (wave.y + icicleHalfHeight >= target.y) {
        if (target.y <= FLOOR) this.burst(target, '#80eaff');
        return false;
      }
      const ice = { x: target.x, y: wave.y };
      if (!near(ice, this.player, 15, halfHeight + icicleHalfHeight)) return true;
      this.burst(ice, '#80eaff');
      this.damage('ice');
      return false;
    });
    if (!wave.targets.length) this.icicles = nextWave();
  }

  private resolveShot(s: Shot) {
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    if (s.x < this.camera - 24 || s.x > this.camera + GAME_W + 24 || s.y < 0 || s.y > FLOOR) return false;
    const b = this.boss;
    const wall = b?.walls.find((w) => w.hp > 0 && Math.abs(s.x - w.x) < 18 && s.y > FLOOR - 96);
    if (wall) {
      this.burst(s, '#63eeff', wall.hp === 1 ? 12 : 4);
      wall.hp--;
      return false;
    }
    if (s.kind !== 'bolt') {
      if (b?.hp === 0 || !near(s, this.player, 14, 19)) return true;
      this.damage(s.kind === 'ice' ? 'ice' : 'hit');
      return false;
    }
    if (b && b.hp > 0 && near(b, s, b.rx + 6, b.ry + 3)) {
      b.flash = 45;
      b.hp--;
      if (b.type === 'overlord' && b.hp === BOSS_HP.overlord / 2)
        this.caption(this.player, 'JUMP AND FIRE', '#8ef8ff');
      this.burst(s, '#ff8251', 4);
      this.sounds.push('bossHit');
      return false;
    }
    const enemy = this.enemies.find((e) => e.hp > 0 && near(e, s, 20, 17));
    if (!enemy) return true;
    this.hitEnemy(enemy, false);
    return false;
  }

  private followPlayer() {
    const end = this.layout.bossArenaX;
    const toGate = end + feel.arenaEntryPx - this.player.x;
    if (toGate <= 0) return this.enterArena();
    // Close the distance to the arena in step with the player, even during a dash.
    const left = feel.enabled ? Math.max(0, end - toGate * feel.arenaPanRatio) : 0;
    this.camera = clamp(this.camera + (this.player.x - 264 - this.camera) * 0.125, left, end);
  }

  enterArena() {
    const arena = this.layout.bossArenaX;
    this.checkpoint = arena + 110;
    this.boss = makeBoss(this.bossType, arena);
    this.camera = arena;
    this.enemies = [];
    this.shots = [];
    this.icicles = nextWave();
    this.items = [];
    this.caption({ x: arena + 380, y: 146 }, BOSS_NAMES[this.bossType], '#ff8e81');
    this.sounds.push('lavaWarn');
  }

  private battle(b: Boss) {
    const p = this.player;
    if (this.theme.hazard === 'lava') {
      this.lava = Math.max(FLOOR - 50, this.lava - 18 * dt);
      if (p.y + halfHeight > this.lava) this.damage('hit');
    }
    let fired = false;
    updateBoss(
      b,
      p,
      (pos, angle, speed, kind) => {
        this.shoot(pos, angle, speed, kind);
        fired = true;
      },
      () => {
        this.sounds.push('bossSlam');
        this.shake = 170;
        this.burst(b, '#ffab53', 14);
      },
    );
    if (fired) this.sounds.push('bossShoot');
    if (b.strike.type === 'blast' && Math.abs(p.x - b.strike.x) < 46) this.damage('hit');
    if (near(b, p, b.rx + 7, b.ry + 12)) {
      if (p.dash && !this.dashHit) {
        b.hp = Math.max(0, b.hp - 3);
        b.flash = 115;
        this.dashHit = true;
        this.burst(p, '#6affdf');
        this.sounds.push('bossHit');
      } else this.damage('hit');
    }
  }

  step(input: Input) {
    this.sounds.length = 0;
    if (this.phase.type === 'lost' || this.phase.type === 'cleared' || this.phase.type === 'won') return;
    this.time += STEP;
    this.effects();
    if (this.phase.type === 'respawning') {
      if ((this.phase.remaining -= STEP) <= 0) this.respawn();
      return;
    }
    if (this.phase.type === 'clearing') {
      if ((this.phase.remaining -= STEP) <= 0) {
        const won = this.progress.level === LEVELS.length - 1;
        if (won) this.progress.score += 500 * this.progress.lives;
        this.phase = { type: won ? 'won' : 'cleared' };
      }
      return;
    }
    this.chain = tick(this.chain);
    if (!this.chain) this.combo = 0;
    this.bufferAction(input);
    this.move(input);
    if (this.phase.type !== 'playing') return;
    if (!this.boss) this.followPlayer();
    this.items = this.items.filter((item) => !this.collect(item));
    if (this.boss) this.battle(this.boss);
    else {
      this.updateEnemies();
      if (this.theme.hazard === 'icicles' && this.phase.type === 'playing') this.updateIcicles();
    }
    if (this.phase.type !== 'playing') return;
    if (input.shoot || input.shootHeld || this.queuedAction?.type === 'shoot') this.fire();
    const remaining = this.shots.filter((s) => this.phase.type === 'playing' && this.resolveShot(s));
    if (this.phase.type !== 'playing') return;
    this.shots = remaining;
    this.enemies = this.enemies.filter((e) => e.hp > 0);
    if (this.boss && !this.boss.hp && this.phase.type === 'playing') {
      this.clearBufferedInput();
      this.phase = { type: 'clearing', remaining: 850 };
      this.shots = [];
      this.shake = 260;
      this.progress.score += (this.progress.level + 1) * 1000;
      this.burst(this.boss, '#ff7454', 45);
      this.sounds.push('bossSlam');
    }
  }
}
