import { describe, expect, it } from 'vitest';
import { FLOOR, GAME_W, MAX_HP, MAX_LIVES, PLAYER_SPEED, TILE } from '../constants';
import { BOSS_HP, LEVELS, type BossType } from '../levels';
import { randomSequence } from '../pixels';
import { Run, newRun, type Input } from '../run';

const idle: Input = { axis: 0, held: false, jump: false, shoot: false, dash: false };
function advance(run: Run, frames: number, input: Partial<Input> = {}) {
  for (let i = 0; i < frames; i++) run.step({ ...idle, ...input });
}
const fresh = (level = 0) => new Run(newRun(level), randomSequence(93));

describe('movement', () => {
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

describe('combat and recovery', () => {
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
        advance(run, 1, { shoot: true, jump, held: true });
        if (run.boss!.x < run.camera || run.boss!.x > run.camera + GAME_W) throw Error('Left arena');
      }
      expect(run.phase.type).toBe('clearing');
      const lives = run.progress.lives;
      advance(run, 120);
      expect(run.progress.lives).toBe(lives);
      expect(run.phase.type).toBe(level === 2 ? 'won' : 'cleared');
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
});
