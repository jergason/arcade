import { describe, it, expect } from 'vitest';
import { LEVELS, BOSS_NAMES, BOSS_HP, type BossType } from '../levels';

describe('level definitions', () => {
  it('ends in the mines', () => {
    expect(LEVELS[4].name).toBe('THE MINES of DEATH!!!!!!');
  });

  it('each level has a name and subtitle', () => {
    LEVELS.forEach((l) => {
      expect(l.name).toBeTruthy();
      expect(l.subtitle).toBeTruthy();
    });
  });

  it('each level has a positive width', () => {
    LEVELS.forEach((l) => {
      expect(l.levelWidth).toBeGreaterThan(50);
    });
  });

  it('each level has a non-empty boss pool', () => {
    LEVELS.forEach((l) => {
      expect(l.bossPool.length).toBeGreaterThan(0);
    });
  });

  it('all boss pool entries have matching names and HP', () => {
    const allBosses = LEVELS.flatMap((l) => l.bossPool);
    allBosses.forEach((b) => {
      expect(BOSS_NAMES[b]).toBeTruthy();
      expect(BOSS_HP[b]).toBeGreaterThan(0);
    });
  });

  it('only level 1 has a powerup position', () => {
    expect(LEVELS[0].powerupX).not.toBeNull();
    expect(LEVELS[1].powerupX).toBeNull();
    expect(LEVELS[2].powerupX).toBeNull();
    expect(LEVELS[3].powerupX).toBeNull();
  });

  it('assigns each sector its own hazard', () => {
    expect(LEVELS.map((level) => level.hazard)).toEqual([null, 'lava', 'icicles', 'plants', 'darkness']);
  });

  it('only level 3 is slippery', () => {
    expect(LEVELS[0].slippery).toBe(false);
    expect(LEVELS[1].slippery).toBe(false);
    expect(LEVELS[2].slippery).toBe(true);
    expect(LEVELS[3].slippery).toBe(false);
  });

  it('enemy speed/shoot multipliers are positive', () => {
    LEVELS.forEach((l) => {
      expect(l.enemySpeedMult).toBeGreaterThan(0);
      expect(l.enemyShootMult).toBeGreaterThan(0);
    });
  });
});

describe('boss definitions', () => {
  const allBossTypes = Object.keys(BOSS_NAMES) as BossType[];

  it('reserves the Geode Titan for the mines', () => {
    expect(LEVELS.filter((l) => l.bossPool.includes('titan')).map((l) => l.name))
      .toEqual(['THE MINES of DEATH!!!!!!']);
    expect(LEVELS[4].bossPool).toEqual(['titan']);
  });

  it('every boss type appears in at least one level', () => {
    const used = new Set(LEVELS.flatMap((l) => l.bossPool));
    allBossTypes.forEach((b) => {
      expect(used.has(b)).toBe(true);
    });
  });

  it('boss HP values are between 10 and 50', () => {
    allBossTypes.forEach((b) => {
      expect(BOSS_HP[b]).toBeGreaterThanOrEqual(10);
      expect(BOSS_HP[b]).toBeLessThanOrEqual(50);
    });
  });
});
