import { describe, it, expect, beforeEach } from 'vitest';
import { ENEMY_STATS, generateLevel, type LevelData } from '../levelgen';
import { TILE } from '../constants';
import { LEVELS } from '../levels';

describe('generateLevel', () => {
  let level0: LevelData;
  let level1: LevelData;
  let level2: LevelData;
  let level3: LevelData;

  beforeEach(() => {
    level0 = generateLevel(0, false);
    level1 = generateLevel(1, true);
    level2 = generateLevel(2, true);
    level3 = generateLevel(3, true);
  });

  it('returns tiles, enemies, plants, powerups, and bossArenaX', () => {
    [level0, level1, level2, level3].forEach((l) => {
      expect(Array.isArray(l.tiles)).toBe(true);
      expect(Array.isArray(l.enemies)).toBe(true);
      expect(Array.isArray(l.plants)).toBe(true);
      expect(Array.isArray(l.powerups)).toBe(true);
      expect(typeof l.bossArenaX).toBe('number');
    });
  });

  it('generates a non-trivial number of tiles', () => {
    [level0, level1, level2, level3].forEach((l) => {
      expect(l.tiles.length).toBeGreaterThan(100);
    });
  });

  it('includes ground tiles at y=12', () => {
    [level0, level1, level2, level3].forEach((l) => {
      const groundTiles = l.tiles.filter((t) => t.type === 'ground' && t.y === 12);
      expect(groundTiles.length).toBeGreaterThan(50);
    });
  });

  it('includes arena wall tiles', () => {
    [level0, level1, level2, level3].forEach((l) => {
      const walls = l.tiles.filter((t) => t.type === 'arena_wall');
      expect(walls.length).toBeGreaterThan(0);
    });
  });

  it('boss arena X is at levelWidth * TILE', () => {
    LEVELS.forEach((L, i) => {
      const data = generateLevel(i, false);
      expect(data.bossArenaX).toBe(L.levelWidth * TILE);
    });
  });

  it('generates enemies', () => {
    [level0, level1, level2, level3].forEach((l) => {
      expect(l.enemies.length).toBeGreaterThan(0);
    });
  });

  it('enemy types are grunt, shooter or drone', () => {
    [level0, level1, level2, level3].forEach((l) => {
      l.enemies.forEach((e) => {
        expect(['grunt', 'shooter', 'drone']).toContain(e.type);
      });
    });
  });

  it('tile types are ground, platform, fragile, or arena_wall', () => {
    [level0, level1, level2, level3].forEach((l) => {
      l.tiles.forEach((t) => {
        expect(['ground', 'platform', 'fragile', 'arena_wall']).toContain(t.type);
      });
    });
  });

  it('generates grouped fragile platform spans with no grounded enemies on them', () => {
    [level0, level1, level2, level3].forEach((l) => {
      const fragiles = l.tiles.filter((t) => t.type === 'fragile');
      expect(fragiles.length).toBeGreaterThan(0);
      const fragileSet = new Set(fragiles.map((t) => t.x + ',' + t.y));
      for (const ft of fragiles) {
        expect(ft.group).toBeGreaterThan(0);
      }
      for (const e of l.enemies.filter((e) => e.type !== 'drone')) {
        const key = Math.floor(e.x / TILE) + ',' + (e.y + 15) / TILE;
        expect(fragileSet.has(key)).toBe(false);
      }
    });
  });

  it('places alien plants only on Xeno Jungle and only on solid ground', () => {
    expect(level0.plants).toHaveLength(0);
    expect(level1.plants).toHaveLength(0);
    expect(level2.plants).toHaveLength(0);
    expect(level3.plants.length).toBeGreaterThan(0);
    const ground = new Set(level3.tiles.filter((t) => t.type === 'ground' && t.y === 12).map((t) => t.x));
    for (const plant of level3.plants) {
      const tx = Math.floor(plant.x / TILE);
      expect(tx).toBeGreaterThanOrEqual(9);
      expect(ground.has(tx)).toBe(true);
      expect(ground.has(tx - 1)).toBe(true);
      expect(ground.has(tx + 1)).toBe(true);
    }
  });

  it('places flamethrower and missile weapon pickups', () => {
    const types = new Set(level3.loot.map((item) => item.type));
    expect(types.has('flamethrower')).toBe(true);
    expect(types.has('missile')).toBe(true);
  });

  it('gives each sector a 10% chance of a single bonus life on solid ground', () => {
    for (const level of LEVELS.keys()) {
      const rare = generateLevel(level, true, () => 0.099);
      const hearts = rare.loot.filter((item) => item.type === 'bonus_life');
      expect(hearts).toHaveLength(1);
      expect(rare.tiles).toContainEqual({ type: 'ground', x: Math.floor(hearts[0].x / TILE), y: 12 });
      const normal = generateLevel(level, true, () => 0.1);
      expect(normal.loot.some((item) => item.type === 'bonus_life')).toBe(false);
    }
  });

  it('places double_jump powerup on level 0 when player lacks it', () => {
    const data = generateLevel(0, false);
    expect(data.powerups.length).toBe(1);
    expect(data.powerups[0].type).toBe('double_jump');
  });

  it('does not place powerup on level 0 if player already has double jump', () => {
    const data = generateLevel(0, true);
    expect(data.powerups.length).toBe(0);
  });

  it('does not place powerup on levels without powerupX', () => {
    const data1 = generateLevel(1, false);
    const data2 = generateLevel(2, false);
    expect(data1.powerups.length).toBe(0);
    expect(data2.powerups.length).toBe(0);
  });

  it('varies the route with the random source and reproduces a seeded run', () => {
    const regular = generateLevel(0, false, () => 0);
    const alternate = generateLevel(0, false, () => 0.99);
    expect(regular.tiles).not.toEqual(alternate.tiles);
    expect(regular).toEqual(generateLevel(0, false, () => 0));
  });

  it('keeps checkpoint beacons and patrols on solid footing', () => {
    for (const choice of [0, 0.35, 0.7, 0.99]) {
      LEVELS.forEach((_, index) => {
        const data = generateLevel(index, false, () => choice);
        const solid = new Set(data.tiles.map((t) => t.x + ',' + t.y));
        for (const x of data.checkpoints) {
          expect(solid.has(Math.floor(x / TILE) + ',12')).toBe(true);
        }
        for (const e of data.enemies.filter((e) => e.type !== 'drone' && e.type !== 'sentry')) {
          for (const x of [e.x - e.patrol, e.x, e.x + e.patrol]) {
            expect(solid.has(Math.floor(x / TILE) + ',' + (e.y + ENEMY_STATS[e.type].radius) / TILE)).toBe(true);
          }
        }
      });
    }
  });

  it('arena has 25 tiles of ground', () => {
    [level0, level1, level2].forEach((l) => {
      const arenaStartTile = l.bossArenaX / TILE;
      const arenaGround = l.tiles.filter(
        (t) => t.type === 'ground' && t.y === 12 && t.x >= arenaStartTile && t.x < arenaStartTile + 25,
      );
      expect(arenaGround.length).toBe(25);
    });
  });

  it('all tile coordinates are non-negative', () => {
    [level0, level1, level2].forEach((l) => {
      l.tiles.forEach((t) => {
        expect(t.x).toBeGreaterThanOrEqual(0);
        expect(t.y).toBeGreaterThanOrEqual(0);
      });
    });
  });
});
