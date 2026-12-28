export const GAME_W = 800;
export const GAME_H = 450;
export const TILE = 32;
export const FLOOR = TILE * 12;
export const STEP = 1000 / 60;
export const GRAVITY = 1290;
export const PLAYER_SPEED = 244;
export const JUMP_VEL = -556;
export const BULLET_SPEED = 660;
export const ENEMY_SPEED = 76;
export const FIRE_RATE = 75;
export const MAX_LIVES = 3;
export const MAX_HP = 5;
export const COYOTE_TIME = 100;
export const JUMP_BUFFER = 125;
export const DASH_TIME = 150;
export const DASH_COOLDOWN = 1000;
export const FLAME_MAX_FUEL = 100;
export const FLAME_COST = 2.5;
export const FLAME_RATE = 60;
export const FLAME_SPEED = 370;
export const FLAME_LIFE = 340;
export const MISSILE_SPEED = 500;
export const MISSILE_BLAST_RADIUS = 208;
export const MISSILE_BOSS_DAMAGE = 9;
export const PLANT_EMERGE_TIME = 460;
export const PLANT_OPEN_TIME = 2200;
export const PLANT_CHEW_TIME = 1050;
export const PLANT_BREAKOUT_HITS = 4;
export const FRAGILE_BREAK_TIME = 680;
export const FRAGILE_RIPPLE_DELAY = 115;
export const FRAGILE_RESPAWN_TIME = 2800;
export const FRAGILE_REFORM_PREVIEW = 650;

// Open /void-marine/?feel=off to compare with the original controls and camera.
export const feel = {
  enabled:
    new URLSearchParams(globalThis.location?.search).get("feel") !== "off",
  runAccelPxPerSec2: 3300,
  brakePxPerSec2: 5100,
  turnAccelPxPerSec2: 7400,
  shortHopVelocityPxPerSec: -336,
  dashBufferMs: 110,
  fireBufferMs: 85,
  dashReadyCueMs: 220,
  arenaEntryPx: 56,
  arenaPanRatio: 1.45,
};
