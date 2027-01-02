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
  BONUS_LIFE_SECONDS,
  TICKS_PER_SECOND,
  COYOTE_TIME,
  JUMP_BUFFER,
  STEP,
  DASH_TIME,
  DASH_COOLDOWN,
  FLAME_MAX_FUEL,
  FLAME_COST,
  FLAME_RATE,
  FLAME_SPEED,
  FLAME_LIFE,
  FLAME_DRAG,
  MISSILE_SPEED,
  MISSILE_BLAST_RADIUS,
  MISSILE_BOSS_DAMAGE,
  PLANT_TRIGGER_RADIUS,
  PLANT_EMERGE_TIME,
  PLANT_OPEN_TIME,
  PLANT_RETREAT_TIME,
  PLANT_CHEW_TIME,
  PLANT_BREAKOUT_HITS,
  FRAGILE_BREAK_TIME,
  FRAGILE_RIPPLE_DELAY,
  FRAGILE_RESPAWN_TIME,
  feel,
} from './constants';
import { ENEMY_STATS, generateLevel, type Point, type EnemyDef, type PowerupDef } from './levelgen';
import { BOSS_HP, BOSS_NAMES, LEVELS } from './levels';
import { aim, clamp, fissure, makeBoss, updateBoss, type Boss, type HostileShot } from './boss';
import { titanFists } from './titan';

export interface Input {
  axis: -1 | 0 | 1;
  jump: boolean;
  held: boolean;
  dash: boolean;
  shoot: boolean;
  shootHeld: boolean;
  lamp: boolean;
}
export interface Progress {
  level: number;
  score: number;
  kills: number;
  lives: number;
  bonusLifeTicks: number;
  doubleJump: boolean;
}
export type Weapon = 'rifle' | 'flamethrower' | 'missile';
export type WeaponPickup = Exclude<Weapon, 'rifle'> | 'spread';

type Phase =
  { type: 'playing' | 'lost' | 'won' | 'cleared' } | { type: 'respawning' | 'clearing'; remaining: number };
type Sound =
  | 'jump'
  | 'dash'
  | 'dashReady'
  | 'shoot'
  | 'pistol'
  | 'flame'
  | 'missile'
  | 'explode'
  | 'chomp'
  | 'struggle'
  | 'plantBreak'
  | 'tileCrack'
  | 'tileBreak'
  | 'tileReform'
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
export interface Plant extends Point {
  state: 'burrowed' | 'emerging' | 'open' | 'eating' | 'retreating';
  timer: number;
  hp: number;
  flash: number;
  struggle: number;
  chewTimer: number;
  jiggle: number;
}
export interface Shot extends Point {
  originY: number;
  vx: number;
  vy: number;
  kind: 'bolt' | 'pistol' | 'flame' | 'missile' | HostileShot;
  life?: number;
  hit?: Set<object>;
}
export interface Explosion extends Point {
  radius: number;
  time: number;
  maxTime: number;
}
export interface FragileTile {
  x: number;
  y: number;
  group: number;
  state: 'intact' | 'cracking' | 'broken';
  delay: number;
  timer: number;
  sag: number;
}
export interface Debris extends Point {
  vx: number;
  vy: number;
  w: number;
  h: number;
  color: string;
  highlight: string;
  time: number;
  spin: number;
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
const startX = 92;
const drillRecovery = 1300;
const near = (a: Point, b: Point, w: number, h: number) => Math.abs(a.x - b.x) < w && Math.abs(a.y - b.y) < h;
const touches = (e: Enemy, target: Point, width: number, height: number) => {
  const radius = ENEMY_STATS[e.type].radius;
  return near(e, target, radius + width, radius + height);
};
const tick = (v: number) => Math.max(0, v - STEP);
const sign = (v: number) => (v < 0 ? -1 : 1);

function acceleration(vx: number, axis: number, onIce: boolean) {
  if (onIce) return axis ? 1420 : 860;
  if (!axis) return feel.brakePxPerSec2;
  return axis * vx < 0 ? feel.turnAccelPxPerSec2 : feel.runAccelPxPerSec2;
}

export function newRun(level = 0): Progress {
  return { level, score: 0, kills: 0, lives: MAX_LIVES, bonusLifeTicks: 0, doubleJump: level > 0 };
}

// One fixed simulation tick. Timers, physics, enemy patterns and animation all
// stop together when the scene is paused, including the death/clear sequences.
export class Run {
  readonly theme;
  private readonly bossType;
  private readonly surfaces = new Map<number, number[]>();
  private readonly fragileByX = new Map<number, FragileTile[]>();
  readonly player = {
    x: startX,
    y: 0,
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
    muzzleFlashMs: 0,
    spread: 0,
    weapon: 'rifle' as Weapon,
    flameFuel: 0,
    missiles: 0,
    shield: 0,
    chill: 0,
  };
  phase: Phase = { type: 'playing' };
  enemies: Enemy[];
  plants: Plant[];
  trappedBy: Plant | null = null;
  items: PowerupDef[];
  shots: Shot[] = [];
  explosions: Explosion[] = [];
  fragiles: FragileTile[] = [];
  debris: Debris[] = [];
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
  lamp = false;
  checkpoint = startX;
  private safe = startX;
  private dashHit = false;
  private queuedAction: { type: 'dash' | 'shoot'; untilMs: number } | null = null;
  private flameBossTick = 0;
  private armorHintShown = false;
  private prevStruggleAxis = 0;

  constructor(
    readonly progress: Progress,
    random = Math.random,
    readonly layout = generateLevel(progress.level, progress.doubleJump, random),
  ) {
    this.theme = LEVELS[progress.level];
    this.player.y = this.recoveryY(startX);
    this.bossType = this.theme.bossPool[Math.floor(random() * this.theme.bossPool.length)];
    for (const tile of this.layout.tiles) {
      if (tile.type === 'arena_wall' || tile.y > 12) continue;
      if (tile.type === 'fragile') {
        const ft: FragileTile = {
          x: tile.x,
          y: tile.y,
          group: tile.group ?? 0,
          state: 'intact',
          delay: 0,
          timer: 0,
          sag: 0,
        };
        this.fragiles.push(ft);
        const col = this.fragileByX.get(tile.x) ?? [];
        col.push(ft);
        this.fragileByX.set(tile.x, col);
        continue;
      }
      const floors = this.surfaces.get(tile.x) ?? [];
      floors.push(tile.y * TILE);
      this.surfaces.set(tile.x, floors);
    }
    this.enemies = this.layout.enemies.map((e) => ({
      ...e,
      home: { x: e.x, y: e.y },
      hp: ENEMY_STATS[e.type].hp,
      next: 950,
      flash: 0,
      dir: -1,
    }));
    this.plants = this.layout.plants.map((pl) => ({
      ...pl,
      state: 'burrowed',
      timer: 0,
      hp: 3,
      flash: 0,
      struggle: 0,
      chewTimer: 0,
      jiggle: 0,
    }));
    this.items = [...this.layout.powerups, ...this.layout.loot];
    this.player.airJump = progress.doubleJump;
  }

  // A standalone room occupies the arena screen with no approach or boss gate.
  get sectorWidth() {
    return this.layout.bossArenaX || GAME_W;
  }

  get lives() {
    return this.progress.lives + (this.progress.bonusLifeTicks > 0 ? 1 : 0);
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

  private syncWeapon() {
    const p = this.player;
    if (p.weapon === 'missile' && p.missiles <= 0) {
      p.weapon = p.spread > 0 ? 'rifle' : p.flameFuel > 0 ? 'flamethrower' : 'rifle';
    } else if (p.weapon === 'flamethrower' && p.flameFuel <= 0) {
      p.weapon = p.spread > 0 ? 'rifle' : p.missiles > 0 ? 'missile' : 'rifle';
    } else if (p.weapon === 'rifle' && p.spread <= 0) {
      if (p.missiles > 0) p.weapon = 'missile';
      else if (p.flameFuel > 0) p.weapon = 'flamethrower';
    }
  }

  private effects() {
    this.shake = tick(this.shake);
    this.flameBossTick = tick(this.flameBossTick);
    this.particles = this.particles.filter((p) => {
      p.x += p.vx * dt;
      p.vy += 540 * dt;
      p.y += p.vy * dt;
      return (p.time -= STEP) > 0;
    });
    this.debris = this.debris.filter((d) => {
      d.x += d.vx * dt;
      d.vy += 760 * dt;
      d.y += d.vy * dt;
      return (d.time -= STEP) > 0;
    });
    this.explosions = this.explosions.filter((e) => (e.time -= STEP) > 0);
    this.captions = this.captions.filter((c) => {
      c.y -= 38 * dt;
      return (c.time -= STEP) > 0;
    });
  }

  private groundAt(x: number) {
    return this.surfaces.get(Math.floor(x / TILE))?.includes(FLOOR);
  }

  private surfacesAt(tx: number) {
    const stat = this.surfaces.get(tx);
    const frags = this.fragileByX.get(tx);
    if (!frags) return stat;
    const out = stat ? [...stat] : [];
    for (const f of frags) if (f.state !== 'broken') out.push(f.y * TILE);
    return out.length ? out : undefined;
  }

  private fragileAt(px: number, floorY: number) {
    return this.fragileByX.get(Math.floor(px / TILE))?.find((f) => f.state !== 'broken' && f.y * TILE === floorY);
  }

  private fragileColors() {
    const palettes = [
      ['#5958a8', '#78fff8'],
      ['#a84636', '#ffd76b'],
      ['#3b89c9', '#d8ffff'],
      ['#2f804c', '#d2ff7a'],
      ['#955049', '#ffd575'],
    ];
    return palettes[this.progress.level] ?? palettes[0];
  }

  private triggerFragile(hit: FragileTile) {
    if (hit.state === 'broken') return;
    const [, glow] = this.fragileColors();
    if (hit.state === 'intact') {
      hit.state = 'cracking';
      hit.delay = 0;
      hit.timer = FRAGILE_BREAK_TIME;
      hit.sag = 140;
      this.sounds.push('tileCrack');
      this.burst({ x: (hit.x + 0.5) * TILE, y: hit.y * TILE + 8 }, glow, 4);
    } else if (hit.state === 'cracking' && hit.delay > 0) {
      hit.delay = 0;
      hit.sag = 140;
      this.sounds.push('tileCrack');
    }
    for (const other of this.fragiles) {
      if (other.group !== hit.group || other === hit || other.state === 'broken') continue;
      const waveDelay = Math.abs(other.x - hit.x) * FRAGILE_RIPPLE_DELAY;
      if (other.state === 'intact') {
        other.state = 'cracking';
        other.delay = waveDelay;
        other.timer = FRAGILE_BREAK_TIME;
      } else if (other.delay > waveDelay) {
        other.delay = waveDelay;
      }
    }
  }

  private shatterFragile(tile: FragileTile, kicked = false) {
    if (tile.state === 'broken') return;
    tile.state = 'broken';
    tile.delay = 0;
    tile.timer = FRAGILE_RESPAWN_TIME;
    tile.sag = 0;
    const [base, glow] = this.fragileColors();
    const cx = (tile.x + 0.5) * TILE;
    const cy = tile.y * TILE + 6;
    const offsets = [-11, -4, 4, 11];
    for (let i = 0; i < offsets.length; i++) {
      const dx = offsets[i];
      this.debris.push({
        x: cx + dx,
        y: cy + (i % 2) * 3,
        vx: dx * (kicked ? 8.5 : 5.2) + (i % 2 ? 16 : -16),
        vy: kicked ? 115 + i * 24 : -40 - (i % 2) * 35,
        w: i === 0 || i === 3 ? 7 : 8,
        h: i % 2 ? 7 : 5,
        color: base,
        highlight: glow,
        time: 620 + i * 65,
        spin: i % 2 ? 1 : -1,
      });
    }
    this.burst({ x: cx, y: cy }, glow, kicked ? 9 : 5);
    if (kicked) this.shake = Math.max(this.shake, 75);
    this.sounds.push('tileBreak');
  }

  private updateFragiles() {
    const [, glow] = this.fragileColors();
    let reformSounded = false;
    for (const tile of this.fragiles) {
      tile.sag = tick(tile.sag);
      if (tile.state === 'cracking') {
        if (tile.delay > 0) {
          tile.delay -= STEP;
          if (tile.delay <= 0) {
            tile.delay = 0;
            tile.sag = 95;
            this.sounds.push('tileCrack');
            this.burst({ x: (tile.x + 0.5) * TILE, y: tile.y * TILE + 10 }, glow, 3);
          }
        } else {
          tile.timer -= STEP;
          if (tile.timer < FRAGILE_BREAK_TIME * 0.55 && Math.floor(this.time / STEP) % 6 === 0) {
            this.particles.push({
              x: (tile.x + 0.25 + ((tile.x * 17 + this.time) % 50) / 100) * TILE,
              y: tile.y * TILE + 13,
              vx: 0,
              vy: 35,
              color: glow,
              time: 210,
            });
          }
          if (tile.timer <= 0) this.shatterFragile(tile, false);
        }
      } else if (tile.state === 'broken') {
        tile.timer -= STEP;
        if (tile.timer <= 0) {
          tile.state = 'intact';
          tile.timer = 0;
          const px = (tile.x + 0.5) * TILE;
          if (px >= this.camera - TILE && px <= this.camera + GAME_W + TILE) {
            this.burst({ x: px, y: tile.y * TILE + 6 }, glow, 4);
            if (!reformSounded) {
              this.sounds.push('tileReform');
              reformSounded = true;
            }
          }
        }
      }
    }
  }

  clearBufferedInput() {
    this.player.buffer = 0;
    this.queuedAction = null;
  }

  // Only a fresh press can replace the pending action. Auto-fire never queues a parting shot.
  private bufferAction(input: Input) {
    if (input.dash) this.queuedAction = { type: 'dash', untilMs: this.time + feel.dashBufferMs };
    else if (input.shoot) this.queuedAction = { type: 'shoot', untilMs: this.time + feel.fireBufferMs };
    else if (this.queuedAction && this.time > this.queuedAction.untilMs) this.queuedAction = null;
  }

  private jump() {
    const p = this.player;
    if (!p.grounded && !p.grace) {
      this.burst({ x: p.x, y: p.y + 16 }, '#42cdff');
      p.airJump = false;
    } else {
      for (const x of [p.x - 8, p.x + 8]) {
        const ft = this.fragileAt(x, p.y + halfHeight);
        if (ft && ft.state === 'cracking' && ft.delay <= 0 && ft.timer <= FRAGILE_BREAK_TIME * 0.55) {
          this.shatterFragile(ft, true);
        }
      }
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
    if (p.buffer && !p.dash) {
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
    if (p.cooldown < 1e-6) p.cooldown = 0;
    p.dashReadyMs = tick(p.dashReadyMs);
    if (input.axis && !p.dash) p.facing = input.axis;
    if (this.queuedAction?.type === 'dash' && !p.cooldown) {
      this.queuedAction = null;
      this.dashHit = false;
      p.dash = DASH_TIME;
      p.cooldown = DASH_COOLDOWN;
      p.dashReadyMs = 0;
      p.chill = 0;
      this.sounds.push('dash');
      this.burst(p, '#4effee', 6);
    } else if (recharging && !p.cooldown) {
      p.dashReadyMs = feel.dashReadyCueMs;
      this.sounds.push('dashReady');
    }
  }

  private tickPlayerTimers() {
    const p = this.player;
    const hadSpread = p.spread > 0;
    if (this.progress.bonusLifeTicks > 0) this.progress.bonusLifeTicks--;
    p.shield = tick(p.shield);
    p.chill = tick(p.chill);
    p.reload = tick(p.reload);
    p.muzzleFlashMs = tick(p.muzzleFlashMs);
    if (!this.lamp) p.spread = tick(p.spread);
    if (hadSpread && !p.spread && p.weapon === 'rifle') this.syncWeapon();
  }

  private move(input: Input) {
    const p = this.player;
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
        const floors = this.surfacesAt(Math.floor(x / TILE));
        const floor = floors?.find((y) => feet <= y && p.y + halfHeight >= y);
        if (floor === undefined) continue;
        if (p.vy > 435) this.burst({ x: p.x, y: floor - 2 }, '#958bd1', 4);
        const ft = this.fragileAt(x, floor);
        if (ft) this.triggerFragile(ft);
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

  private recoveryY(x: number) {
    return (x === startX ? this.layout.startFloor : FLOOR) - halfHeight;
  }

  private damage(source: 'ice' | 'pit' | 'hit' | 'plant' | 'chew') {
    const p = this.player;
    const unblockable = source === 'pit' || source === 'chew';
    if (this.phase.type !== 'playing' || (!unblockable && (p.shield || p.dash))) return;
    this.shake = 145;
    this.combo = this.chain = 0;
    this.burst(p, source === 'plant' || source === 'chew' ? '#8dff67' : '#ff6872');
    p.hp--;
    if (!p.hp || source === 'pit') this.clearBufferedInput();
    if (p.hp === 0) {
      if (this.trappedBy) {
        this.trappedBy.state = 'burrowed';
        this.trappedBy.timer = 900;
        this.trappedBy.struggle = 0;
        this.trappedBy = null;
      }
      this.sounds.push('death');
      if (this.progress.bonusLifeTicks > 0) this.progress.bonusLifeTicks = 0;
      else this.progress.lives--;
      this.phase = this.progress.lives === 0 ? { type: 'lost' } : { type: 'respawning', remaining: 900 };
      this.shots = [];
      this.icicles = nextWave();
      return;
    }
    this.sounds.push(
      source === 'ice' ? 'freeze' : source === 'plant' || source === 'chew' ? 'chomp' : 'playerHit',
    );
    if (source === 'ice') p.chill = 520;
    p.shield = 1000;
    if (source === 'pit') {
      p.x = this.safe;
      p.y = this.recoveryY(this.safe);
      p.vx = p.vy = p.dash = 0;
      p.grounded = true;
    }
  }

  private respawn() {
    const island = this.boss && this.theme.hazard === 'lava';
    this.trappedBy = null;
    for (const pl of this.plants) {
      if (pl.state === 'eating') {
        pl.state = 'burrowed';
        pl.timer = 900;
        pl.struggle = 0;
      }
    }
    for (const ft of this.fragiles) {
      ft.state = 'intact';
      ft.delay = 0;
      ft.timer = 0;
      ft.sag = 0;
    }
    Object.assign(this.player, {
      x: this.checkpoint,
      y: this.recoveryY(this.checkpoint) - (island ? 3 * TILE : 0),
      hp: MAX_HP,
      vx: 0,
      vy: 0,
      dash: 0,
      cooldown: 0,
      dashReadyMs: 0,
      buffer: 0,
      shield: 2100,
      muzzleFlashMs: 0,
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

  equip(pickup: WeaponPickup) {
    const p = this.player;
    if (pickup === 'spread') {
      p.spread = 8500;
      p.weapon = 'rifle';
    } else {
      if (pickup === 'flamethrower') p.flameFuel = FLAME_MAX_FUEL;
      else p.missiles = 1;
      p.weapon = pickup;
    }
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
      } else if (item.type === 'bonus_life') {
        this.progress.bonusLifeTicks = BONUS_LIFE_SECONDS * TICKS_PER_SECOND;
        this.caption(p, '+1 LIFE ' + BONUS_LIFE_SECONDS + 'S');
      } else if (item.type !== 'repair') {
        this.equip(item.type);
        if (item.type === 'spread') this.caption(p, 'TRIPLE SHOT');
        if (item.type === 'flamethrower') this.caption(p, 'FLAMETHROWER', '#ff9b4a');
        if (item.type === 'missile') this.caption(p, 'MISSILE X1', '#ff6d6a');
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

  private shoot(pos: Point, angle: number, speed: number, kind: Shot['kind'], life?: number) {
    const shot: Shot = {
      x: pos.x,
      y: pos.y,
      originY: pos.y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      kind,
    };
    if (life !== undefined) shot.life = life;
    if (kind === 'flame') shot.hit = new Set();
    this.shots.push(shot);
  }

  private fire() {
    const p = this.player;
    if (p.reload || p.dash) return;
    if (this.queuedAction?.type === 'shoot') this.queuedAction = null;
    const muzzle = { x: p.x + p.facing * 18, y: p.y - 2 };
    // Snap to the nearest visible target ahead. Elevated enemies still reward
    // jumping for a clear shot. Flying bosses get a wider aiming cone.
    const activePlants = this.plants
      .filter((pl) => pl.hp > 0 && (pl.state === 'emerging' || pl.state === 'open'))
      .map((pl) => ({ x: pl.x, y: FLOOR - 24 }));
    const candidates = this.boss ? [this.boss] : [...this.enemies, ...activePlants];
    const target = candidates
      .filter((e) => {
        const dx = (e.x - muzzle.x) * p.facing;
        const wideAim = this.boss || ('type' in e && e.type === 'sentry');
        return (
          dx > 0 &&
          dx < 510 &&
          e.x > this.camera &&
          e.x < this.camera + GAME_W &&
          Math.abs(e.y - muzzle.y) < (wideAim ? 154 + dx * 0.2 : 30 + dx * 0.218)
        );
      })
      .sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))[0];
    // Keep shots level with the exposed crown during a jump, even with aim assist.
    const point = target && this.boss?.type === 'titan'
      ? { x: target.x, y: clamp(muzzle.y, target.y - 40, target.y) }
      : target;
    const angle = point ? aim(muzzle, point) : p.facing === 1 ? 0 : Math.PI;

    if (this.lamp) {
      this.shoot(muzzle, angle, 470, 'pistol');
      p.reload = 310;
      this.sounds.push('pistol');
      return;
    }

    if (p.weapon === 'missile' && p.missiles > 0) {
      this.shoot(muzzle, angle, MISSILE_SPEED, 'missile', 2400);
      p.missiles = 0;
      p.reload = 260;
      p.muzzleFlashMs = 160;
      this.shake = 95;
      this.burst(muzzle, '#ffaa44', 6);
      this.sounds.push('missile');
      this.syncWeapon();
      return;
    }

    if (p.weapon === 'flamethrower' && p.flameFuel > 0) {
      // Keep the stream low enough to catch buried plants six tiles away.
      const wave = Math.sin(this.time * 0.045) * 0.07;
      this.shoot(muzzle, angle + wave, FLAME_SPEED, 'flame', FLAME_LIFE);
      p.flameFuel = Math.max(0, p.flameFuel - FLAME_COST);
      p.reload = FLAME_RATE;
      this.sounds.push('flame');
      if (p.flameFuel <= 0) this.syncWeapon();
      return;
    }

    for (const spread of p.spread ? [-0.18, 0, 0.18] : [0])
      this.shoot(muzzle, angle + spread, BULLET_SPEED, 'bolt');
    p.reload = FIRE_RATE;
    p.muzzleFlashMs = 40;
    this.sounds.push('shoot');
  }

  private hitEnemy(e: Enemy, dash: boolean, dmg = dash ? 2 : 1) {
    if (e.hp <= 0) return;
    e.hp = Math.max(0, e.hp - dmg);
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
    const points = ENEMY_STATS[e.type].points * this.combo;
    this.progress.score += points;
    this.progress.kills++;
    this.caption(e, '+' + points);
    if (dash) this.player.cooldown = this.player.dash;
  }

  private hitPlant(pl: Plant, dmg: number, dash: boolean) {
    if (pl.hp <= 0) return;
    pl.hp = Math.max(0, pl.hp - dmg);
    pl.flash = 85;
    pl.jiggle = 120;
    const pos = { x: pl.x, y: FLOOR - 24 };
    if (pl.hp > 0) {
      this.burst(pos, '#7dff6b', 5);
      this.sounds.push('hit');
      return;
    }
    if (this.trappedBy === pl) this.trappedBy = null;
    this.sounds.push('enemyDie');
    this.burst(pos, '#6cff6e', 14);
    this.burst(pos, '#ee5ad2', 7);
    this.combo = Math.min(5, this.combo + 1);
    this.chain = 2400;
    const points = 200 * this.combo;
    this.progress.score += points;
    this.progress.kills++;
    this.caption(pos, '+' + points, '#8eff7a');
    if (dash) this.player.cooldown = this.player.dash;
  }

  private hitBoss(b: Boss, impact: Shot | Run['player'], damage: number, flash: number) {
    // Both ends of the shot must clear the plates. Spread and rising flames
    // can't sneak up under the crown, even if the marine jumps after firing.
    const originY = 'originY' in impact ? impact.originY : impact.y;
    if (b.type === 'titan' && Math.max(impact.y, originY) > b.y - 12) {
      this.burst(impact, '#99caff', 5);
      if (!this.armorHintShown) {
        this.armorHintShown = true;
        this.caption({ x: b.arena + 380, y: 186 }, 'JUMP AND FIRE AT THE CROWN', '#86ffef');
      }
      return false;
    }

    const before = b.hp;
    b.hp = Math.max(0, b.hp - damage);
    b.flash = flash;
    if (b.type === 'overlord' && 'kind' in impact && before > BOSS_HP.overlord / 2 && b.hp <= BOSS_HP.overlord / 2)
      this.caption(this.player, 'JUMP AND FIRE', '#8ef8ff');
    this.sounds.push('bossHit');
    return true;
  }

  private explode(pos: Shot) {
    this.explosions.push({ x: pos.x, y: pos.y, radius: MISSILE_BLAST_RADIUS, time: 300, maxTime: 300 });
    this.shake = 220;
    this.burst(pos, '#ff6834', 22);
    this.burst(pos, '#ffe364', 10);
    this.sounds.push('explode');

    const b = this.boss;
    if (b) {
      for (const w of b.walls) {
        if (w.hp > 0 && Math.abs(w.x - pos.x) <= MISSILE_BLAST_RADIUS + 18) {
          w.hp = 0;
          this.burst({ x: w.x, y: FLOOR - 48 }, '#63eeff', 10);
        }
      }
      if (b.hp > 0 && Math.hypot(b.x - pos.x, b.y - pos.y) <= MISSILE_BLAST_RADIUS + Math.max(b.rx, b.ry))
        this.hitBoss(b, pos, MISSILE_BOSS_DAMAGE, 140);
    }

    for (const e of this.enemies) {
      const reach = MISSILE_BLAST_RADIUS + ENEMY_STATS[e.type].radius + 1;
      if (e.hp > 0 && Math.hypot(e.x - pos.x, e.y - pos.y) <= reach) {
        this.hitEnemy(e, false, MISSILE_BOSS_DAMAGE);
      }
    }
    for (const pl of this.plants) {
      const center = { x: pl.x, y: FLOOR - 22 };
      if (pl.hp > 0 && Math.hypot(center.x - pos.x, center.y - pos.y) <= MISSILE_BLAST_RADIUS + 18) {
        this.hitPlant(pl, 99, false);
      }
    }
  }

  private handleTrapped(input: Input) {
    const plant = this.trappedBy!;
    const p = this.player;
    p.x = plant.x;
    p.y = FLOOR - 26;
    p.vx = 0;
    p.vy = 0;
    p.dash = 0;
    p.grounded = false;

    let gain = 0;
    if (input.jump) gain += 1;
    if (input.dash) gain += 2;
    if (input.shoot) gain += 1;
    if (input.axis !== 0 && input.axis !== this.prevStruggleAxis) {
      gain += 1;
      this.prevStruggleAxis = input.axis;
    }

    if (gain > 0) {
      plant.struggle += gain;
      plant.jiggle = 160;
      plant.flash = 90;
      this.shake = 75;
      this.burst({ x: plant.x, y: FLOOR - 26 }, '#7aff68', 6);
      this.sounds.push('struggle');
    }

    if (plant.struggle >= PLANT_BREAKOUT_HITS) {
      this.trappedBy = null;
      this.clearBufferedInput();
      this.hitPlant(plant, 99, false);
      p.vy = -420;
      p.grounded = false;
      p.airJump = this.progress.doubleJump;
      p.shield = 1200;
      p.reload = 180;
      this.shake = 180;
      this.sounds.push('plantBreak');
      this.caption(p, 'FREE!', '#75ffeb');
      return;
    }

    plant.chewTimer -= STEP;
    if (plant.chewTimer <= 0) {
      plant.chewTimer = PLANT_CHEW_TIME;
      plant.jiggle = 200;
      this.damage('chew');
    }
  }

  private updatePlants() {
    const p = this.player;
    for (const pl of this.plants) {
      if (pl.hp <= 0) continue;
      pl.flash = tick(pl.flash);
      pl.jiggle = tick(pl.jiggle);
      const inRange = Math.hypot(p.x - pl.x, p.y - pl.y) <= PLANT_TRIGGER_RADIUS;

      if (pl.state === 'burrowed') {
        if (pl.timer > 0) {
          pl.timer = tick(pl.timer);
          continue;
        }
        if (!this.trappedBy && inRange) {
          pl.state = 'emerging';
          pl.timer = PLANT_EMERGE_TIME;
          this.burst({ x: pl.x, y: FLOOR - 4 }, '#74df65', 6);
        }
      } else if (pl.state === 'emerging') {
        if (!inRange) {
          // Reverse from the current height without popping fully open.
          pl.state = 'retreating';
          pl.timer = PLANT_RETREAT_TIME * (1 - pl.timer / PLANT_EMERGE_TIME);
          continue;
        }
        pl.timer -= STEP;
        if (pl.timer <= 0) {
          pl.state = 'open';
          pl.timer = PLANT_OPEN_TIME;
          this.burst({ x: pl.x, y: FLOOR - 20 }, '#ee5ad2', 7);
          this.sounds.push('chomp');
        }
      } else if (pl.state === 'open') {
        pl.timer -= STEP;
        if (!this.trappedBy && near({ x: pl.x, y: FLOOR - 24 }, p, 24, 30)) {
          if (p.dash) {
            this.hitPlant(pl, 3, true);
            continue;
          }
          if (!p.shield) {
            pl.state = 'eating';
            pl.struggle = 0;
            pl.chewTimer = PLANT_CHEW_TIME;
            pl.jiggle = 200;
            this.trappedBy = pl;
            this.prevStruggleAxis = inputAxisOrZero(p.facing);
            p.x = pl.x;
            p.y = FLOOR - 26;
            p.vx = 0;
            p.vy = 0;
            p.grounded = false;
            this.damage('plant');
            if (this.phase.type === 'playing') this.caption({ x: pl.x, y: FLOOR - 46 }, 'BREAK FREE!', '#ffdf77');
            continue;
          }
        }
        if (!inRange || pl.timer <= 0) {
          pl.state = 'retreating';
          pl.timer = PLANT_RETREAT_TIME;
        }
      } else if (pl.state === 'retreating') {
        pl.timer -= STEP;
        if (pl.timer <= 0) {
          pl.state = 'burrowed';
          pl.timer = 900;
        }
      }
    }
  }

  private enemyVolley(e: Enemy) {
    this.sounds.push('bossShoot');
    const angle = aim(e, this.player);
    if (e.type === 'driller') {
      this.shoot(e, 0, 295, 'fire');
      this.shoot(e, Math.PI, 295, 'fire');
      e.next = drillRecovery + 500;
    } else if (e.type === 'sentry') {
      for (const spread of [-0.34, 0, 0.34]) this.shoot(e, angle + spread, 215, 'plasma');
      e.next = 1200;
    } else {
      this.shoot(e, angle, e.type === 'drone' ? 163 : 197, 'plasma');
      e.next = (e.type === 'drone' ? 2350 : 1800) * this.theme.enemyShootMult;
    }
  }

  private updateEnemies() {
    const p = this.player;
    for (const e of this.enemies) {
      if (e.x < this.camera - 56 || e.x > this.camera + GAME_W + 56) continue;
      e.flash = tick(e.flash);
      if (e.type === 'grunt') {
        e.x += e.dir * ENEMY_SPEED * this.theme.enemySpeedMult * dt;
        if (Math.abs(e.x - e.home.x) >= e.patrol) e.dir = sign(e.home.x - e.x);
      } else if (e.type === 'driller' && e.next > drillRecovery) {
        e.next -= STEP;
        e.x = clamp(e.x + e.dir * 440 * dt, e.home.x - e.patrol, e.home.x + e.patrol);
      } else {
        e.dir = sign(p.x - e.x);
        if (e.type === 'driller') e.x += clamp(e.home.x - e.x, -155 * dt, 155 * dt);
        if (e.type === 'drone' || e.type === 'sentry') {
          e.x = e.home.x + e.patrol * Math.sin(this.time * 0.0017 + e.home.x);
          e.y = e.home.y + Math.sin(this.time * 0.003 + e.home.x) * 30;
        }
        if (Math.abs(p.x - e.x) < 370 && e.x >= this.camera && e.x <= this.camera + GAME_W) {
          e.next -= STEP;
          if (e.next <= 0) this.enemyVolley(e);
        } else e.next = Math.max(540, e.next);
      }
      if (touches(e, p, 8, 13)) {
        if (!p.dash) this.damage('hit');
        else if (!this.dashHit) {
          this.hitEnemy(e, true);
          if (e.hp > 0) this.dashHit = true;
        }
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
        .filter((x) => x < this.sectorWidth)
        .map((x) => {
          const floors = this.surfacesAt(Math.floor(x / TILE));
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
        if (target.y <= FLOOR) {
          this.burst(target, '#80eaff');
          const ft = this.fragileAt(target.x, target.y);
          if (ft) this.triggerFragile(ft);
        }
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
    if (s.kind === 'flame') {
      s.life = (s.life ?? 0) - STEP;
      if (s.life <= 0) return false;
      s.vx *= FLAME_DRAG;
      s.vy = s.vy * FLAME_DRAG - 60 * dt;
    } else if (s.kind === 'missile') {
      s.life = (s.life ?? 0) - STEP;
      if (s.life <= 0) return false;
      s.vx *= 1.018;
      s.vy *= 1.018;
      if (Math.floor(this.time / STEP) % 2 === 0) {
        this.particles.push({
          x: s.x - sign(s.vx) * 8,
          y: s.y,
          vx: -s.vx * 0.1,
          vy: -25,
          color: '#ffaa44',
          time: 140,
        });
      }
    }
    s.x += s.vx * dt;
    s.y += s.vy * dt;

    const b = this.boss;
    const outOfBounds = s.x < this.camera - 24 || s.x > this.camera + GAME_W + 24 || s.y < 0;
    if (outOfBounds) return false;

    if (s.kind === 'missile') {
      const hitWall = b?.walls.some((w) => w.hp > 0 && Math.abs(s.x - w.x) < 20 && s.y > FLOOR - 96);
      const hitArenaWall = s.x >= this.layout.bossArenaX + GAME_W - TILE - 8;
      const hitFloor = s.y >= FLOOR - 4;
      const hitBoss = b && b.hp > 0 && near(b, s, b.rx + 10, b.ry + 8);
      const hitEnemy = this.enemies.some((e) => e.hp > 0 && touches(e, s, 9, 7));
      const hitPlant = this.plants.some(
        (pl) =>
          pl.hp > 0 &&
          (pl.state === 'emerging' || pl.state === 'open') &&
          near({ x: pl.x, y: FLOOR - 24 }, s, 24, 28),
      );
      if (hitWall || hitArenaWall || hitFloor || hitBoss || hitEnemy || hitPlant) {
        this.explode(s);
        return false;
      }
      return true;
    }

    if (s.y > FLOOR) return false;

    const wall = b?.walls.find((w) => w.hp > 0 && Math.abs(s.x - w.x) < 18 && s.y > FLOOR - 96);
    if (wall) {
      this.burst(s, '#63eeff', wall.hp === 1 ? 12 : 4);
      wall.hp--;
      return false;
    }

    if (s.kind !== 'bolt' && s.kind !== 'pistol' && s.kind !== 'flame') {
      if (b?.hp === 0 || !near(s, this.player, 14, 19)) return true;
      this.damage(s.kind === 'ice' ? 'ice' : 'hit');
      return false;
    }

    if (s.kind === 'flame') {
      const weakToFire = b
        ? b.type === 'overlord' || b.type === 'maw'
        : this.theme.hazard === 'icicles' || this.theme.hazard === 'plants';
      const damage = weakToFire ? 2 : 1;
      if (b && b.hp > 0 && near(b, s, b.rx + 12, b.ry + 8)) {
        if (!this.flameBossTick && this.hitBoss(b, s, damage, 55)) this.flameBossTick = 110;
        this.burst(s, '#ff9138', 3);
        return false;
      }
      for (const e of this.enemies) {
        if (e.hp > 0 && !s.hit!.has(e) && touches(e, s, 11, 9)) {
          s.hit!.add(e);
          this.hitEnemy(e, false, damage);
        }
      }
      for (const pl of this.plants) {
        if (pl.hp <= 0 || s.hit!.has(pl)) continue;
        const center = pl.state === 'burrowed' ? { x: pl.x, y: FLOOR - 8 } : { x: pl.x, y: FLOOR - 24 };
        if (near(center, s, 26, 28)) {
          s.hit!.add(pl);
          if (pl.state === 'burrowed') {
            pl.state = 'emerging';
            pl.timer = PLANT_EMERGE_TIME;
          }
          this.hitPlant(pl, damage, false);
        }
      }
      return true;
    }

    if (b && b.hp > 0 && near(b, s, b.rx + 6, b.ry + 3)) {
      if (this.hitBoss(b, s, 1, 45)) this.burst(s, '#ff8251', 4);
      return false;
    }
    const enemy = this.enemies.find((e) => e.hp > 0 && touches(e, s, 5, 2));
    if (enemy) {
      this.hitEnemy(enemy, false);
      return false;
    }
    const plant = this.plants.find(
      (pl) =>
        pl.hp > 0 &&
        (pl.state === 'emerging' || pl.state === 'open') &&
        near({ x: pl.x, y: FLOOR - 24 }, s, 22, 26),
    );
    if (!plant) return true;
    this.hitPlant(plant, 1, false);
    return false;
  }

  private followPlayer() {
    const end = this.layout.bossArenaX;
    if (!end) return;
    const toGate = end + feel.arenaEntryPx - this.player.x;
    if (toGate <= 0) return this.enterArena();
    // Close the distance to the arena in step with the player, even during a dash.
    const left = Math.max(0, end - toGate * feel.arenaPanRatio);
    this.camera = clamp(this.camera + (this.player.x - 264 - this.camera) * 0.125, left, end);
  }

  practiceBoss(type = this.bossType) {
    this.player.x = this.layout.bossArenaX + 110;
    this.land(FLOOR, false);
    return this.enterArena(type);
  }

  private enterArena(type = this.bossType) {
    const arena = this.layout.bossArenaX;
    this.checkpoint = arena + 110;
    this.boss = makeBoss(type, arena);
    this.camera = arena;
    this.enemies = [];
    this.plants = [];
    this.trappedBy = null;
    this.shots = [];
    this.icicles = nextWave();
    this.items = [];
    this.caption({ x: arena + 380, y: 146 }, BOSS_NAMES[type], '#ff8e81');
    this.sounds.push('lavaWarn');
    return this.boss;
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
        if (b.type === 'titan') {
          for (const hand of titanFists(b)) {
            if (b.strike.type === 'fissure' || hand.phase === 'smash')
              this.burst({ x: hand.x, y: FLOOR - 4 }, hand.phase === 'smash' ? '#ff703e' : '#65ffef', 14);
          }
        } else this.burst(b, b.type === 'maw' ? '#84ff6a' : '#ffab53', 14);
      },
    );
    if (fired) this.sounds.push('bossShoot');
    if (
      b.strike.type === 'swing' &&
      titanFists(b).some((hand) => hand.phase === 'smash' && near(p, hand, 28 + 8, 28 + halfHeight))
    ) this.damage('hit');
    if (b.strike.type === 'blast' && Math.abs(p.x - b.strike.x) < 46) this.damage('hit');
    if (
      b.strike.type === 'fissure' &&
      Math.abs(p.x - b.strike.x) < fissure.halfWidth + 8 &&
      p.y + halfHeight > FLOOR - fissure.height
    ) this.damage('hit');
    if (near(b, p, b.rx + 7, b.ry + 12)) {
      if (p.dash && !this.dashHit) {
        if (this.hitBoss(b, p, 3, 115)) this.burst(p, '#6affdf');
        this.dashHit = true;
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
    if (input.lamp && this.theme.hazard === 'darkness') this.lamp = !this.lamp;
    this.tickPlayerTimers();
    this.updateFragiles();
    if (this.trappedBy) {
      this.player.cooldown = tick(this.player.cooldown);
      this.player.dashReadyMs = tick(this.player.dashReadyMs);
      this.handleTrapped(input);
    } else {
      this.bufferAction(input);
      this.move(input);
    }
    if (this.phase.type !== 'playing') return;
    if (!this.boss) this.followPlayer();
    if (!this.trappedBy) this.items = this.items.filter((item) => !this.collect(item));
    if (this.boss) this.battle(this.boss);
    else {
      this.updateEnemies();
      if (this.theme.hazard === 'plants' && this.phase.type === 'playing') this.updatePlants();
      if (this.theme.hazard === 'icicles' && this.phase.type === 'playing') this.updateIcicles();
    }
    if (this.phase.type !== 'playing') return;
    if (!this.trappedBy && (input.shoot || input.shootHeld || this.queuedAction?.type === 'shoot')) this.fire();
    const remaining = this.shots.filter((s) => this.phase.type === 'playing' && this.resolveShot(s));
    if (this.phase.type !== 'playing') return;
    this.shots = remaining;
    this.enemies = this.enemies.filter((e) => e.hp > 0);
    this.plants = this.plants.filter((pl) => pl.hp > 0);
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

function inputAxisOrZero(facing: number) {
  return facing === 1 || facing === -1 ? facing : 0;
}
