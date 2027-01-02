import { describe, expect, it } from 'vitest';
import {
  DASH_COOLDOWN,
  FLAME_COST,
  FLAME_LIFE,
  FLAME_MAX_FUEL,
  FLOOR,
  FRAGILE_BREAK_TIME,
  FRAGILE_RESPAWN_TIME,
  GAME_H,
  GAME_W,
  JUMP_VEL,
  MAX_HP,
  MAX_LIVES,
  MISSILE_BOSS_DAMAGE,
  PLANT_EMERGE_TIME,
  PLANT_RETREAT_TIME,
  PLANT_TRIGGER_RADIUS,
  PLAYER_SPEED,
  STEP,
  TICKS_PER_SECOND,
  TILE,
  feel,
} from '../constants';
import { BOSS_HP, LEVELS, type BossType } from '../levels';
import { mineDarkness } from '../levelgen';
import { randomSequence } from '../pixels';
import { Run, newRun, type Input } from '../run';
import { movementAxis } from '../touch';

const idle: Input = { axis: 0, held: false, jump: false, shoot: false, shootHeld: false, dash: false, lamp: false };
function advance(run: Run, frames: number, input: Partial<Input> = {}) {
  for (let i = 0; i < frames; i++) run.step({ ...idle, ...input });
}
const fresh = (level = 0) => new Run(newRun(level), randomSequence(93));

function fireOneFlame(run: Run) {
  run.equip('flamethrower');
  advance(run, 1, { shoot: true });
  advance(run, Math.ceil(FLAME_LIFE / STEP));
}

describe('movement', () => {
  it('uses the newest held direction and falls back on release, including mixed controls', () => {
    expect(movementAxis(['right', 'left', 'shoot', 'right'])).toBe(1);
    expect(movementAxis(['right', 'left', 'shoot'])).toBe(-1);
    expect(movementAxis(['right', 'shoot'])).toBe(1);
    expect(movementAxis(['shoot'])).toBe(0);
  });

  it('turns within two ticks and brakes within three, but still slides on ice', () => {
    const run = fresh(),
      ice = fresh(2);
    for (const r of [run, ice]) {
      advance(r, 12, { axis: 1 });
      expect(r.player.vx).toBe(PLAYER_SPEED);
      advance(r, 2, { axis: -1 });
    }
    expect(run.player.vx).toBeLessThan(0);
    expect(ice.player.vx).toBeGreaterThan(0);
    for (const r of [run, ice]) {
      advance(r, 12, { axis: 1 });
      advance(r, 3);
    }
    expect(run.player.vx).toBe(0);
    expect(ice.player.vx).toBeGreaterThan(0);
  });

  it('starts on solid ground with a bounded camera and no incoming damage', () => {
    for (const index of LEVELS.keys()) {
      const run = fresh(index);
      advance(run, 240, { axis: -1 });
      expect(run.camera).toBe(0);
      expect(run.player.x).toBeGreaterThan(0);
      expect(run.player.hp).toBe(MAX_HP);
      expect(run.player.grounded).toBe(true);
    }
  });

  it('offers a shorter tap, a full jump to the high route, and one jump per press', () => {
    const tap = fresh(),
      hold = fresh();
    for (const run of [tap, hold]) {
      advance(run, 24, { axis: 1 });
      advance(run, 1, { axis: 1, jump: true });
      advance(run, 35, { axis: 1, held: run === hold });
    }
    expect(tap.player.y).toBe(FLOOR - 18);
    expect(hold.player.y).toBe(FLOOR - 3 * TILE - 18);
    expect(hold.player.spread).toBeGreaterThan(0);
    advance(hold, 15, { held: true });
    expect(hold.player.grounded).toBe(true);
  });

  it('buffers a jump just before landing and allows a late jump off an edge', () => {
    const run = fresh();
    run.enemies = [];
    for (let f = 0; f < 140 && run.player.grounded; f++) advance(run, 1, { axis: 1 });
    expect(run.player.grounded).toBe(false);
    advance(run, 3, { axis: 1 });
    advance(run, 1, { axis: 1, jump: true });
    expect(run.player.vy).toBeLessThan(0);
    advance(run, 47, { axis: 1, held: true });
    advance(run, 1, { jump: true, held: true });
    advance(run, 6, { held: true });
    expect(run.player.vy).toBeLessThan(0);
  });

  it('grants a midair jump on pickup, then requires landing to replenish it', () => {
    const run = fresh();
    run.player.x = run.layout.powerups[0].x;
    advance(run, 1);
    expect(run.progress.doubleJump).toBe(true);
    advance(run, 1, { jump: true });
    advance(run, 18);
    advance(run, 1, { jump: true });
    expect(run.player.vy).toBeLessThan(-500);
    advance(run, 12);
    advance(run, 1, { jump: true });
    expect(run.player.vy).toBeGreaterThan(-350);
    advance(run, 45);
    expect(run.player.airJump).toBe(true);
  });

  it('can cross every generated gap with a running jump and no upgrades', () => {
    for (const level of LEVELS.keys())
      for (let seed = 0; seed < 12; seed++) {
        const run = new Run({ ...newRun(level), doubleJump: false }, randomSequence(seed));
        run.enemies = [];
        run.plants = [];
        run.items = [];
        const ground = new Set(run.layout.tiles.filter((t) => t.type === 'ground').map((t) => t.x));
        for (let frame = 0; frame < 1600 && !run.boss; frame++) {
          const jump = run.player.grounded && !ground.has(Math.floor((run.player.x + 48) / TILE));
          advance(run, 1, { jump, held: true, axis: 1 });
        }
        expect(run.boss).not.toBeNull();
        expect(run.player.hp).toBe(MAX_HP);
      }
  });
});

describe('input timing', () => {
  it.each([[5, true], [6, false]] as const)('checks coyote time %i ticks past the ledge', (ticks, allowed) => {
    const run = fresh();
    run.enemies = [];
    for (let i = 0; i < 140 && run.player.grounded; i++) advance(run, 1, { axis: 1 });
    expect(run.player.grounded).toBe(false);
    advance(run, ticks - 1, { axis: 1 });
    advance(run, 1, { jump: true, axis: 1 });
    expect(run.sounds.includes('jump')).toBe(allowed);
  });

  it.each([
    { height: 50, ticks: 8, held: true, vy: JUMP_VEL },
    { height: 50, ticks: 8, held: false, vy: feel.shortHopVelocityPxPerSec },
    { height: 58, ticks: 9, held: true, vy: 0 },
  ])('checks the jump buffer on landing after $ticks ticks, held=$held', ({ height, ticks, held, vy }) => {
    const run = fresh();
    Object.assign(run.player, { y: FLOOR - 18 - height, vy: 300, grounded: false, grace: 0 });
    advance(run, 1, { jump: true, held });
    advance(run, ticks - 1, { held });
    expect(run.player.y).toBe(FLOOR - 18);
    expect(run.player.vy).toBe(vy);
    expect(run.sounds).toEqual(vy ? ['jump'] : []);
    expect(run.player.buffer).toBe(0);
    advance(run, 60, { held });
    expect(run.player.grounded).toBe(true);
  });

  it.each([
    ['dash', 'cooldown', 6, true],
    ['dash', 'cooldown', 7, false],
    ['shoot', 'reload', 5, true],
    ['shoot', 'reload', 6, false],
  ] as const)('checks a released %s tap with %s ending %i ticks later', (action, timer, ticks, accepted) => {
    const run = fresh();
    run.enemies = [];
    run.player[timer] = (ticks + 0.5) * STEP;
    advance(run, 1, { [action]: true });
    expect(run.sounds).not.toContain(action);
    advance(run, ticks);
    expect(run.sounds.includes(action)).toBe(accepted);
    for (let i = 0; i < 65; i++) {
      advance(run, 1);
      expect(run.sounds).not.toContain(action);
    }
  });

  it('chains a dash on a kill refund and skips the ready cue when already dashing again', () => {
    const run = fresh();
    run.player.x = run.enemies[0].x - 75;
    advance(run, 1, { dash: true });
    advance(run, 4);
    expect(run.progress.kills).toBe(1);
    advance(run, 1, { dash: true });
    advance(run, 4);
    expect(run.sounds).toEqual(['dash']);
    expect(run.player.cooldown).toBe(DASH_COOLDOWN);
    advance(run, 60);
    expect(run.sounds).toContain('dashReady');
    advance(run, 1);
    expect(run.sounds).not.toContain('dashReady');
  });

  it('honors the newest combat tap and never adds a shot after releasing auto-fire', () => {
    const run = fresh();
    run.enemies = [];
    advance(run, 1, { dash: true });
    run.player.cooldown = run.player.dash;
    advance(run, 4);
    advance(run, 1, { dash: true });
    advance(run, 1, { shoot: true });
    advance(run, 3);
    expect(run.sounds).toEqual(['dashReady', 'shoot']);
    expect(run.player.muzzleFlashMs).toBeGreaterThan(0);
    const ticksUntilReady = Math.ceil(run.player.reload / STEP);
    advance(run, ticksUntilReady - 1, { shootHeld: true });
    expect(run.player.muzzleFlashMs).toBe(0);
    advance(run, 2);
    expect(run.player.reload).toBe(0);
    expect(run.shots).toHaveLength(1);
  });

  it.each(['pause', 'pit', 'death'])('drops outstanding jump and dash presses on %s', (reason) => {
    const run = fresh();
    Object.assign(run.player, { grounded: false, grace: 0, cooldown: 70, y: FLOOR - 24, vy: 100 });
    advance(run, 1, { jump: true, dash: true });
    expect(run.player.buffer).toBeGreaterThan(0);
    if (reason === 'pause') run.clearBufferedInput();
    else {
      if (reason === 'death') run.player.hp = 1;
      run.player.y = GAME_H + 20;
      advance(run, 1);
      expect(run.phase.type).toBe(reason === 'pit' ? 'playing' : 'respawning');
    }
    expect(run.player.buffer).toBe(0);
    advance(run, reason === 'death' ? 60 : 6);
    expect(run.player).toMatchObject({ grounded: true, dash: 0, cooldown: 0 });
  });
});

describe('combat and recovery', () => {
  function collectHeart(run: Run) {
    run.items = [{ type: 'bonus_life', x: run.player.x, y: run.player.y }];
    advance(run, 1);
    expect(run.items).toHaveLength(0);
    expect(run.lives).toBe(run.progress.lives + 1);
  }

  it('expires only the extra life after ten seconds of play, even across sectors', () => {
    const run = fresh();
    collectHeart(run);
    advance(run, 2 * TICKS_PER_SECOND);
    const next = new Run({ ...run.progress, level: 1 }, randomSequence(93));
    advance(next, 8 * TICKS_PER_SECOND - 1);
    expect(next.lives).toBe(MAX_LIVES + 1);
    advance(next, 1);
    expect(next.lives).toBe(MAX_LIVES);
    expect(next.player.hp).toBe(MAX_HP);
  });

  it('spends a bonus life only on death and preserves the last regular life', () => {
    const run = fresh();
    run.progress.lives = 1;
    collectHeart(run);
    run.player.hp = 2;
    run.player.y = GAME_H + 20;
    advance(run, 1);
    expect(run.player.hp).toBe(1);
    expect(run.lives).toBe(2);

    run.player.y = GAME_H + 20;
    advance(run, 1);
    expect(run.phase.type).toBe('respawning');
    expect(run.progress).toMatchObject({ lives: 1, bonusLifeTicks: 0 });
    advance(run, 600);
    expect(run.phase.type).toBe('playing');
    expect(run.lives).toBe(1);
    expect(run.player.hp).toBe(MAX_HP);
  });

  it('charges through an enemy, cancels its damage, and refunds the cooldown', () => {
    const run = fresh();
    run.player.x = run.enemies.find((e) => e.type === 'grunt')!.x - 75;
    advance(run, 1, { dash: true });
    advance(run, 12);
    expect(run.player.hp).toBe(MAX_HP);
    expect(run.player.cooldown).toBe(0);
    expect(run.progress.kills).toBe(1);
    expect(run.progress.score).toBe(100);
  });

  it('removes spent projectiles, expires triple shot and resets the combo', () => {
    const run = fresh();
    run.player.spread = 800;
    advance(run, 1, { shoot: true });
    expect(run.shots).toHaveLength(3);
    advance(run, 36);
    expect(run.combo).toBe(1);
    advance(run, 170);
    expect(run.combo).toBe(0);
    expect(run.player.spread).toBe(0);
    expect(run.shots).toHaveLength(0);
  });

  it('returns falls to solid ground and ends on the third death', () => {
    const run = fresh();
    run.enemies = [];
    for (let life = MAX_LIVES; life > 0; life--) {
      for (let hit = 1; hit <= MAX_HP; hit++) {
        for (let f = 0; f < 210 && run.player.hp === MAX_HP - hit + 1; f++) advance(run, 1, { axis: 1 });
        expect(run.player.hp).toBe(MAX_HP - hit);
        if (hit < MAX_HP) {
          const tile = Math.floor(run.player.x / TILE);
          expect(run.layout.tiles.some((t) => t.x === tile && t.type === 'ground')).toBe(true);
          advance(run, 24);
          expect(run.player.grounded).toBe(true);
        }
      }
      expect(run.progress.lives).toBe(life - 1);
      if (life > 1) {
        expect(run.phase.type).toBe('respawning');
        advance(run, 58);
        expect(run.player.hp).toBe(MAX_HP);
      }
    }
    expect(run.phase.type).toBe('lost');
    const end = run.time;
    advance(run, 300, { shoot: true });
    expect(run.time).toBe(end);
  });
});

describe('Ice Citadel icicles', () => {
  function exposed() {
    const run = fresh(2);
    run.enemies = [];
    run.items = [];
    run.player.x = 6 * TILE;
    return run;
  }

  function waitForWave(run: Run, type: Run['icicles']['type']) {
    for (let i = 0; i < 180 && run.icicles.type !== type; i++) advance(run, 1);
    expect(run.icicles.type).toBe(type);
  }

  it('warns before falling, hits once and temporarily slows movement', () => {
    const run = exposed();
    waitForWave(run, 'warning');
    waitForWave(run, 'falling');
    expect(run.player.hp).toBe(MAX_HP);
    for (let i = 0; i < 60 && !run.player.chill; i++) advance(run, 1);
    expect(run.sounds).toContain('freeze');
    expect(run.player.hp).toBe(MAX_HP - 1);
    advance(run, 15, { axis: 1 });
    expect(run.player.vx).toBeGreaterThan(0);
    expect(run.player.vx).toBeLessThan(PLAYER_SPEED);
    advance(run, 25, { axis: 1 });
    expect(run.player.chill).toBe(0);
    expect(run.player.vx).toBe(PLAYER_SPEED);
    expect(run.player.hp).toBe(MAX_HP - 1);
    expect(run.icicles.type).toBe('waiting');
  });

  it('lets the player leave a warned spot and take cover under a platform on the next wave', () => {
    const run = exposed();
    waitForWave(run, 'warning');
    const x = run.player.x;
    advance(run, 20, { axis: 1 });
    expect(run.player.x).toBeGreaterThan(x + TILE);
    expect(run.icicles).toMatchObject({
      type: 'warning',
      targets: expect.arrayContaining([{ x, y: FLOOR }]),
    });
    waitForWave(run, 'waiting');
    waitForWave(run, 'warning');
    expect(run.icicles).toMatchObject({
      targets: expect.arrayContaining([{ x: run.player.x, y: 9 * TILE }]),
    });
    waitForWave(run, 'waiting');
    expect(run.player.hp).toBe(MAX_HP);
    expect(run.player.chill).toBe(0);
  });

  it.each(['shield', 'dash'] as const)('respects %s protection on contact', (protection) => {
    const run = exposed();
    run.icicles = { type: 'falling', y: FLOOR - 60, vy: 800, targets: [{ x: run.player.x, y: FLOOR }] };
    if (protection === 'shield') run.player.shield = 1000;
    advance(run, 1, { dash: protection === 'dash' });
    expect(run.icicles.type).toBe('waiting');
    expect(run.player.hp).toBe(MAX_HP);
    expect(run.player.chill).toBe(0);
  });

  it('clears incoming ice on death and leaves the boss arena clear', () => {
    const run = exposed();
    run.player.hp = 1;
    waitForWave(run, 'falling');
    waitForWave(run, 'waiting');
    expect(run.phase.type).toBe('respawning');
    waitForWave(run, 'warning');
    run.player.x = run.layout.bossArenaX + 110;
    advance(run, 80);
    expect(run.boss?.type).toBe('overlord');
    expect(run.icicles.type).toBe('waiting');
  });
});

describe('boss encounters', () => {
  it('pans into the arena without a hard cut on the entry tick', () => {
    const run = fresh();
    run.player.x = run.layout.bossArenaX - 560;
    run.camera = run.player.x - 264;
    run.enemies = [];
    for (let i = 0; !run.boss && i < 180; i++) {
      const camera = run.camera;
      advance(run, 1, { axis: 1 });
      expect(run.camera - camera).toBeLessThan(6);
    }
    expect(run.boss).not.toBeNull();
    expect(run.camera).toBe(run.layout.bossArenaX);
  });

  for (const [level, theme] of LEVELS.entries()) {
    it.each(theme.bossPool)('contains and defeats %s with ordinary shots', (type: BossType) => {
      const roll = (theme.bossPool.indexOf(type) + 0.5) / theme.bossPool.length;
      const run = new Run(newRun(level), () => roll);
      run.player.x = run.layout.bossArenaX + 110;
      advance(run, 1);
      expect(run.boss?.type).toBe(type);
      expect(run.boss?.hp).toBe(BOSS_HP[type]);
      expect(run.camera).toBe(run.layout.bossArenaX);
      for (let frame = 0; frame < 60 * 45 && run.phase.type !== 'clearing'; frame++) {
        const jump = run.player.grounded && frame % 60 === 0;
        advance(run, 1, { shootHeld: true, jump, held: true });
        if (run.boss!.x < run.camera || run.boss!.x > run.camera + GAME_W) throw Error('Left arena');
      }
      expect(run.phase.type).toBe('clearing');
      const lives = run.progress.lives;
      advance(run, 120);
      expect(run.progress.lives).toBe(lives);
      expect(run.phase.type).toBe(level === LEVELS.length - 1 ? 'won' : 'cleared');
      expect(run.shots).toHaveLength(0);
    });
  }

  it('locks a strike to the warned spot so it can be dodged', () => {
    const run = fresh(2);
    run.player.x = run.layout.bossArenaX + 110;
    advance(run, 120);
    const target = run.boss!.strike;
    expect(target.type).toBe('target');
    if (target.type !== 'target') throw Error('Expected warning');
    const x = target.x;
    advance(run, 55, { axis: 1 });
    expect(run.boss!.strike).toMatchObject({ type: 'blast', x });
    expect(run.player.x).toBeGreaterThan(x + 100);
  });

  function waitForSlam(x: number) {
    const run = fresh(4);
    run.practiceBoss();
    run.player.x = run.camera + x;
    for (let i = 0; i < 120 && !run.sounds.includes('bossSlam'); i++) advance(run, 1);
    expect(run.sounds).toContain('bossSlam');
    expect(run.player.hp).toBe(MAX_HP);
    return run;
  }

  it.each([110, 740])('sends a ground wave toward a marine at x=%i after the fists hit', (x) => {
    const run = waitForSlam(x);
    advance(run, 15);
    expect(run.player.hp).toBe(MAX_HP);
    advance(run, 85);
    expect(run.player.hp).toBe(MAX_HP - 1);
    expect(run.shots).toHaveLength(0);
  });

  it('clears the active crystal with a single jump and lands safely on its trail', () => {
    const run = waitForSlam(110);
    run.progress.doubleJump = false;
    advance(run, 38);
    advance(run, 1, { jump: true, held: true });
    advance(run, 52, { held: true });
    expect(run.player.grounded).toBe(true);
    expect(run.player.hp).toBe(MAX_HP);
    advance(run, 55);
    expect(run.player.hp).toBe(MAX_HP - 1);
  });

  function waitForSwing(x: number) {
    const run = waitForSlam(x);
    const b = run.boss!;
    const distance = Math.abs(b.x - run.player.x);
    for (let i = 0; i < 100 && b.strike.type !== 'swing'; i++) advance(run, 1);
    expect(b.strike).toMatchObject({ type: 'swing', dir: x < 540 ? -1 : 1 });
    expect(Math.abs(b.x - run.player.x)).toBeLessThan(distance);
    return run;
  }

  it.each([110, 740])('winds up, then smashes toward the marine at x=%i', (x) => {
    const run = waitForSwing(x);
    const hp = run.player.hp;
    advance(run, 25);
    expect(run.player.hp).toBe(hp);
    advance(run, 30);
    expect(run.player.hp).toBe(hp - 1);
  });

  it('allows a single jump over the swinging fist', () => {
    const run = waitForSwing(110);
    const hp = run.player.hp;
    advance(run, 12);
    advance(run, 1, { jump: true, held: true });
    advance(run, 52, { held: true });
    expect(run.player.grounded).toBe(true);
    expect(run.player.hp).toBe(hp);
  });

  it('commits the swing to the warned side even if the marine crosses over', () => {
    const run = waitForSwing(110);
    const hp = run.player.hp;
    run.player.x = run.boss!.x + 150;
    advance(run, 50);
    expect(run.player.hp).toBe(hp);
  });

  it('keeps the armor up through both attacks against stationary fire', () => {
    const run = fresh(4);
    const b = run.practiceBoss();
    advance(run, 240, { shootHeld: true });
    expect(run.player.hp).toBeLessThan(MAX_HP);
    expect(b.hp).toBe(BOSS_HP.titan);
  });

  it.each(['rifle', 'spread', 'missile', 'flamethrower', 'pistol'] as const)(
    'blocks %s fire from below but takes damage during a jump',
    (weapon) => {
      const run = fresh(4);
      const b = run.practiceBoss();
      if (weapon === 'flamethrower') run.player.x = b.x - 6 * TILE;
      const equip = () => {
        if (weapon === 'pistol') run.lamp = true;
        else if (weapon !== 'rifle') run.equip(weapon);
      };
      equip();
      advance(run, 60, { shootHeld: true });
      expect(b.hp).toBe(BOSS_HP.titan);
      expect(b.flash).toBe(0);
      expect(run.captions.filter((c) => c.text.includes('CROWN'))).toHaveLength(1);

      advance(run, 1, { jump: true, held: true });
      advance(run, 20, { held: true });
      equip();
      advance(run, 1, { held: true, shoot: true });
      advance(run, 48, { held: true });
      expect(b.hp).toBeLessThan(BOSS_HP.titan);
    },
  );

  it('protects the lower plates from a dash but leaves the crown exposed', () => {
    for (const high of [false, true]) {
      const run = fresh(4);
      const b = run.practiceBoss();
      run.player.x = b.x - 120;
      if (high) {
        advance(run, 1, { jump: true, held: true });
        advance(run, 20, { held: true });
      }
      advance(run, 1, { dash: true });
      advance(run, 6);
      expect(b.hp).toBe(BOSS_HP.titan - (high ? 3 : 0));
    }
  });
});

describe('Xeno Jungle alien plants', () => {
  function jungleSetup() {
    const run = fresh(3);
    run.enemies = [];
    run.items = [];
    const plant = run.plants[0];
    expect(plant).toBeDefined();
    run.plants = [plant];
    return { run, plant };
  }

  it.each([
    [-PLANT_TRIGGER_RADIUS - 1, 18],
    [PLANT_TRIGGER_RADIUS + 1, 18],
    [0, PLANT_TRIGGER_RADIUS + 2],
    [3 * TILE, 3 * TILE],
  ])('stays buried outside the radius at offset (%i, %i)', (dx, height) => {
    const { run, plant } = jungleSetup();
    run.player.x = plant.x + dx;
    run.player.y = plant.y - height;
    advance(run, 1);
    expect(plant.state).toBe('burrowed');
  });

  it.each([-1, 1])('cancels a partial rise when the player backs away on side %i', (side) => {
    const { run, plant } = jungleSetup();
    run.player.x = plant.x + side * (PLANT_TRIGGER_RADIUS - 4);
    advance(run, 1 + Math.floor(PLANT_EMERGE_TIME / STEP / 2));
    expect(plant.state).toBe('emerging');
    run.player.x = plant.x + side * (PLANT_TRIGGER_RADIUS + 4);
    advance(run, 1);
    expect(plant.state).toBe('retreating');
    advance(run, Math.ceil(PLANT_RETREAT_TIME / 2 / STEP));
    expect(plant.state).toBe('burrowed');
  });

  it('still catches a marine who runs straight through the warning at full speed', () => {
    const { run, plant } = jungleSetup();
    plant.x = run.player.x + PLANT_TRIGGER_RADIUS + TILE;
    run.player.vx = PLAYER_SPEED;
    const ticksToRoot = Math.ceil(((plant.x - run.player.x) / PLAYER_SPEED) * 1000 / STEP);
    advance(run, ticksToRoot, { axis: 1 });
    expect(run.trappedBy).toBe(plant);
  });

  it('withdraws an open plant when the player jumps out of range', () => {
    const { run, plant } = jungleSetup();
    run.player.x = plant.x - 100;
    advance(run, 1 + Math.ceil(PLANT_EMERGE_TIME / STEP));
    expect(plant.state).toBe('open');
    advance(run, 1, { jump: true, held: true });
    advance(run, 10, { held: true });
    expect(plant.state).toBe('retreating');
  });

  it.each([-1, 1])('burns a buried plant for two damage at six tiles facing %i', (facing) => {
    const { run, plant } = jungleSetup();
    run.player.x = 8 * TILE;
    run.player.facing = facing;
    plant.x = run.player.x + facing * 6 * TILE;
    fireOneFlame(run);
    expect(plant.hp).toBe(1);
  });

  it('emerges on approach, eats and damages the player, chews if trapped, and breaks out on mash', () => {
    const { run, plant } = jungleSetup();
    expect(plant.state).toBe('burrowed');
    run.player.x = plant.x - 100;
    advance(run, 1);
    expect(plant.state).toBe('emerging');
    advance(run, 32);
    expect(plant.state).toBe('open');

    run.player.x = plant.x;
    advance(run, 1);
    expect(run.trappedBy).toBe(plant);
    expect(plant.state).toBe('eating');
    expect(run.player.hp).toBe(MAX_HP - 1);
    expect(run.sounds).toContain('chomp');

    // Staying trapped without struggling causes chew damage even while shield is active.
    advance(run, 66);
    expect(run.trappedBy).toBe(plant);
    expect(run.player.hp).toBe(MAX_HP - 2);

    // Mash jump / dash to break out and destroy the plant.
    advance(run, 1, { jump: true });
    expect(run.trappedBy).toBe(plant);
    advance(run, 1, { jump: true });
    advance(run, 1, { dash: true });
    expect(run.trappedBy).toBeNull();
    expect(run.plants).not.toContain(plant);
    expect(run.player.vy).toBeLessThan(0);
    expect(run.player.shield).toBeGreaterThan(0);
    expect(run.progress.kills).toBe(1);
    expect(run.sounds).toContain('plantBreak');
  });

  it('lets the player dash through or shoot an open alien plant', () => {
    const { run, plant } = jungleSetup();
    plant.state = 'open';
    plant.timer = 2000;
    run.player.x = plant.x - 65;
    advance(run, 1, { dash: true });
    advance(run, 12);
    expect(run.trappedBy).toBeNull();
    expect(run.player.hp).toBe(MAX_HP);
    expect(run.plants).not.toContain(plant);
    expect(run.player.cooldown).toBe(0);
  });
});

describe('flamethrower and missile launcher', () => {
  it.each([
    [0, 1],
    [2, 2],
    [3, 2],
  ])('hits a shooter six tiles away in level %i for %i damage per flame', (level, damage) => {
    const run = fresh(level);
    const shooter = run.enemies.find((e) => e.type === 'shooter')!;
    shooter.x = run.player.x + 6 * TILE;
    shooter.y = FLOOR - 15;
    run.enemies = [shooter];
    const hp = shooter.hp;
    fireOneFlame(run);
    expect(shooter.hp).toBe(hp - damage);
  });

  it.each([
    ['mech', 1],
    ['overlord', 2],
    ['maw', 2],
  ] as const)('hits %s for %i damage per flame', (type, damage) => {
    const run = fresh();
    const boss = run.practiceBoss(type);
    run.player.x = boss.x - 6 * TILE;
    fireOneFlame(run);
    expect(boss.hp).toBe(BOSS_HP[type] - damage);
  });

  it('uses fuel rather than time for the flamethrower and reverts when empty', () => {
    const run = fresh(3);
    run.enemies = [];
    run.plants = [];
    run.items = [{ type: 'flamethrower', x: run.player.x, y: run.player.y }];
    advance(run, 1);
    expect(run.player.weapon).toBe('flamethrower');
    expect(run.player.flameFuel).toBe(FLAME_MAX_FUEL);

    // Waiting 10 full seconds without firing keeps 100% fuel (unlike timed triple shot).
    advance(run, 600);
    expect(run.player.weapon).toBe('flamethrower');
    expect(run.player.flameFuel).toBe(FLAME_MAX_FUEL);

    advance(run, 1, { shoot: true });
    expect(run.shots.some((s) => s.kind === 'flame')).toBe(true);
    expect(run.player.flameFuel).toBe(FLAME_MAX_FUEL - FLAME_COST);

    // Empty the tank and verify automatic fallback to the pulse rifle.
    advance(run, 260, { shootHeld: true });
    expect(run.player.flameFuel).toBe(0);
    expect(run.player.weapon).toBe('rifle');
  });

  it('fires a single explosive missile that damages bosses and restores saved flamethrower fuel', () => {
    const run = fresh(3);
    run.enemies = [];
    run.plants = [];
    run.player.x = run.layout.bossArenaX + 110;
    advance(run, 1);
    expect(run.boss?.type).toBe('maw');
    const bossStartHp = run.boss!.hp;

    // Equip flamethrower, burn a little fuel, then pick up the 1-shot missile launcher.
    run.player.weapon = 'flamethrower';
    run.player.flameFuel = 60;
    run.items = [{ type: 'missile', x: run.player.x, y: run.player.y }];
    advance(run, 1);
    expect(run.player.weapon).toBe('missile');
    expect(run.player.missiles).toBe(1);

    // Firing consumes the lone shot and switches back to the saved flamethrower.
    advance(run, 1, { shoot: true });
    expect(run.player.missiles).toBe(0);
    expect(run.player.weapon).toBe('flamethrower');
    expect(run.player.flameFuel).toBe(60);
    expect(run.shots.some((s) => s.kind === 'missile')).toBe(true);

    // Let the missile travel into the boss and detonate for heavy AoE damage.
    let exploded = false;
    for (let i = 0; i < 120 && !exploded; i++) {
      advance(run, 1);
      if (run.explosions.length > 0) exploded = true;
    }
    expect(exploded).toBe(true);
    expect(run.boss!.hp).toBe(bossStartHp - MISSILE_BOSS_DAMAGE);
  });
});

describe('fragile platforms', () => {
  it('ripples fracture across a span, shatters into debris, drops the player, and reforms', () => {
    const run = fresh(0);
    run.enemies = [];
    run.items = [];
    const span = run.fragiles.filter((f) => f.group === run.fragiles[0].group).sort((a, b) => a.x - b.x);
    expect(span.length).toBeGreaterThanOrEqual(3);
    const [first, second, third] = span;

    // Land directly on the leftmost tile of the span.
    run.player.x = (first.x + 0.5) * TILE;
    run.player.y = first.y * TILE - 22;
    run.player.vy = 120;
    run.player.grounded = false;
    advance(run, 3);

    expect(run.player.grounded).toBe(true);
    expect(first.state).toBe('cracking');
    expect(first.delay).toBe(0);
    expect(second.state).toBe('cracking');
    expect(second.delay).toBeGreaterThan(0);
    expect(third.delay).toBeGreaterThan(second.delay);

    // Wait for the first tile to break: debris spawns, player falls, later tile still cracking!
    const breakFrames = Math.ceil(FRAGILE_BREAK_TIME / STEP);
    advance(run, breakFrames);
    expect(first.state).toBe('broken');
    expect(third.state).toBe('cracking');
    expect(run.debris.length).toBeGreaterThan(0);
    advance(run, 3);
    expect(run.player.grounded).toBe(false);
    expect(run.player.vy).toBeGreaterThan(0);

    // After the respawn timer, the broken tile reforms and is solid again.
    advance(run, Math.ceil(FRAGILE_RESPAWN_TIME / STEP) + 20);
    expect(first.state).toBe('intact');
    expect(second.state).toBe('intact');
    expect(third.state).toBe('intact');
  });

  it('kick-shatters a critically cracked tile immediately when jumping off it', () => {
    const run = fresh(3);
    run.enemies = [];
    run.plants = [];
    run.items = [];
    const tile = run.fragiles[0];
    run.player.x = (tile.x + 0.5) * TILE;
    run.player.y = tile.y * TILE - 18;
    run.player.vy = 40;
    advance(run, 2);
    expect(tile.state).toBe('cracking');

    // Wait past 50% stress (critical stage), then jump off.
    advance(run, Math.ceil((FRAGILE_BREAK_TIME * 0.55) / STEP));
    expect(tile.state).toBe('cracking');
    advance(run, 1, { jump: true, held: true });
    expect(tile.state).toBe('broken');
    expect(run.sounds).toContain('tileBreak');
    expect(run.debris.length).toBeGreaterThanOrEqual(4);
    expect(run.player.vy).toBeLessThan(0);
  });
});

describe('the mines', () => {
  it('walks down from daylight to the cave floor and respawns on the starting shelf', () => {
    const run = fresh(4);
    const p = run.player;
    expect(p.y).toBe(6 * TILE - 18);
    expect(mineDarkness(p.x)).toBe(0);
    advance(run, 60, { axis: 1 });
    expect(p.y).toBe(8 * TILE - 18);
    expect(mineDarkness(p.x)).toBeGreaterThan(0);
    expect(mineDarkness(p.x)).toBeLessThan(1);
    advance(run, 90, { axis: 1 });
    expect(p.y).toBe(FLOOR - 18);
    expect(mineDarkness(p.x)).toBe(1);
    p.hp = 1;
    p.y = GAME_H + 20;
    advance(run, 60);
    expect(p.y).toBe(6 * TILE - 18);
    expect(p.grounded).toBe(true);
  });

  it('uses a slow single pistol round with the lamp raised, preserving the equipped missile', () => {
    const run = fresh(4);
    const p = run.player;
    run.items = [{ type: 'missile', x: p.x, y: p.y }];
    advance(run, 1, { lamp: true, shoot: true });
    advance(run, 12, { shootHeld: true });
    expect(run.lamp).toBe(true);
    expect(run.shots.map((s) => s.kind)).toEqual(['pistol']);
    expect(p.missiles).toBe(1);
    advance(run, 10);
    advance(run, 1, { lamp: true, shoot: true });
    expect(run.lamp).toBe(false);
    expect(run.shots.some((s) => s.kind === 'missile')).toBe(true);
    expect(p.missiles).toBe(0);
  });

  it('ignores the lamp control outside the mines', () => {
    const station = fresh();
    advance(station, 1, { lamp: true, shoot: true });
    expect(station.shots[0].kind).toBe('bolt');
  });

  it.each(['spread', 'flamethrower'] as const)('saves the %s pickup for when the lamp goes down', (type) => {
    const run = fresh(4);
    run.items = [{ type, x: run.player.x, y: run.player.y }];
    advance(run, 1, { lamp: true, shoot: true });
    const { spread, flameFuel } = run.player;
    advance(run, 24, { shootHeld: true });
    expect(run.shots.map((s) => s.kind)).toEqual(['pistol', 'pistol']);
    expect(run.player.spread).toBe(spread);
    expect(run.player.flameFuel).toBe(flameFuel);
    advance(run, 20);
    advance(run, 1, { lamp: true, shoot: true });
    const fired = run.shots.filter((s) => s.kind !== 'pistol').map((s) => s.kind);
    expect(fired).toEqual(type === 'spread' ? ['bolt', 'bolt', 'bolt'] : ['flame']);
  });

  it.each([
    ['driller', 2],
    ['sentry', 3],
  ] as const)('survives and defeats a %s without ending the sector', (type, count) => {
    const run = fresh(4);
    const enemy = run.enemies.find((e) => e.type === type)!;
    run.enemies = [enemy];
    run.player.x = enemy.x - 240;
    run.player.y = FLOOR - 18;
    run.camera = run.player.x - 264;
    for (let frame = 0; frame < 120 && run.shots.length === 0; frame++) advance(run, 1);
    expect(run.shots).toHaveLength(count);
    const hp = enemy.hp;
    advance(run, 1, { lamp: true, shoot: true });
    advance(run, 36);
    expect(enemy.hp).toBe(hp - 1);
    expect(enemy.hp).toBeGreaterThan(1);
    advance(run, 1, { lamp: true });
    for (let frame = 0; frame < 300 && run.enemies.length; frame++) {
      advance(run, 1, { shootHeld: true });
    }
    expect(run.enemies).toHaveLength(0);
    expect(run.progress.kills).toBe(1);
    expect(run.progress.score).toBeGreaterThanOrEqual(800);
    expect(run.phase.type).toBe('playing');
    expect(run.boss).toBeNull();
  });
});
