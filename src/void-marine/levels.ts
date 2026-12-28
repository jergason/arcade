export type BossType = 'mech' | 'brute' | 'drone' | 'wyrm' | 'overlord' | 'maw' | 'titan';
export type HazardType = 'lava' | 'icicles' | 'plants' | 'darkness' | null;

export const MINI_BOSSES = {
  driller: { hp: 18, points: 800, radius: 24, row: 12, patrolTiles: 6 },
  sentry: { hp: 14, points: 800, radius: 24, row: 8, patrolTiles: 3 },
} as const;
export type MiniBossType = keyof typeof MINI_BOSSES;

export interface LevelDef {
  name: string;
  subtitle: string;
  enemySpeedMult: number;
  enemyShootMult: number;
  slippery: boolean;
  hazard: HazardType;
  bossPool: BossType[];
  miniBosses?: { section: number; type: MiniBossType; pickup: 'spread' | 'missile' }[];
  levelWidth: number;
  powerupX: number | null;
}

export const LEVELS: LevelDef[] = [
  {
    name: 'VOID STATION',
    subtitle: 'THE HUNT BEGINS',
    enemySpeedMult: 1,
    enemyShootMult: 1,
    slippery: false,
    hazard: null,
    bossPool: ['mech', 'brute', 'drone'],
    levelWidth: 160,
    powerupX: 24,
  },
  {
    name: 'LAVA DEPTHS',
    subtitle: 'DESCENT INTO FIRE',
    enemySpeedMult: 1.3,
    enemyShootMult: 0.8,
    slippery: false,
    hazard: 'lava',
    bossPool: ['wyrm'],
    levelWidth: 140,
    powerupX: null,
  },
  {
    name: 'ICE CITADEL',
    subtitle: 'THE FROZEN THRONE',
    enemySpeedMult: 1.1,
    enemyShootMult: 0.7,
    slippery: true,
    hazard: 'icicles',
    bossPool: ['overlord'],
    levelWidth: 130,
    powerupX: null,
  },
  {
    name: 'XENO JUNGLE',
    subtitle: 'THE HUNGRY CANOPY',
    enemySpeedMult: 1.2,
    enemyShootMult: 0.75,
    slippery: false,
    hazard: 'plants',
    bossPool: ['maw'],
    levelWidth: 140,
    powerupX: null,
  },
  {
    name: 'THE MINES of DEATH!!!!!!',
    subtitle: 'LIGHTS OUT',
    enemySpeedMult: 1.2,
    enemyShootMult: 0.8,
    slippery: false,
    hazard: 'darkness',
    bossPool: ['titan'],
    miniBosses: [
      { section: 2, type: 'driller', pickup: 'spread' },
      { section: 4, type: 'sentry', pickup: 'missile' },
    ],
    levelWidth: 140,
    powerupX: null,
  },
];

export const BOSS_NAMES: Record<BossType, string> = {
  mech: 'SIEGE ENGINE',
  brute: 'VOID CRUSHER',
  drone: 'DEATH WING',
  wyrm: 'MAGMA WYRM',
  overlord: 'CRYO OVERLORD',
  maw: 'VENOM MAW',
  titan: 'GEODE TITAN',
};

export const BOSS_HP: Record<BossType, number> = {
  mech: 36,
  brute: 34,
  drone: 24,
  wyrm: 40,
  overlord: 48,
  maw: 44,
  titan: 50,
};
