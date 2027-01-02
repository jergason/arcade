import {
  DASH_COOLDOWN,
  FLAME_LIFE,
  FLAME_MAX_FUEL,
  FLOOR,
  FRAGILE_BREAK_TIME,
  FRAGILE_REFORM_PREVIEW,
  GAME_H,
  GAME_W,
  MAX_HP,
  PLANT_BREAKOUT_HITS,
  PLANT_EMERGE_TIME,
  PLANT_RETREAT_TIME,
  TICKS_PER_SECOND,
  TILE,
} from './constants';
import { BOSS_HP, BOSS_NAMES, LEVELS } from './levels';
import { ENEMY_STATS, isMiniBoss, type Loot } from './levelgen';
import { mineLighting, mineScenery } from './mine';
import { drawFissure, drawTitan } from './titan';
import { clamp } from './boss';
import { layer, polygon, print, rect, type Paint } from './pixels';
import { scenery } from './scenery';
import { createTextures } from './textures';
import type { Run } from './run';
import { button, effects } from './ui';

const ink = '#100e29',
  gold = '#ffce60',
  mint = '#69ffed',
  white = '#faf3ff';
const pickupLabels: Record<Exclude<Loot, 'crystal'>, [string, string]> = {
  bonus_life: ['+1 LIFE', gold],
  double_jump: ['JUMP X2', mint],
  repair: ['REPAIR', gold],
  flamethrower: ['FLAME', '#ff9b4a'],
  missile: ['MISSILE', '#ff706b'],
  spread: ['TRIPLE', gold],
};
const metal = [
  ['#18204a', '#39396b', '#615590', '#afa5dc', '#69f1ed'],
  ['#2d1635', '#662745', '#a54644', '#ed9156', '#ffd76b'],
  ['#11234f', '#265796', '#538dc7', '#abddff', '#ebffff'],
  ['#0e2420', '#1d4c3b', '#337d51', '#7dd368', '#d2ff7a'],
  ['#271c34', '#583044', '#9d5747', '#dc8847', '#ffd575'],
];

function terrain(level: number) {
  const [dark, base, mid, edge, light] = metal[level];
  const tile = (platform: boolean, stripe: boolean) =>
    layer(32, platform ? 16 : 66, (c) => {
      rect(c, ink, 0, 0, 32, 66);
      if (!platform) {
        rect(c, dark, 1, 12, 30, 54);
        rect(c, base, 2, 20, 28, 30);
        rect(c, ink, 4, 22, 24, 26);
        for (let j = 0; j < 5; j++) {
          rect(c, dark, 6, 24 + j * 5, 20, 3);
          rect(c, base, 6, 24 + j * 5, 20, 1);
        }
        rect(c, base, 0, 54, 32, 3);
        rect(c, ink, 0, 57, 32, 2);
        rect(c, base, 2, 60, 3, 3);
        rect(c, base, 27, 60, 3, 3);
        if (stripe) {
          rect(c, ink, 4, 22, 24, 26);
          for (let i = 0; i < 3; i++) {
            rect(c, base, 7 + i * 7, 25, 4, 18);
            rect(c, light, 7 + i * 7, 25, 4, 6);
          }
        }
      }
      rect(c, base, 0, 1, 32, 12);
      rect(c, mid, 1, 2, 30, 8);
      rect(c, edge, 0, 0, 32, 3);
      rect(c, light, 1, 0, 30, 2);
      rect(c, dark, 1, 9, 30, 4);
      rect(c, ink, 4, 5, 2, 2);
      rect(c, ink, 26, 5, 2, 2);
      if (platform) rect(c, light, 9, 6, 14, 4);
      else rect(c, base, 9, 5, 14, 2);
    });
  const fragile = layer(32, 16, (c) => {
    rect(c, ink, 0, 0, 32, 14);
    rect(c, ink, 2, 14, 28, 2);
    rect(c, dark, 1, 2, 30, 10);
    // Diagonal energy-lattice segments so fragile spans read unmistakably as unstable.
    for (let i = 0; i < 4; i++) {
      const sx = 2 + i * 7;
      rect(c, base, sx, 3, 6, 8);
      rect(c, mid, sx + 1, 4, 4, 5);
      rect(c, light, sx + 2, 5, 2, 3);
    }
    rect(c, edge, 0, 0, 32, 3);
    rect(c, light, 1, 0, 30, 2);
    rect(c, white, 5, 0, 8, 1);
    rect(c, white, 19, 0, 8, 1);
    // Underside emitter nodes and center stress seam.
    rect(c, light, 6, 12, 4, 2);
    rect(c, light, 22, 12, 4, 2);
    rect(c, ink, 15, 2, 2, 10);
    rect(c, light, 15, 4, 2, 3);
  });
  return { ground: tile(false, false), strip: tile(false, true), platform: tile(true, false), fragile };
}

function drawSprite(c: Paint, img: HTMLCanvasElement, x: number, y: number, dir = 1, scale = 2) {
  c.save();
  c.translate(Math.round(x), Math.round(y));
  c.scale(dir * scale, scale);
  c.drawImage(img, -Math.floor(img.width / 2), -Math.floor(img.height / 2));
  c.restore();
}

function warning(c: Paint, x: number, y: number, t: number) {
  rect(c, ink, x - 5, y - 4, 10, 23);
  print(c, '!', x, y, t % 200 < 100 ? '#ff5c64' : gold, 2, 'center', true);
}

function drawIcicles(c: Paint, run: Run, sprite: HTMLCanvasElement, warningTime: number) {
  const { icicles: wave, time: t } = run;
  if (wave.type === 'waiting') return;
  for (const { x, y } of wave.targets) {
    if (wave.type === 'warning') {
      warning(c, x, 101, warningTime);
      polygon(c, '#98fffb', x - 9, 122, x + 9, 122, x, 130);
      rect(c, '#64f8fa18', x - 10, 132, 20, y - 132);
      for (let i = 0; i < 5; i++) {
        const offset = (i / 5 + t / 700) % 1;
        rect(c, '#abffff', x + (i % 2 ? 4 : -6), 132 + offset * (y - 138), 2, 5);
      }
    } else {
      rect(c, '#79eeff66', x - 6, wave.y - 40, 3, 26);
      rect(c, '#bcffffaa', x + 3, wave.y - 31, 2, 16);
      drawSprite(c, sprite, x, wave.y);
    }
    for (const side of [-1, 1]) {
      const edge = x + side * 20;
      rect(c, ink, edge - 3, y - 12, 6, 12);
      rect(c, ink, edge - side * 3 - 6, y - 6, 12, 6);
      rect(c, gold, edge - 1, y - 10, 2, 8);
      rect(c, gold, edge - side * 3 - 4, y - 4, 8, 2);
    }
  }
}

const touchControls = window.matchMedia('(pointer: coarse), (hover: none)');

function hud(c: Paint, run: Run) {
  const { player: p, progress, boss: b } = run;
  const dark = '#0c0b24ed';
  const panel = (x: number, w: number) => {
    rect(c, dark, x, 11, w, 47);
    rect(c, '#444171', x, 58, w, 2);
    rect(c, '#666299', x, 11, 3, 47);
  };
  panel(12, 184);
  panel(604, 184);
  // Health, spare suits, and dash recharge.
  rect(c, '#ff6474', 23, 24, 14, 6);
  rect(c, '#ff6474', 27, 20, 6, 14);
  for (let i = 0; i < MAX_HP; i++) {
    const active = i < p.hp;
    rect(c, active ? '#ed415c' : '#393252', 44 + 19 * i, 20, 16, 14);
    rect(c, active ? '#ff8584' : '#554667', 44 + 19 * i, 20, 16, 4);
  }
  const seconds = Math.ceil(progress.bonusLifeTicks / TICKS_PER_SECOND);
  print(c, 'X' + run.lives, 149, 20, seconds ? gold : white, 2);
  if (seconds) print(c, seconds + 'S', 160, 38, gold, 2, 'center');
  const dashWidth = seconds ? 78 : 123;
  print(c, 'DASH', 24, 41, p.cooldown ? '#a4a2c4' : mint, 1);
  rect(c, '#383360', 56, 41, dashWidth, 7);
  rect(c, p.cooldown ? '#8181b5' : mint, 56, 41, dashWidth * (1 - p.cooldown / DASH_COOLDOWN), 7);

  const bar = b ? b.hp / BOSS_HP[b.type] : run.player.x / run.sectorWidth;
  const mines = run.theme.hazard === 'darkness';
  if (mines && !b) panel(210, 380);
  else panel(252, 296);
  print(
    c,
    b ? BOSS_NAMES[b.type] : '0' + (progress.level + 1) + '  ' + run.theme.name,
    400,
    20,
    b ? '#ff9181' : white,
    2,
    'center',
    true,
  );
  rect(c, '#383360', 270, 41, 260, 7);
  rect(c, b ? '#ff5265' : mint, 270, 41, 260 * clamp(bar, 0, 1), 7);
  if (!b)
    for (const x of run.layout.checkpoints)
      rect(c, '#eee9ff', 270 + (x / run.sectorWidth) * 260, 40, 2, 9);
  print(c, 'SCORE', 618, 19, '#c8bfff', 1);
  print(c, String(progress.score).padStart(6, '0'), 774, 29, gold, 3, 'right', true);
  if (run.combo >= 2) {
    print(c, 'X' + run.combo, 618, 32, mint, 2, 'left', true);
    rect(c, mint, 618, 50, (32 * run.chain) / 2400, 2);
  }
  const hasFlame = p.flameFuel > 0;
  const hasMissile = p.missiles > 0;
  if (mines || p.spread || progress.doubleJump || hasFlame || hasMissile) {
    let x = 12;
    const tag = (text: string, color: string, extraW = 0) => {
      const w = text.length * 12 + 18 + extraW;
      rect(c, dark, x, 64, w, 26);
      print(c, text, x + 10, 70, color);
      const startX = x + 10 + text.length * 12 + 6;
      x += w + 6;
      return startX;
    };
    if (progress.doubleJump) tag('JUMP X2', mint);
    if (mines) {
      if (touchControls.matches) tag(run.lamp ? 'LAMP ON' : 'LAMP OFF', gold);
      else {
        const keyX = x + 6;
        tag(run.lamp ? '  LOWER LAMP' : '  RAISE LAMP', gold);
        rect(c, gold, keyX, 68, 18, 18);
        print(c, 'E', keyX + 4, 70, ink);
      }
      if (run.lamp) {
        tag('PISTOL', white);
        return;
      }
    }
    if (p.weapon === 'flamethrower' && hasFlame) {
      const bx = tag('FLAME', '#ff9b4a', 72);
      rect(c, '#383360', bx, 72, 64, 10);
      rect(c, '#ff7b29', bx, 72, 64 * clamp(p.flameFuel / FLAME_MAX_FUEL, 0, 1), 10);
      rect(c, '#ffe066', bx, 72, 64 * clamp(p.flameFuel / FLAME_MAX_FUEL, 0, 1), 3);
    } else if (p.weapon === 'missile' && hasMissile) {
      tag('MISSILE X1', '#ff706b');
    }
    if (p.spread) tag('TRIPLE ' + Math.ceil(p.spread / 1000) + 'S', gold);
    if (p.weapon !== 'missile' && hasMissile) tag('MISSILE X1', '#c76c74');
    if (p.weapon !== 'flamethrower' && hasFlame) {
      const bx = tag('FLAME', '#b87a56', 44);
      rect(c, '#383360', bx, 73, 36, 8);
      rect(c, '#d97a41', bx, 73, 36 * clamp(p.flameFuel / FLAME_MAX_FUEL, 0, 1), 8);
    }
  }
}

function overlay(c: Paint, run: Run, paused: boolean) {
  const { phase, progress } = run;
  if (!paused && phase.type === 'respawning') {
    rect(c, '#0e0d26cc', 242, 179, 316, 60);
    print(c, 'REDEPLOYING', 400, 198, mint, 3, 'center', true);
    return;
  }
  const cleared = phase.type === 'cleared',
    lost = phase.type === 'lost';
  if (!paused && !cleared && !lost && phase.type !== 'won') return;
  rect(c, '#090720bb', 0, 0, GAME_W, GAME_H);
  rect(c, '#5f5494', 139, 75, 522, 306);
  rect(c, ink, 142, 78, 516, 300);
  const headline = paused ? 'PAUSED' : cleared ? 'SECTOR CLEAR' : lost ? 'GAME OVER' : 'MISSION COMPLETE';
  print(c, headline, 400, 114, lost ? '#ff687b' : mint, 4, 'center', true);
  print(c, 'SCORE ' + progress.score + '   KILLS ' + progress.kills, 400, 166, gold, 2, 'center');
  const detail = paused
    ? 'DASH THROUGH ENEMIES TO RECHARGE'
    : cleared
      ? 'NEXT   ' + (LEVELS[progress.level + 1]?.name ?? '')
      : lost
        ? 'SECTOR 0' + (progress.level + 1) + '   ' + run.theme.name
        : 'LIFE BONUS   +' + progress.lives * 500;
  print(c, detail, 400, 202, '#c4bde3', 2, 'center');
  button(c, paused ? 'RESUME' : cleared ? 'CONTINUE' : 'PLAY AGAIN', 400, 249, 272);
  print(c, 'QUIT TO TITLE', 400, 336, '#d3d0f2', 2, 'center');
}

export function renderer(run: Run, { menus = true } = {}) {
  const mines = run.theme.hazard === 'darkness';
  const sky = mines ? mineScenery(run) : scenery(run.progress.level);
  const shadows = mines ? mineLighting(run) : null;
  const sprites = createTextures();
  const tiles = terrain(run.progress.level);
  const glow = metal[run.progress.level][4];
  const ground = new Set(run.layout.tiles.filter((t) => t.type === 'ground').map((t) => t.x));
  const fragileCoords = new Set(run.fragiles.map((f) => f.x + ',' + f.y));
  return (c: Paint, paused = false) => {
    const { time: t, player: p, boss: b } = run;
    const camera = Math.round(run.camera);
    const effectsEnabled = effects.getAttribute('aria-pressed') === 'true';
    const warningTime = effectsEnabled ? t : 0;
    const quake = effectsEnabled && run.shake > 0 ? Math.sin(t * 0.15) * run.shake * 0.018 : 0;
    sky(c, camera, t);
    c.save();
    c.translate(-camera + Math.round(quake), Math.round(-quake));
    for (const tile of run.layout.tiles) {
      const x = tile.x * TILE,
        y = tile.y * TILE;
      if (x < camera - TILE || x > camera + GAME_W || tile.y === 13 || tile.type === 'fragile') continue;
      if (tile.type === 'arena_wall') {
        c.drawImage(tiles.ground, x, y);
        rect(c, '#fa6d6d', x + 2, y + 1, 4, 24);
      } else if (tile.type === 'platform') c.drawImage(tiles.platform, x, y);
      else {
        c.drawImage(tile.x % 5 === 1 ? tiles.strip : tiles.ground, x, y);
        if (!ground.has(tile.x - 1) || !ground.has(tile.x + 1)) {
          for (let i = 0; i < 4; i++)
            polygon(
              c,
              gold,
              x + i * 8,
              y + 4,
              x + i * 8 + 5,
              y + 4,
              x + i * 8 + 2,
              y + 11,
              x + i * 8 - 3,
              y + 11,
            );
        }
      }
    }
    for (const ft of run.fragiles) {
      const x = ft.x * TILE,
        y = ft.y * TILE;
      if (x < camera - TILE || x > camera + GAME_W) continue;
      const leftEnd = !fragileCoords.has(ft.x - 1 + ',' + ft.y);
      const rightEnd = !fragileCoords.has(ft.x + 1 + ',' + ft.y);
      if (ft.state === 'broken') {
        // Subtle ghost blueprint + converging hard-light reform animation.
        if (leftEnd) {
          rect(c, ink, x - 2, y - 1, 5, 16);
          rect(c, glow + '55', x - 1, y + 1, 3, 12);
        }
        if (rightEnd) {
          rect(c, ink, x + TILE - 3, y - 1, 5, 16);
          rect(c, glow + '55', x + TILE - 2, y + 1, 3, 12);
        }
        if (ft.timer <= FRAGILE_REFORM_PREVIEW) {
          const prog = 1 - clamp(ft.timer / FRAGILE_REFORM_PREVIEW, 0, 1);
          const span = Math.max(2, Math.round(16 * prog));
          c.globalAlpha = 0.35 + prog * 0.65;
          rect(c, glow, x, y, span, 3);
          rect(c, glow, x + TILE - span, y, span, 3);
          rect(c, glow + '44', x, y + 3, span, 8);
          rect(c, glow + '44', x + TILE - span, y + 3, span, 8);
          if (prog > 0.7 && t % 80 < 40) rect(c, white, x + 2, y + 1, TILE - 4, 2);
          c.globalAlpha = 1;
        } else {
          for (let dx = 4; dx < TILE - 4; dx += 8) rect(c, glow + '33', x + dx, y + 1, 4, 2);
        }
        continue;
      }
      const cracking = ft.state === 'cracking' && ft.delay <= 0;
      const stress = cracking ? 1 - clamp(ft.timer / FRAGILE_BREAK_TIME, 0, 1) : 0;
      const sag = (ft.sag > 0 ? Math.ceil((ft.sag / 140) * 3) : 0) + (stress > 0.65 ? 1 : 0);
      const jx =
        effectsEnabled && stress > 0.35
          ? Math.round(Math.sin(t * 0.28 + ft.x * 9) * (stress > 0.72 ? 2 : 1))
          : 0;
      const dx = x + jx;
      const dy = y + sag;
      c.drawImage(tiles.fragile, dx, dy);
      if (leftEnd) {
        rect(c, ink, dx - 2, dy - 1, 5, 16);
        rect(c, cracking && stress > 0.65 ? '#ff5964' : glow, dx - 1, dy + 1, 3, 12);
      }
      if (rightEnd) {
        rect(c, ink, dx + TILE - 3, dy - 1, 5, 16);
        rect(c, cracking && stress > 0.65 ? '#ff5964' : glow, dx + TILE - 2, dy + 1, 3, 12);
      }
      if (cracking) {
        const tint =
          stress > 0.72
            ? t % 80 < 40
              ? '#fff7d499'
              : '#ff435688'
            : stress > 0.38
              ? '#ffbe4455'
              : '#ffffff28';
        rect(c, tint, dx + 1, dy + 1, TILE - 2, 11);
        // Progressive fracture web splitting the plate from impact center outward.
        rect(c, ink, dx + 15, dy + 1, 2, 5);
        rect(c, ink, dx + 13, dy + 5, 2, 6);
        rect(c, white, dx + 16, dy + 2, 1, 4);
        if (stress > 0.35) {
          rect(c, ink, dx + 17, dy + 4, 4, 2);
          rect(c, ink, dx + 20, dy + 6, 3, 5);
          rect(c, gold, dx + 18, dy + 5, 3, 1);
        }
        if (stress > 0.68) {
          rect(c, ink, dx + 9, dy + 4, 4, 2);
          rect(c, ink, dx + 7, dy + 6, 3, 6);
          rect(c, '#ff5964', dx + 3, dy + 1, TILE - 6, 2);
        }
      } else if (ft.state === 'cracking' && ft.delay > 0) {
        // Approaching domino ripple telegraph flash.
        rect(c, '#fff6bd44', dx + 1, dy + 1, TILE - 2, 3);
      } else {
        // Subtle idle energy pulse along the intact bridge so it catches the eye.
        const pulse = Math.floor((t * 0.04 + ft.x * 5) % (TILE - 6));
        rect(c, white, dx + 2 + pulse, dy + 1, 4, 1);
      }
    }
    for (const x of run.layout.checkpoints) {
      rect(c, ink, x - 5, FLOOR - 62, 10, 62);
      rect(c, '#73669e', x - 2, FLOOR - 62, 4, 62);
      rect(c, ink, x - 10, FLOOR - 68, 20, 20);
      rect(c, run.checkpoint >= x ? mint : gold, x - 6, FLOOR - 64, 12, 12);
    }
    for (const item of run.items) {
      if (item.x < camera - 20 || item.x > camera + 820) continue;
      const y = item.y + Math.sin(t * 0.005 + item.x * 0.02) * 4;
      if (item.type !== 'crystal') {
        const [label, color] = pickupLabels[item.type];
        const center = clamp(item.x, camera + 49, camera + GAME_W - 49);
        rect(c, ink, center - 48, y - 43, 96, 22);
        print(c, label, center, y - 39, color, 2, 'center');
      }
      drawSprite(c, sprites.loot[item.type][0], item.x, y);
    }

    for (const pl of run.plants) {
      if (pl.x < camera - 48 || pl.x > camera + GAME_W + 48) continue;
      const plantFlash = effectsEnabled && pl.flash ? 1 : 0;
      if (pl.state === 'burrowed') {
        drawSprite(c, sprites.plants.burrowed[0], pl.x, FLOOR - 5);
        if (Math.sin(t * 0.008 + pl.x) > 0.35) {
          rect(c, '#b7ff66', pl.x - 4, FLOOR - 11, 2, 2);
          rect(c, '#ee5ad2', pl.x + 3, FLOOR - 10, 2, 2);
        }
      } else if (pl.state === 'emerging' || pl.state === 'retreating') {
        const prog =
          pl.state === 'emerging'
            ? 1 - clamp(pl.timer / PLANT_EMERGE_TIME, 0, 1)
            : clamp(pl.timer / PLANT_RETREAT_TIME, 0, 1);
        const rumble = effectsEnabled && pl.state === 'emerging' ? Math.sin(t * 0.14) * 2 : 0;
        const img = sprites.plants.open[plantFlash];
        const drawH = Math.max(4, Math.round(img.height * prog));
        c.drawImage(
          img,
          0,
          0,
          img.width,
          drawH,
          Math.round(pl.x - img.width + rumble),
          Math.round(FLOOR - drawH * 2),
          img.width * 2,
          drawH * 2,
        );
        drawSprite(c, sprites.plants.burrowed[0], pl.x, FLOOR - 5);
        if (pl.state === 'emerging') warning(c, pl.x, FLOOR - 68, warningTime);
      } else if (pl.state === 'open') {
        const sway = Math.sin(t * 0.012 + pl.x) * 2;
        drawSprite(c, sprites.plants.open[plantFlash], pl.x + sway, FLOOR - 20);
      } else if (pl.state === 'eating') {
        const jiggle = effectsEnabled ? (pl.jiggle > 0 ? Math.sin(t * 0.25) * 4 : Math.sin(t * 0.03) * 1.5) : 0;
        drawSprite(c, sprites.plants.eating[plantFlash], pl.x + jiggle, FLOOR - 18);
        const barW = 76;
        const bx = clamp(pl.x, camera + 52, camera + GAME_W - 52);
        rect(c, ink, bx - barW / 2 - 4, FLOOR - 78, barW + 8, 30);
        print(c, 'MASH!', bx, FLOOR - 74, warningTime % 220 < 110 ? gold : mint, 2, 'center', true);
        rect(c, '#383360', bx - barW / 2, FLOOR - 56, barW, 6);
        rect(
          c,
          '#7dff6b',
          bx - barW / 2,
          FLOOR - 56,
          barW * clamp(pl.struggle / PLANT_BREAKOUT_HITS, 0, 1),
          6,
        );
      }
    }
    for (const e of run.enemies) {
      if (e.x < camera - 30 || e.x > camera + 830) continue;
      const walk = e.type === 'grunt' ? Math.sin(t * 0.018) * 2 : 0;
      drawSprite(c, sprites.enemies[e.type][effectsEnabled && e.flash ? 1 : 0], e.x, e.y + walk, e.dir);
      if (e.next < 390 && !isMiniBoss(e.type)) warning(c, e.x, e.y - 40, warningTime);
    }
    drawIcicles(c, run, sprites.icicle, warningTime);
    if (b && b.hp) {
      const strike = b.strike;
      if (strike.type === 'fissure') drawFissure(c, b);
      else if (strike.type === 'target' || strike.type === 'blast') {
        const cold = b.type === 'overlord';
        const vine = b.type === 'maw';
        const warningColor = cold ? '#74cef9' : vine ? '#6eff63' : '#ff8364';
        const x = strike.x;
        if (strike.type === 'target') {
          rect(c, warningColor + '40', x - 38, 63, 76, FLOOR - 63);
          for (let y = 70; y < FLOOR - 5; y += 18) {
            rect(c, warningColor, x - 38, y, 3, 10);
            rect(c, warningColor, x + 35, y, 3, 10);
          }
          const gap = Math.round((36 * strike.remaining) / 900);
          rect(c, warningColor, x - gap - 2, FLOOR - 5, 4, 5);
          rect(c, warningColor, x + gap - 2, FLOOR - 5, 4, 5);
          warning(c, x, 105, warningTime);
        } else {
          rect(c, warningColor, x - 37, 60, 74, FLOOR - 60);
          rect(c, cold ? '#a4fdff' : vine ? '#ee5ad2' : '#ffcc49', x - 28, 60, 56, FLOOR - 60);
          for (let y = 60; y < FLOOR; y += 4) {
            const w = 18 + Math.sin(y * 0.15 + t * 0.04) * 7;
            rect(c, vine ? '#e5ffbd' : '#fffce5', x - w, y, 2 * w, 4);
          }
        }
      }
      const hit = effectsEnabled && b.flash ? 1 : 0;
      const body = sprites.bosses[b.type][hit];
      if (b.type === 'titan') drawTitan(c, b, body, sprites.titanFist[hit], sprites.titanSmash);
      else drawSprite(c, body, b.x, b.y, b.type === 'wyrm' && p.x > b.x ? -1 : 1, 4);
      if (b.next < 395 && strike.type !== 'fissure') warning(c, b.x, b.y - b.ry - 24, warningTime);
      for (const wall of b.walls) {
        for (let j = 0; j < 3; j++) {
          const y = FLOOR - TILE * (j + 1);
          rect(c, '#284d9d', wall.x - 16, y, 32, 32);
          rect(c, '#7fcdfd', wall.x - 14, y + 1, 28, 27);
          rect(c, '#b9ffff', wall.x - 14, y + 1, 28, 4);
          polygon(c, white, wall.x - 10, y + 8, wall.x + 2, y + 8, wall.x - 10, y + 21);
        }
      }
    }
    if (run.phase.type !== 'lost' && run.phase.type !== 'respawning' && !run.trappedBy) {
      const frame = !p.grounded ? 4 : Math.abs(p.vx) > 20 ? Math.floor(t / 84) % 4 : 0;
      const player = (run.lamp ? sprites.pistol : sprites.player)[frame];
      if (p.dash) {
        for (let i = 1; i <= 4; i++) {
          c.globalAlpha = 0.54 - i * 0.1;
          drawSprite(c, player, p.x - 15 * i * p.facing, p.y, p.facing);
        }
      }
      const shieldAlpha = effectsEnabled ? (t % 125 < 54 ? 0.42 : 1) : 0.7;
      c.globalAlpha = p.shield ? shieldAlpha : 1;
      drawSprite(c, player, p.x, p.y - 1, p.facing);
      if (run.lamp) drawSprite(c, sprites.lamp, p.x - p.facing * 17, p.y - 16, p.facing);
      c.globalAlpha = 1;
      if (p.chill) rect(c, '#75dbff66', p.x - 16, p.y - 19, 32, 36);
      if (!p.dash && (p.cooldown || p.dashReadyMs)) {
        const y = p.y + 20;
        rect(c, ink, p.x - 13, y, 26, 6);
        rect(c, '#49426f', p.x - 11, y + 2, 22, 2);
        rect(c, mint, p.x - 11, y + 2, 22 * (1 - p.cooldown / DASH_COOLDOWN), 2);
        if (p.dashReadyMs) {
          for (const side of [-1, 1]) rect(c, mint, p.x + side * 13 - 1, y, 2, 6);
        }
      }
      if (effectsEnabled && p.muzzleFlashMs && !run.lamp) {
        rect(c, gold, p.x + p.facing * 28 - 4, p.y - 11, 8, 16);
        rect(c, white, p.x + p.facing * 29 - 8, p.y - 6, 16, 6);
      }
    }
    for (const s of run.shots) {
      if (s.kind === 'bolt') {
        rect(c, '#09ccc0', s.x - 9, s.y - 3, 18, 6);
        rect(c, '#ecffcf', s.x - 6, s.y - 2, 12, 4);
      } else if (s.kind === 'pistol') {
        rect(c, '#ff973a', s.x - 4, s.y - 2, 8, 4);
        rect(c, '#fff4b0', s.x - 2, s.y - 1, 5, 2);
      } else if (s.kind === 'flame') {
        const ratio = clamp((s.life ?? 0) / FLAME_LIFE, 0, 1);
        const r = Math.round(6 + (1 - ratio) * 10);
        rect(c, ratio > 0.35 ? '#e83b3b' : '#7a2538', s.x - r, s.y - r, r * 2, r * 2);
        rect(c, ratio > 0.25 ? '#ff8e2b' : '#c94332', s.x - r * 0.72, s.y - r * 0.72, r * 1.44, r * 1.44);
        if (ratio > 0.4) rect(c, '#fff6b0', s.x - r * 0.4, s.y - r * 0.4, r * 0.8, r * 0.8);
      } else if (s.kind === 'missile') {
        const dir = s.vx < 0 ? -1 : 1;
        rect(c, ink, s.x - 13, s.y - 6, 26, 12);
        rect(c, '#dfe5ff', s.x - 8, s.y - 4, 16, 8);
        rect(c, '#ff3b4e', dir > 0 ? s.x + 5 : s.x - 12, s.y - 4, 7, 8);
        rect(c, '#63689a', dir > 0 ? s.x - 11 : s.x + 5, s.y - 6, 5, 12);
        rect(c, '#ff8f2b', dir > 0 ? s.x - 18 : s.x + 12, s.y - 3, 6, 6);
        rect(c, '#fff4a3', dir > 0 ? s.x - 15 : s.x + 12, s.y - 2, 3, 4);
      } else {
        const color = s.kind === 'ice' ? '#36c5ff' : s.kind === 'spore' ? '#57ff5e' : '#ff3946';
        const core = s.kind === 'ice' ? white : s.kind === 'spore' ? '#f8ffba' : '#ffea67';
        rect(c, ink, s.x - 6, s.y - 6, 12, 12);
        rect(c, color, s.x - 5, s.y - 7, 10, 14);
        rect(c, color, s.x - 7, s.y - 5, 14, 10);
        rect(c, core, s.x - 3, s.y - 3, 6, 6);
      }
    }
    for (const ex of run.explosions) {
      const p0 = 1 - ex.time / ex.maxTime;
      const rad = Math.round(ex.radius * (0.35 + p0 * 0.72));
      c.globalAlpha = clamp(1 - p0 * 0.85, 0, 1);
      rect(c, '#ff4d36', ex.x - rad, ex.y - rad * 0.65, rad * 2, rad * 1.3);
      rect(c, '#ff4d36', ex.x - rad * 0.65, ex.y - rad, rad * 1.3, rad * 2);
      const inner = Math.round(rad * 0.68);
      rect(c, '#ffb738', ex.x - inner, ex.y - inner, inner * 2, inner * 2);
      if (p0 < 0.55) {
        const core = Math.round(rad * 0.36);
        rect(c, '#fffbd1', ex.x - core, ex.y - core, core * 2, core * 2);
      }
      c.globalAlpha = 1;
    }
    if (run.theme.hazard === 'lava') {
      const y = Math.min(423, run.lava);
      rect(c, '#c72c29', camera, y, 800, GAME_H - y + 4);
      for (let i = 0; i < 48; i++) {
        const x = camera + i * 17;
        const ripples = (i * 41 - ((t * 0.024) % 98) + 98) % 98;
        rect(c, '#f55026', x, y + 14 + ripples, 9 + (i % 7), 3);
      }
      for (let x = 0; x < 800; x += 8) {
        const top = y + 3 * Math.sin(t / 182 + x * 0.06);
        rect(c, '#ff7b23', camera + x, top, 8, 12);
        rect(c, '#ffe864', camera + x, top, 8, 4);
      }
    }
    for (const d of run.debris) {
      const flip = Math.floor(t / 70 + d.x) % 2 === 0;
      const w = flip ? d.w : d.h;
      const h = flip ? d.h : d.w;
      c.globalAlpha = clamp(d.time / 220, 0, 1);
      rect(c, ink, d.x - w / 2 - 1, d.y - h / 2 - 1, w + 2, h + 2);
      rect(c, d.color, d.x - w / 2, d.y - h / 2, w, h);
      rect(c, d.highlight, d.x - w / 2, d.y - h / 2, w, 2);
    }
    c.globalAlpha = 1;
    for (const pr of run.particles) {
      const size = pr.time > 130 ? 5 : 3;
      rect(c, pr.color, pr.x, pr.y, size, size);
    }
    if (shadows) {
      shadows(c, camera);
      for (const e of run.enemies) {
        if (!isMiniBoss(e.type)) continue;
        if (e.x < camera || e.x > camera + GAME_W) continue;
        const y = e.y - 38;
        rect(c, ink, e.x - 34, y, 68, 8);
        rect(c, '#ff5664', e.x - 32, y + 2, 64 * e.hp / ENEMY_STATS[e.type].hp, 4);
        print(c, e.type.toUpperCase(), e.x, y - 10, '#ffa595', 1, 'center');
        if (e.next < 390) warning(c, e.x + e.dir * 44, y - 8, warningTime);
      }
    }
    for (const cap of run.captions) {
      c.globalAlpha = Math.min(1, cap.time / 200);
      print(c, cap.text, cap.x + 2, cap.y + 2, ink, 2, 'center', true);
      print(c, cap.text, cap.x, cap.y, cap.color, 2, 'center', true);
    }
    c.restore();
    c.globalAlpha = 1;
    hud(c, run);
    if (menus) overlay(c, run, paused);
  };
}
