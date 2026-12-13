import { FLOOR, GAME_W, TILE } from './constants';
import { LEVELS } from './levels';

export type TileType = 'ground' | 'platform' | 'arena_wall';
export type EnemyType = 'grunt' | 'shooter' | 'drone';
export type Loot = 'crystal' | 'spread' | 'repair' | 'double_jump';
export interface Point {
  x: number;
  y: number;
}
export interface TileDef extends Point {
  type: TileType;
}
export interface EnemyDef extends Point {
  type: EnemyType;
  patrol: number;
}
export interface PowerupDef extends Point {
  type: Loot;
}

export interface LevelData {
  tiles: TileDef[];
  enemies: EnemyDef[];
  powerups: PowerupDef[];
  loot: PowerupDef[];
  checkpoints: number[];
  bossArenaX: number;
}

// Tile coordinates for terrain, pixels for actor centers. Each section keeps a
// runway on either side of its gap and a reachable first step to the high route.
export function generateLevel(levelIdx: number, hasDoubleJump: boolean, random = Math.random): LevelData {
  const level = LEVELS[levelIdx];
  const width = level.levelWidth;
  const data: LevelData = {
    tiles: [],
    enemies: [],
    powerups: [],
    loot: [],
    checkpoints: [],
    bossArenaX: width * TILE,
  };
  const gaps = new Set<number>();
  const center = (x: number) => (x + 0.5) * TILE;
  const roll = (n: number) => Math.floor(random() * n);
  const ledge = (x: number, y: number, length: number) => {
    for (let i = 0; i < length; i++) data.tiles.push({ type: 'platform', x: x + i, y });
  };
  const enemy = (type: EnemyType, x: number, y: number, patrol = 0) =>
    data.enemies.push({ type, x: center(x), y: y * TILE - 15, patrol: patrol * TILE });
  const item = (type: Loot, x: number, y: number) => data.loot.push({ type, x: center(x), y: y * TILE - 24 });

  for (let start = 0; start + 20 <= width; start += 20) {
    const section = start / 20;
    const first = section === 0;
    const last = start + 40 > width;
    if (section > 0 && section % 2 === 0) data.checkpoints.push(center(start + 3));

    // Alternate a chasing pack and a broken upper walkway with the longer
    // shots across the pits. The jump upgrade's approach stays unobstructed.
    if (section >= 2 && !last && section % 3 === 2) {
      const raised = 9 + roll(2);
      ledge(start + 4, raised, 4);
      ledge(start + 9, raised - 3, 3);
      ledge(start + 14, raised, 4);
      item('crystal', start + 5, raised);
      item('repair', start + 10, raised - 3);
      item('crystal', start + 15, raised);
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
      ledge(start + 10, 7, 4);
      ledge(start + 15, 9, 4);
      item('crystal', start + 6, 9);
      item('spread', start + 12, 7);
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
      first || section % 3 === 0 ? 'spread' : section % 2 === 0 ? 'repair' : 'crystal',
      lane + 1,
      elevation,
    );
    if (!first) enemy('shooter', lane + length - 1, elevation);
    else item('crystal', lane + 3, elevation);

    enemy(first || roll(3) ? 'grunt' : 'shooter', start + 11, 12, 2);
    if (!first && section % 2 === 1) enemy('grunt', start + 7, 12, 1);
    if (first || section % 3 !== 1) enemy('drone', start + 17, first ? 8 : 6 + roll(3), 1.5);
    if (last) {
      ledge(start + 12, elevation - 3, 4);
      item('crystal', start + 12, elevation - 3);
      item('spread', start + 14, elevation - 3);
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
      if (section > 0 && size >= 3) {
        ledge(gap - 1, elevation - 2, 4);
        item('crystal', gap + 1, elevation - 2);
      }
    }
  }

  if (level.powerupX !== null && !hasDoubleJump) {
    data.powerups.push({ type: 'double_jump', x: center(level.powerupX), y: FLOOR - 20 });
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
