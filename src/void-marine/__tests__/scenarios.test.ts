import { describe, expect, it } from 'vitest';
import { FLAME_COST, FLAME_MAX_FUEL, FLOOR, GAME_W, MISSILE_BOSS_DAMAGE, TILE } from '../constants';
import { bosses, createScenario, miniBosses, readSetup, rooms } from '../debug/scenarios';
import { BOSS_HP, BOSS_NAMES, MINI_BOSSES } from '../levels';
import { newRun, Run, type Input } from '../run';

const scenario = (scene: string, weapon = 'rifle', hp = 'full') =>
  createScenario(readSetup(new URLSearchParams({ scene, weapon, hp })));

function advance(run: Run, ticks: number, input: Partial<Input> = {}) {
  for (let i = 0; i < ticks; i++)
    run.step({ axis: 0, jump: false, held: false, shoot: false, shootHeld: false, dash: false, lamp: false, ...input });
}

describe('combat lab', () => {
  it('falls back to a playable room for a stale setup link', () => {
    const setup = readSetup(new URLSearchParams('scene=unknown&weapon=unknown&hp=half'));
    expect(setup).toMatchObject({ kind: 'room', encounter: { id: 'range' }, weapon: 'rifle' });
    expect(setup).not.toHaveProperty('halfHealth');
  });

  it('lists every boss and mini-boss exactly once with a unique setup link', () => {
    expect(bosses.map((b) => b.id).sort()).toEqual(Object.keys(BOSS_NAMES).sort());
    expect(miniBosses.map((b) => b.id).sort()).toEqual(Object.keys(MINI_BOSSES).sort());
    const ids = [...rooms, ...bosses, ...miniBosses].map((entry) => entry.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it.each(bosses.map((b) => b.id))(
    'starts %s in its own arena with either health setting',
    (id) => {
      const full = scenario(id);
      const half = scenario(id, 'missile', 'half');
      expect(full.boss).toMatchObject({ type: id, hp: BOSS_HP[id], age: 0 });
      expect(half.boss).toMatchObject({ type: id, hp: Math.ceil(BOSS_HP[id] / 2) });
      expect(half.theme.bossPool).toContain(id);
      expect(half.player).toMatchObject({ weapon: 'missile', missiles: 1, airJump: true });
      expect(half.camera).toBe(half.layout.bossArenaX);
      expect(half.player.x).toBe(half.camera + 110);
      expect(half.player.y).toBe(FLOOR - 18);
      expect(half.items).toHaveLength(0);
      advance(half, 1);
      expect(half.boss!.age).toBeGreaterThan(0);
    },
  );

  it.each(miniBosses)('isolates $id with its campaign stats, movement and sector', ({ id, level }) => {
    const full = scenario(id);
    const half = scenario(id, 'missile', 'half');
    const campaign = new Run(newRun(level), () => 0.5);
    const enemy = campaign.enemies.find((e) => e.type === id)!;
    expect(full.theme).toBe(campaign.theme);
    expect(full.boss).toBeNull();
    expect(full.enemies).toMatchObject([{ type: id, hp: enemy.hp, y: enemy.y, patrol: enemy.patrol }]);
    expect(half.enemies).toMatchObject([{ type: id, hp: Math.ceil(enemy.hp / 2) }]);
    expect(half.player.weapon).toBe('missile');
    advance(full, 90);
    expect(full.shots.length).toBeGreaterThan(0);
    advance(half, 180, { shootHeld: true });
    expect(half.enemies).toHaveLength(0);
    expect(half.phase.type).toBe('playing');
    expect(half.boss).toBeNull();
    expect(scenario(id).enemies[0].hp).toBe(enemy.hp);
  });

  it.each(rooms)('keeps $id on one screen without a boss gate', ({ id }) => {
    const run = scenario(id);
    advance(run, 240, { axis: 1, shootHeld: true });
    expect(run.camera).toBe(0);
    expect(run.boss).toBeNull();
    expect(run.player.x).toBeLessThan(GAME_W);
  });

  it('fires a missile, returns to the remaining fuel and resets the same encounter from scratch', () => {
    const fresh = () => scenario('mech', 'flamethrower', 'half');
    const run = fresh();
    advance(run, 1, { shoot: true });
    advance(run, 4);
    run.equip('missile');
    advance(run, 1, { shoot: true });
    expect(run.player).toMatchObject({ weapon: 'flamethrower', flameFuel: FLAME_MAX_FUEL - FLAME_COST });
    advance(run, 55);
    expect(run.boss!.hp).toBe(BOSS_HP.mech / 2 - MISSILE_BOSS_DAMAGE);
    const reset = fresh();
    expect(reset.time).toBe(0);
    expect(reset.player.flameFuel).toBe(FLAME_MAX_FUEL);
    expect(reset.boss!.hp).toBe(BOSS_HP.mech / 2);
    expect(reset.shots).toHaveLength(0);
  });

  it('places three enemies in blast range and leaves the distant shooter alive', () => {
    const run = scenario('range', 'missile');
    advance(run, 1, { shoot: true });
    advance(run, 30);
    expect(run.progress.kills).toBe(3);
    expect(run.enemies).toMatchObject([{ type: 'shooter' }]);
  });

  it('allows the first two grunts to be chained with a buffered dash', () => {
    const run = scenario('dash');
    advance(run, 1, { dash: true });
    advance(run, 4);
    advance(run, 1, { dash: true });
    advance(run, 13);
    expect(run.progress.kills).toBe(2);
    expect(run.player.cooldown).toBe(0);
  });

  it('keeps the plant just outside trigger range until approached', () => {
    const run = scenario('plant');
    advance(run, 90);
    expect(run.plants[0].state).toBe('burrowed');
    advance(run, 48, { axis: 1 });
    expect(run.trappedBy).toBe(run.plants[0]);
  });

  it('targets both exposed ground and shelter in the ice room', () => {
    const run = scenario('ice');
    advance(run, 70);
    expect(run.icicles).toMatchObject({
      type: 'warning',
      targets: [{ y: FLOOR }, { y: 9 * TILE }, { y: 9 * TILE }],
    });
  });

  it('triggers the bridge with a running jump and restores it on reset', () => {
    const run = scenario('fragile');
    advance(run, 1, { axis: 1, jump: true });
    advance(run, 45, { axis: 1, held: true });
    expect(run.fragiles.some((tile) => tile.state === 'cracking')).toBe(true);
    advance(run, 50);
    expect(run.fragiles.some((tile) => tile.state === 'broken')).toBe(true);
    expect(scenario('fragile').fragiles.every((tile) => tile.state === 'intact')).toBe(true);
  });

  it('collects each weapon in order and fires a spread as a rifle upgrade', () => {
    const run = scenario('pickups');
    for (const expected of ['flamethrower', 'missile', 'rifle']) {
      const remaining = run.items.length;
      for (let i = 0; i < 60 && run.items.length === remaining; i++) advance(run, 1, { axis: 1 });
      expect(run.player.weapon).toBe(expected);
    }
    advance(run, 1, { shoot: true });
    expect(run.shots).toHaveLength(3);
  });
});
