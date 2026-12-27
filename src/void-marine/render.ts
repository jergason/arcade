import { DASH_COOLDOWN, FLOOR, GAME_H, GAME_W, MAX_HP, TILE, feel } from './constants';
import { BOSS_HP, BOSS_NAMES } from './levels';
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
const metal = [
  ['#18204a', '#39396b', '#615590', '#afa5dc', '#69f1ed'],
  ['#2d1635', '#662745', '#a54644', '#ed9156', '#ffd76b'],
  ['#11234f', '#265796', '#538dc7', '#abddff', '#ebffff'],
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
  return { ground: tile(false, false), strip: tile(false, true), platform: tile(true, false) };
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
  print(c, 'X' + progress.lives, 149, 20, white, 2);
  print(c, 'DASH', 24, 41, p.cooldown ? '#a4a2c4' : mint, 1);
  rect(c, '#383360', 56, 41, 123, 7);
  rect(c, p.cooldown ? '#8181b5' : mint, 56, 41, 123 * (1 - p.cooldown / DASH_COOLDOWN), 7);

  const bar = b ? b.hp / BOSS_HP[b.type] : run.player.x / run.layout.bossArenaX;
  panel(252, 296);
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
      rect(c, '#eee9ff', 270 + (x / run.layout.bossArenaX) * 260, 40, 2, 9);
  print(c, 'SCORE', 618, 19, '#c8bfff', 1);
  print(c, String(progress.score).padStart(6, '0'), 774, 29, gold, 3, 'right', true);
  if (run.combo >= 2) {
    print(c, 'X' + run.combo, 618, 32, mint, 2, 'left', true);
    rect(c, mint, 618, 50, (32 * run.chain) / 2400, 2);
  }
  if (p.spread || progress.doubleJump) {
    const label =
      (progress.doubleJump ? 'JUMP X2' : '') +
      (p.spread ? '  TRIPLE ' + Math.ceil(p.spread / 1000) + 'S' : '');
    rect(c, dark, 12, 64, label.trim().length * 12 + 18, 26);
    print(c, label.trim(), 22, 70, p.spread ? gold : mint);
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
      ? 'NEXT   ' + (progress.level === 0 ? 'LAVA DEPTHS' : 'ICE CITADEL')
      : lost
        ? 'SECTOR 0' + (progress.level + 1) + '   ' + run.theme.name
        : 'LIFE BONUS   +' + progress.lives * 500;
  print(c, detail, 400, 202, '#c4bde3', 2, 'center');
  button(c, paused ? 'RESUME' : cleared ? 'CONTINUE' : 'PLAY AGAIN', 400, 249, 272);
  print(c, 'QUIT TO TITLE', 400, 336, '#d3d0f2', 2, 'center');
}

export function renderer(run: Run) {
  const sky = scenery(run.progress.level);
  const sprites = createTextures();
  const tiles = terrain(run.progress.level);
  const ground = new Set(run.layout.tiles.filter((t) => t.type === 'ground').map((t) => t.x));
  return (c: Paint, paused: boolean) => {
    const { time: t, player: p, boss: b } = run;
    const camera = Math.round(run.camera);
    const shake = effects.getAttribute('aria-pressed') === 'true';
    const flash = shake || !feel.enabled;
    const warningTime = flash ? t : 0;
    const quake = shake && run.shake > 0 ? Math.sin(t * 0.15) * run.shake * 0.018 : 0;
    sky(c, camera, t);
    c.save();
    c.translate(-camera + Math.round(quake), Math.round(-quake));
    for (const tile of run.layout.tiles) {
      const x = tile.x * TILE,
        y = tile.y * TILE;
      if (x < camera - TILE || x > camera + GAME_W || tile.y === 13) continue;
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
        const label = item.type === 'double_jump' ? 'JUMP X2' : item.type === 'repair' ? 'REPAIR' : 'TRIPLE';
        const center = clamp(item.x, camera + 49, camera + GAME_W - 49);
        rect(c, ink, center - 48, y - 43, 96, 22);
        print(c, label, center, y - 39, item.type === 'double_jump' ? mint : gold, 2, 'center');
      }
      drawSprite(c, sprites.loot[item.type][0], item.x, y);
    }

    for (const e of run.enemies) {
      if (e.x < camera - 30 || e.x > camera + 830) continue;
      const walk = e.type === 'grunt' ? Math.sin(t * 0.018) * 2 : 0;
      drawSprite(c, sprites.enemies[e.type][flash && e.flash ? 1 : 0], e.x, e.y + walk, e.dir);
      if (e.next < 390) warning(c, e.x, e.y - 40, warningTime);
    }
    drawIcicles(c, run, sprites.icicle, warningTime);
    if (b && b.hp) {
      const strike = b.strike;
      if (strike.type !== 'ready') {
        const cold = b.type === 'overlord';
        const warningColor = cold ? '#74cef9' : '#ff8364';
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
          rect(c, cold ? '#a4fdff' : '#ffcc49', x - 28, 60, 56, FLOOR - 60);
          for (let y = 60; y < FLOOR; y += 4) {
            const w = 18 + Math.sin(y * 0.15 + t * 0.04) * 7;
            rect(c, '#fffce5', x - w, y, 2 * w, 4);
          }
        }
      }
      drawSprite(
        c,
        sprites.bosses[b.type][flash && b.flash ? 1 : 0],
        b.x,
        b.y,
        b.type === 'wyrm' && p.x > b.x ? -1 : 1,
        4,
      );
      if (b.next < 395) warning(c, b.x, b.y - b.ry - 24, warningTime);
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
    if (run.phase.type !== 'lost' && run.phase.type !== 'respawning') {
      const frame = !p.grounded ? 4 : Math.abs(p.vx) > 20 ? Math.floor(t / 84) % 4 : 0;
      if (p.dash) {
        for (let i = 1; i <= 4; i++) {
          c.globalAlpha = 0.54 - i * 0.1;
          drawSprite(c, sprites.player[frame], p.x - 15 * i * p.facing, p.y, p.facing);
        }
      }
      const shieldAlpha = flash ? (t % 125 < 54 ? 0.42 : 1) : 0.7;
      c.globalAlpha = p.shield ? shieldAlpha : 1;
      drawSprite(c, sprites.player[frame], p.x, p.y - 1, p.facing);
      c.globalAlpha = 1;
      if (p.chill) rect(c, '#75dbff66', p.x - 16, p.y - 19, 32, 36);
      if (feel.enabled && !p.dash && (p.cooldown || p.dashReadyMs)) {
        const y = p.y + 20;
        rect(c, ink, p.x - 13, y, 26, 6);
        rect(c, '#49426f', p.x - 11, y + 2, 22, 2);
        rect(c, mint, p.x - 11, y + 2, 22 * (1 - p.cooldown / DASH_COOLDOWN), 2);
        if (p.dashReadyMs) {
          for (const side of [-1, 1]) rect(c, mint, p.x + side * 13 - 1, y, 2, 6);
        }
      }
      if (flash && p.reload > 96) {
        rect(c, gold, p.x + p.facing * 28 - 4, p.y - 11, 8, 16);
        rect(c, white, p.x + p.facing * 29 - 8, p.y - 6, 16, 6);
      }
    }
    for (const s of run.shots) {
      if (s.kind === 'bolt') {
        rect(c, '#09ccc0', s.x - 9, s.y - 3, 18, 6);
        rect(c, '#ecffcf', s.x - 6, s.y - 2, 12, 4);
      } else {
        rect(c, ink, s.x - 6, s.y - 6, 12, 12);
        rect(c, s.kind === 'ice' ? '#36c5ff' : '#ff3946', s.x - 5, s.y - 7, 10, 14);
        rect(c, s.kind === 'ice' ? '#36c5ff' : '#ff3946', s.x - 7, s.y - 5, 14, 10);
        rect(c, s.kind === 'ice' ? white : '#ffea67', s.x - 3, s.y - 3, 6, 6);
      }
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
    for (const pr of run.particles) {
      const size = pr.time > 130 ? 5 : 3;
      rect(c, pr.color, pr.x, pr.y, size, size);
    }
    for (const cap of run.captions) {
      c.globalAlpha = Math.min(1, cap.time / 200);
      print(c, cap.text, cap.x + 2, cap.y + 2, ink, 2, 'center', true);
      print(c, cap.text, cap.x, cap.y, cap.color, 2, 'center', true);
    }
    c.restore();
    c.globalAlpha = 1;
    hud(c, run);
    overlay(c, run, paused);
  };
}
