import { BONUS_LIFE_CHANCE, FLOOR, GAME_W, TILE } from './constants';
import { LEVELS, MINI_BOSSES, type MiniBossType } from './levels';

export type TileType = 'ground' | 'platform' | 'fragile' | 'arena_wall';
export const ENEMY_STATS = {
  grunt: { hp: 1, points: 100, radius: 15 },
  shooter: { hp: 2, points: 200, radius: 15 },
  drone: { hp: 2, points: 200, radius: 15 },
  ...MINI_BOSSES,
} as const;
export type EnemyType = keyof typeof ENEMY_STATS;
export const isMiniBoss = (type: EnemyType): type is MiniBossType => type in MINI_BOSSES;
export type Loot = 'crystal' | 'spread' | 'flamethrower' | 'missile' | 'repair' | 'double_jump' | 'bonus_life';
export interface Point {
  x: number;
  y: number;
}
export interface TileDef extends Point {
  type: TileType;
  group?: number;
}
export interface EnemyDef extends Point {
  type: EnemyType;
  patrol: number;
}

export function miniBossAt(type: MiniBossType, x: number): EnemyDef {
  const { row, radius, patrolTiles } = MINI_BOSSES[type];
  return { type, x, y: row * TILE - radius, patrol: patrolTiles * TILE };
}

export interface PowerupDef extends Point {
  type: Loot;
}

export interface LevelData {
  startFloor: number;
  tiles: TileDef[];
  enemies: EnemyDef[];
  plants: Point[];
  powerups: PowerupDef[];
  loot: PowerupDef[];
  checkpoints: number[];
  bossArenaX: number;
}

const shelves = [6, 8, 10];
const shelfWidth = 6;
export const mineDarkness = (x: number) =>
  Math.max(0, Math.min(1, (x / (shelfWidth * TILE) - 1) / (shelves.length - 1)));

// Tile coordinates for terrain, pixels for actor centers. Each section keeps a
// runway on either side of its gap and a reachable first step to the high route.
export function generateLevel(levelIdx: number, hasDoubleJump: boolean, random = Math.random): LevelData {
  const level = LEVELS[levelIdx];
  const width = level.levelWidth;
  const mines = level.hazard === 'darkness';
  const data: LevelData = {
    startFloor: mines ? shelves[0] * TILE : FLOOR,
    tiles: [],
    enemies: [],
    plants: [],
    powerups: [],
    loot: [],
    checkpoints: [],
    bossArenaX: width * TILE,
  };
  const gaps = new Set<number>();
  const center = (x: number) => (x + 0.5) * TILE;
  const roll = (n: number) => Math.floor(random() * n);
  let fragileGroup = 0;
  const ledge = (x: number, y: number, length: number, fragile = false) => {
    const group = fragile ? ++fragileGroup : undefined;
    for (let i = 0; i < length; i++) {
      data.tiles.push(fragile ? { type: 'fragile', x: x + i, y, group } : { type: 'platform', x: x + i, y });
    }
  };
  const enemy = (type: EnemyType, x: number, y: number, patrol = 0) =>
    data.enemies.push({ type, x: center(x), y: y * TILE - ENEMY_STATS[type].radius, patrol: patrol * TILE });
  const item = (type: Loot, x: number, y: number) => data.loot.push({ type, x: center(x), y: y * TILE - 24 });
  const weapon = (section: number, last = false): Loot => {
    if (levelIdx === 0 && section === 0) return 'spread';
    if (last) return 'missile';
    if (level.hazard === 'plants') {
      return (['flamethrower', 'missile', 'spread'] as const)[section % 3];
    }
    return (['spread', 'flamethrower', 'missile'] as const)[(section + levelIdx) % 3];
  };

  const sectionWidth = 20;
  const sections = Math.floor(width / sectionWidth);
  for (let section = 0; section < sections; section++) {
    const start = section * sectionWidth;
    const first = section === 0;
    const last = section === sections - 1;
    if (section > 0 && section % 2 === 0) data.checkpoints.push(center(start + 3));

    if (mines && first) {
      shelves.forEach((row, i) => {
        ledge(i * shelfWidth, row, shelfWidth);
        item('crystal', i * shelfWidth + 4, row);
      });
      continue;
    }
    const mini = level.miniBosses?.find((spawn) => spawn.section === section);
    if (mini) {
      ledge(start + 5, 9, 4);
      ledge(start + 13, 9, 4, true);
      item(mini.pickup, start + 6, 9);
      item('repair', start + 18, 12);
      data.enemies.push(miniBossAt(mini.type, center(start + 13)));
      continue;
    }

    // Alternate a chasing pack and a broken upper walkway with the longer
    // shots across the pits. The jump upgrade's approach stays unobstructed.
    if (section >= 2 && !last && section % 3 === 2) {
      const raised = 9 + roll(2);
      ledge(start + 4, raised, 4);
      ledge(start + 9, raised - 3, 3, true);
      ledge(start + 14, raised, 4);
      item('crystal', start + 5, raised);
      item('repair', start + 10, raised - 3);
      item(weapon(section), start + 15, raised);
      enemy('grunt', start + 7, 12, 2);
      enemy('grunt', start + 12, 12, 1.5);
      enemy('shooter', start + 17, raised);
      enemy('shooter', start + 18, 12);
      continue;
    }
    if (section >= 2 && !last && roll(3) === 0) {
      const gap = start + 7;
      for (let i = 0; i < 3; i++) gaps.add(gap + i);
      ledge(start + 5, 9, 3);
      ledge(start + 10, 7, 4, true);
      ledge(start + 15, 9, 4);
      item('crystal', start + 6, 9);
      item(weapon(section), start + 12, 7);
      item('crystal', start + 16, 9);
      enemy('drone', start + 8, 6, 1.5);
      enemy('grunt', start + 14, 12, 2);
      enemy('shooter', start + 18, 12);
      continue;
    }

    const lane = start + (first ? 7 : 5 + roll(3));
    const elevation = first ? 9 : 9 + roll(2);
    const length = first ? 5 : 4 + roll(3);
    ledge(lane, elevation, length);
    item(
      first || section % 3 === 0 || level.hazard === 'plants'
        ? weapon(section)
        : section % 2 === 0
          ? 'repair'
          : 'crystal',
      lane + 1,
      elevation,
    );
    if (!first) enemy('shooter', lane + length - 1, elevation);
    else item('crystal', lane + 3, elevation);

    enemy(first || roll(3) ? 'grunt' : 'shooter', start + 11, 12, 2);
    if (!first && section % 2 === 1) enemy('grunt', start + 7, 12, 1);
    if (first || section % 3 !== 1) enemy('drone', start + 17, first ? 8 : 6 + roll(3), 1.5);
    if (last) {
      ledge(start + 11, elevation - 3, 5, true);
      item('flamethrower', start + 11, elevation - 3);
      item(weapon(section, true), start + 15, elevation - 3);
      enemy('shooter', start + 17, 12);
      item('repair', width - 2, 12);
    } else {
      const gap = start + 15 + roll(2);
      const size = first ? 2 : 2 + roll(3);
      for (let x = gap; x < gap + size; x++) gaps.add(x);
      // Pickups trace a running jump, including the takeoff and landing.
      for (let i = -1; i <= size; i++) {
        item('crystal', gap + i, 11 - 2 * Math.sin((Math.PI * (i + 1)) / (size + 1)));
      }
      if (first) {
        ledge(gap - 1, elevation - 2, 3, true);
        item('crystal', gap, elevation - 2);
      } else if (size >= 3) {
        ledge(gap - 1, elevation - 2, 4, true);
        item('crystal', gap + 1, elevation - 2);
      }
    }
  }

  if (level.hazard === 'plants') {
    const canRoot = (tx: number) =>
      tx >= 9 &&
      tx < width - 3 &&
      !gaps.has(tx) &&
      !gaps.has(tx - 1) &&
      !gaps.has(tx + 1) &&
      data.checkpoints.every((cp) => Math.abs(center(tx) - cp) > 3 * TILE) &&
      data.plants.every((p) => Math.abs(center(tx) - p.x) >= 5 * TILE);
    for (let start = 0; start + sectionWidth <= width; start += sectionWidth) {
      const picks = [start + 8 + roll(3), start + 13 + roll(3)];
      for (const tx of picks) {
        if (canRoot(tx)) data.plants.push({ x: center(tx), y: FLOOR });
      }
    }
  }

  if (level.powerupX !== null && !hasDoubleJump) {
    data.powerups.push({ type: 'double_jump', x: center(level.powerupX), y: FLOOR - 20 });
  }

  // Roll once per sector, on the clear runway at the start of a later section.
  if (sections > 1 && random() < BONUS_LIFE_CHANCE) {
    const section = 1 + roll(sections - 1);
    item('bonus_life', section * sectionWidth + 1, 12);
  }

  for (let x = 0; x < width + GAME_W / TILE; x++) {
    if (!gaps.has(x)) {
      data.tiles.push({ type: 'ground', x, y: 12 }, { type: 'ground', x, y: 13 });
    }
  }
  for (let y = 0; y < 12; y++) data.tiles.push({ type: 'arena_wall', x: width + GAME_W / TILE - 1, y });
  if (level.hazard === 'lava') {
    // Permanent islands keep the arena traversable even at high tide.
    for (const x of [1, 9, 17]) ledge(width + x, 9, 5);
  }
  return data;
}
