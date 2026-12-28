import { FLOOR, GAME_W, TILE } from '../constants';
import type { EnemyDef, LevelData, TileDef } from '../levelgen';
import { BOSS_NAMES, LEVELS } from '../levels';
import { randomSequence } from '../pixels';
import { newRun, Run, type WeaponPickup } from '../run';

export const weapons = {
  rifle: 'Pulse rifle',
  spread: 'Triple shot',
  flamethrower: 'Flamethrower',
  missile: 'Missile launcher',
} satisfies Record<'rifle' | WeaponPickup, string>;

const grunt = (x: number): EnemyDef => ({ type: 'grunt', x, y: FLOOR - 15, patrol: 24 });
const span = (type: TileDef['type'], x: number, y: number, length: number): TileDef[] =>
  Array.from({ length }, (_, i) => ({ type, x: x + i, y }));

export const rooms = [
  {
    id: 'range',
    name: 'Firing range',
    level: 0,
    hint: 'Fire a missile into the group, or jump to line up a shot on the drone.',
    layout: () => ({
      enemies: [
        grunt(282),
        { type: 'shooter', x: 408, y: FLOOR - 15, patrol: 0 },
        { type: 'drone', x: 376, y: FLOOR - 116, patrol: 48 },
        { type: 'shooter', x: 656, y: 9 * TILE - 15, patrol: 0 },
      ],
      tiles: span('platform', 18, 9, 5),
    }),
  },
  {
    id: 'dash',
    name: 'Dash chain',
    level: 0,
    hint: 'Dash into the first grunt, then tap dash again before the trail fades.',
    layout: () => ({ enemies: [168, 288, 408, 528, 648].map(grunt) }),
  },
  {
    id: 'plant',
    name: 'Plant trap',
    level: 3,
    hint: 'Approach the roots, then back away. If swallowed, mash jump, dash or fire.',
    layout: () => ({ plants: [{ x: 272, y: FLOOR }] }),
  },
  {
    id: 'ice',
    name: 'Icicle cover',
    level: 2,
    hint: 'Step into the warning zone. Take cover under a platform or dash through a falling icicle.',
    layout: () => ({ tiles: [...span('platform', 9, 9, 4), ...span('platform', 16, 9, 4)] }),
  },
  {
    id: 'fragile',
    name: 'Fragile bridge',
    level: 0,
    hint: 'Jump onto the bridge. Kick off a cracked tile or wait for the span to collapse and reform.',
    layout: () => ({ tiles: span('fragile', 6, 10, 11).map((tile) => ({ ...tile, group: 1 })) }),
  },
  {
    id: 'pickups',
    name: 'Weapon swaps',
    level: 0,
    hint: 'Spend some fuel, pick up the missile and fire it. Check which weapon comes back.',
    layout: () => ({
      loot: (['flamethrower', 'missile', 'spread'] as const).map((type, i) => ({
        type,
        x: 216 + i * 190,
        y: FLOOR - 24,
      })),
    }),
  },
] as const;

export const bosses = LEVELS.flatMap(({ bossPool }, level) =>
  bossPool.map((id) => ({
    id,
    level,
    name: BOSS_NAMES[id],
    hint: 'Start at half health to test the faster attack pattern.',
  })),
);

type Room = (typeof rooms)[number];
type Setup = { weapon: keyof typeof weapons } & (
  { kind: 'room'; encounter: Room } | { kind: 'boss'; encounter: (typeof bosses)[number]; enraged: boolean }
);

export function readSetup(params: URLSearchParams): Setup {
  const id = params.get('scene');
  const weapon =
    (Object.keys(weapons) as (keyof typeof weapons)[]).find((w) => w === params.get('weapon')) ?? 'rifle';
  const boss = bosses.find((b) => b.id === id);
  return boss
    ? { kind: 'boss', encounter: boss, weapon, enraged: params.get('hp') === 'half' }
    : { kind: 'room', encounter: rooms.find((r) => r.id === id) ?? rooms[0], weapon };
}

function roomLayout(room: Room): LevelData {
  const { tiles = [], ...actors }: Partial<Pick<LevelData, 'tiles' | 'enemies' | 'plants' | 'loot'>> =
    room.layout();
  const columns = GAME_W / TILE;
  return {
    bossArenaX: 0,
    tiles: [
      ...span('ground', 0, FLOOR / TILE, columns),
      ...Array.from({ length: FLOOR / TILE }, (_, y): TileDef => ({ type: 'arena_wall', x: columns - 1, y })),
      ...tiles,
    ],
    enemies: [],
    plants: [],
    powerups: [],
    loot: [],
    checkpoints: [],
    ...actors,
  };
}

export function createScenario(setup: Setup) {
  const progress = { ...newRun(setup.encounter.level), doubleJump: true };
  const layout = setup.kind === 'room' ? roomLayout(setup.encounter) : undefined;
  const run = new Run(progress, randomSequence(93), layout);
  if (setup.kind === 'boss') {
    run.player.x = run.layout.bossArenaX + 110;
    const boss = run.enterArena(setup.encounter.id);
    if (setup.enraged) boss.hp /= 2;
  }
  if (setup.weapon !== 'rifle') run.equip(setup.weapon);
  return run;
}
