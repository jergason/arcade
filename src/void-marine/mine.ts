import { FLOOR, GAME_H, GAME_W } from './constants';
import { titanFists } from './titan';
import { isMiniBoss, mineDarkness } from './levelgen';
import { layer, polygon, print, randomSequence, rect, type Paint } from './pixels';
import type { Run } from './run';

const shale = '#17182c';
const posts = [26, 226];
const beamOffset = (camera: number) => Math.round(camera * 0.37) % 400;

function minehead(c: Paint) {
  const sky = ['#523964', '#965075', '#dc7268', '#ffa062', '#ffce80'];
  sky.forEach((color, i) => rect(c, color, 0, i * 18, 206, 18));
  for (let y = -29; y <= 29; y++) {
    const r = Math.sqrt(29 ** 2 - y * y);
    if (y < 6 || y % 5) rect(c, '#ffecaf', 79 - r, y + 60, 2 * r);
  }
  polygon(c, '#9b5361', 0, 48, 24, 74, 58, 61, 84, 81, 136, 50, 180, 83, 180, 114, 0, 98);
  polygon(c, '#513350', 0, 70, 23, 59, 52, 87, 93, 75, 112, 90, 158, 62, 183, 119, 144, 130, 0, 112);
  for (const x of [19, 96]) {
    for (let y = 50; y < 96; y++) {
      const lean = (y - 50) * 0.21;
      rect(c, shale, x - lean, y, 3);
      rect(c, shale, x + 8 + lean, y, 3);
      rect(c, shale, x + 5 + Math.sin(y * 0.28) * (lean + 4), y, 2);
    }
    rect(c, shale, x - 4, 48, 19, 4);
    rect(c, shale, x, 39, 12, 9);
    rect(c, '#de7467', x + 2, 41, 8, 3);
    rect(c, shale, x + 4, 33, 2, 7);
    rect(c, '#ffcf67', x + 4, 32, 2, 2);
    for (let i = 0; i < 77; i++) rect(c, shale, x + i, 41 + 11 * Math.sin((i * Math.PI) / 77), 1);
  }
  polygon(c, shale, 0, 96, 110, 96, 141, 128, 180, 128, 193, 164, 203, 194, 0, 200);
  polygon(c, '#332538', 0, 102, 96, 102, 87, 134, 43, 153, 0, 201);
  for (let x = 0; x < 90; x += 22) {
    polygon(c, '#4c2a40', x, 102, x + 19, 102, x + 6, 113 + (x % 17));
    rect(c, '#75404b', x, 103, 13, 2);
  }
  polygon(c, shale, 127, 0, 246, 0, 193, 121, 182, 100, 173, 102, 152, 63, 134, 54);
  polygon(c, '#46334b', 128, 0, 168, 0, 157, 38, 163, 73, 135, 52);
  polygon(c, '#a04f53', 128, 0, 135, 32, 153, 63, 132, 52);
  for (const x of [163, 196]) rect(c, '#080e20', x, 36, 2, 28);
  rect(c, '#0d1124', 153, 62, 54, 17);
  rect(c, '#ed9952', 154, 63, 52, 15);
  rect(c, '#362236', 155, 64, 50, 13);
  print(c, 'SHAFT 05', 180, 67, '#ffd783', 1, 'center');
}

function tunnel(c: Paint) {
  const rnd = randomSequence(612);
  rect(c, '#305061', 0, 0, 400, 225);
  for (const [base, edge] of [['#25354b', '#3a6070'], ['#191c35', '#2c3d53']]) {
    for (let x = -32; x < 400; x += 26) {
      const h = 78 + rnd() * 99;
      polygon(c, base, x, 225, x + 16, h, x + 36, h - 12, x + 50, 225);
      polygon(c, edge, x + 16, h, x + 36, h - 12, x + 23, h + 9, x + 4, 200);
      const tip = 34 + rnd() * 82;
      polygon(c, base, x, 0, x + 17, tip, x + 24, tip - 32, x + 41, 0);
    }
  }
  for (let i = 0; i < 180; i++) rect(c, '#87edff38', rnd() * 400, rnd() * 196, 1, rnd() * 3);
}

function supports(c: Paint) {
  for (const x of posts) {
    rect(c, shale, x, 0, 13, 195);
    rect(c, '#593444', x + 2, 40, 8, 152);
    rect(c, '#955049', x + 2, 55, 2, 137);
    for (const y of [48, 104, 158]) {
      rect(c, '#101125', x - 2, y, 17, 7);
      rect(c, '#586079', x, y + 1, 13, 2);
      rect(c, '#c9926b', x + 2, y + 4, 2, 2);
    }
    polygon(c, shale, x - 23, 42, x + 45, 42, x + 11, 88, x + 11, 72, x + 24, 53, x - 5, 53, x, 66, x, 82);
    for (let i = 0; i < 200; i++) {
      rect(c, shale, (x + i) % 400, 48 + 37 * Math.sin(i * Math.PI / 200), 1, 2);
      rect(c, shale, (x + i) % 400, 48 + 52 * Math.sin(i * Math.PI / 200));
    }
    const hook = x + 84;
    for (let y = 82; y < 120; y += 6) {
      rect(c, shale, hook, y, 5, 5);
      rect(c, '#706078', hook + 1, y + 1, 2, 3);
      rect(c, shale, hook + 2, y + 3, 1, 4);
    }
    rect(c, shale, hook - 3, 119, 11, 4);
    rect(c, '#ec7444', hook, 123, 5, 4);
    rect(c, '#ffdf8e', hook + 1, 123, 3, 3);
  }
  rect(c, shale, 0, 0, 400, 42);
  rect(c, '#624050', 0, 41, 400, 4);
  for (let x = 0; x < 400; x += 16) {
    const h = 36 + (x * 9) % 29;
    polygon(c, '#111226', x, 0, x + 16, 0, x + 16, h - 11, x + 7, h, x, 31);
  }
  for (let x = 0; x < 400; x += 40) rect(c, '#0d1224', x, 172, 4, 53);
  rect(c, '#0d1224', 0, 170, 400, 5);
  rect(c, '#73505a', 0, 170, 400, 1);
  for (const x of [53, 279, 314]) {
    polygon(c, '#0d1224', x, 149, x + 31, 149, x + 27, 165, x + 4, 165);
    rect(c, '#86505c', x, 149, 31, 2);
    for (const dx of [5, 20]) rect(c, '#0d1224', x + dx, 165, 6, 5);
    for (const dx of [5, 11, 17]) {
      polygon(c, '#337788', x + dx, 149, x + dx + 5, 137 + dx % 5, x + dx + 9, 149);
      rect(c, '#7cd4cf', x + dx + 4, 141 + dx % 5, 2, 4);
    }
  }
}

export function mineScenery(run: Run) {
  const entrance = run.layout.startFloor < FLOOR ? layer(246, 225, minehead) : null;
  const rock = layer(400, 225, tunnel);
  const beams = layer(400, 225, supports);
  return (c: Paint, camera: number, time: number) => {
    c.save();
    c.scale(2, 2);
    for (const img of [rock, beams]) {
      const offset = img === rock ? Math.round(camera * 0.13) % 400 : beamOffset(camera);
      c.drawImage(img, -offset, 0);
      c.drawImage(img, 400 - offset, 0);
    }
    if (entrance) c.drawImage(entrance, -Math.round(camera / 2), 0);
    for (let i = 0; i < 38; i++) {
      const x = (i * 91 + 400 - (camera * 0.44) % 400 + Math.sin(i + time / 800) * 4) % 400;
      rect(c, '#ffcd8677', x, (i * 71 + time * 0.009) % 210);
    }
    c.restore();
  };
}

export function mineLighting(run: Run) {
  const shade = layer(GAME_W / 2 + 4, GAME_H / 2 + 4, (c) => c.scale(0.5, 0.5));
  const mask = shade.getContext('2d')!;
  function halo(c: Paint, x: number, y: number, radius: number, color: string) {
    const light = c.createRadialGradient(x, y, 0, x, y, radius);
    light.addColorStop(0, color);
    light.addColorStop(0.32, color + 'c0');
    light.addColorStop(1, color + '00');
    c.fillStyle = light;
    c.fillRect(x - radius, y - radius, 2 * radius, 2 * radius);
  }
  return (c: Paint, camera: number) => {
    const { player: p, lamp, boss } = run;
    const depth = run.layout.startFloor < FLOOR ? mineDarkness(p.x) : 1;
    if (!depth) return;
    const left = camera - 4;
    mask.save();
    mask.translate(-left, 4);
    mask.clearRect(left, -4, GAME_W + 8, GAME_H + 8);
    rect(mask, lamp ? '#030418ed' : '#01020afa', left, -4, GAME_W + 8, GAME_H + 8);
    mask.globalCompositeOperation = 'destination-out';
    const light = (x: number, y: number, radius: number, strength = 1) => {
      if (x + radius < left || x - radius > camera + GAME_W) return;
      mask.globalAlpha = strength;
      halo(mask, x, y, radius, '#ffffff');
    };
    const alive = run.phase.type !== 'respawning' && run.phase.type !== 'lost';
    const lampX = p.x - p.facing * 17;
    if (alive) light(p.x, p.y, lamp ? 68 : 46, 0.92);
    if (alive && lamp) {
      light(lampX, p.y - 20, 184);
      light(p.x + p.facing * 117, p.y - 38 + (FLOOR - p.y) * 0.45, 202, 0.92);
    }
    for (const x of posts) {
      const bulbX = camera + 2 * ((x + 86 - beamOffset(camera) + 400) % 400);
      if (bulbX > 380) light(bulbX, 248, lamp ? 64 : 36, lamp ? 0.43 : 0.26);
    }
    for (const s of run.shots) {
      const radius = s.kind === 'missile' ? 84 : s.kind === 'pistol' ? 28 : s.kind === 'bolt' ? 20 : 46;
      light(s.x, s.y, radius);
    }
    for (const ex of run.explosions) light(ex.x, ex.y, ex.radius, ex.time / ex.maxTime);
    for (const i of run.items) light(i.x, i.y, i.type === 'crystal' ? 29 : 44, lamp ? 0.48 : 0.30);
    for (const x of run.layout.checkpoints) light(x, FLOOR - 58, 74, 0.73);
    for (const e of run.enemies) {
      const mini = isMiniBoss(e.type);
      light(e.x, e.y - 4, mini ? 62 : 23, mini ? 0.58 : 0.38);
      if (e.next < 390) light(e.x, e.y - 32, 47, 0.88);
    }
    if (boss && boss.hp) {
      light(boss.x, boss.y - 36, lamp ? 170 : 114, 0.94);
      if (boss.next < 395 && boss.strike.type !== 'fissure') light(boss.x, boss.y - boss.ry - 16, 28);
      for (const hand of titanFists(boss)) {
        light(hand.x, hand.y, lamp ? 88 : 68, hand.phase === 'idle' ? 0.84 : 1);
        if (Math.abs(hand.x - boss.x) > 100) light((boss.x + hand.x) / 2, (boss.y + hand.y) / 2, 70, 0.72);
        if (hand.phase === 'windup') light((hand.end + hand.x) / 2, FLOOR, 114);
      }
      if (boss.strike.type === 'fissure') light(boss.strike.x, FLOOR - 32, 114);
    }
    mask.restore();

    c.globalAlpha = depth;
    c.drawImage(shade, left, -4, GAME_W + 8, GAME_H + 8);
    c.globalAlpha = depth * 0.23;
    for (const s of run.shots) {
      const color = s.kind === 'bolt' ? '#20ffed' : s.kind === 'pistol' ? '#ffd16a' : '#ff542c';
      halo(c, s.x, s.y, s.kind === 'pistol' ? 18 : 30, color);
    }
    if (alive && lamp) halo(c, lampX, p.y - 20, 114, '#ffb63b');
    if (boss && boss.hp) {
      halo(c, boss.x, boss.y - 56, 65, '#1cfff0');
      if (boss.strike.type === 'fissure') halo(c, boss.strike.x, FLOOR - 32, 82, '#ff5249');
    }
    c.globalAlpha = 1;
  };
}
