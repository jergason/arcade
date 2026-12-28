import { clamp, fissure, type Boss } from './boss';
import { FLOOR, GAME_W, TILE } from './constants';
import { polygon, rect, type Paint } from './pixels';

export function fistY(b: Boss) {
  const idle = b.y + 4 + Math.sin(b.age * 0.004) * 4;
  const raised = b.y - 100;
  const ground = FLOOR - 32;
  if (b.next < 160) return raised + (ground - raised) * (1 - b.next / 160) ** 2;
  if (b.next < fissure.windup) {
    const lift = clamp((fissure.windup - b.next) / 540, 0, 1);
    return idle + (raised - idle) * lift * (2 - lift);
  }
  if (b.strike.type !== 'fissure') return idle;
  const distance = Math.abs(b.strike.x - b.x) - fissure.fistOffset;
  return ground + (idle - ground) * clamp((distance - 52) / 82, 0, 1);
}

export function drawFists(c: Paint, b: Boss, fist: HTMLCanvasElement) {
  const y = Math.round(fistY(b));
  for (const side of [-1, 1]) {
    c.save();
    c.translate(b.x, b.y);
    c.scale(side * 4, 4);
    const wrist = Math.round((y - b.y) / 4);
    const end = fissure.fistOffset / 4;
    for (let i = 1; i <= 3; i++) {
      c.save();
      c.translate(15 + 2 * i, Math.round(-5 + (wrist + 5) * i / 4));
      polygon(c, '#09091f', -6, -2, -3, -6, 3, -6, 6, -2, 5, 4, 0, 6, -5, 4);
      polygon(c, '#40467c', -5, -2, -3, -5, 3, -5, 5, -2, 4, 3, 0, 5, -4, 3);
      polygon(c, '#757aba', -5, -2, -3, -5, 3, -5, 0, -2, -4, 1);
      polygon(c, '#242049', 4, -3, 4, 3, 0, 5, -4, 3, 1, 1);
      rect(c, '#23dcca', -1, -2, 3, 1);
      c.restore();
    }
    c.drawImage(fist, end - 8, wrist - 8);
    c.restore();
  }
}

export function drawFissure(c: Paint, b: Boss) {
  const front = b.strike;
  if (front.type !== 'fissure') return;
  const distance = Math.abs(front.x - b.x) - fissure.fistOffset;
  c.save();
  c.beginPath();
  c.rect(b.arena, 0, GAME_W - TILE, FLOOR + 12);
  c.clip();
  c.translate(Math.round(front.x), FLOOR);
  c.scale(front.dir * 2, 2);
  const shard = (x: number, w: number, h: number, lean: number, hot: boolean) => {
    const tip = x + lean;
    polygon(c, hot ? '#f63571' : '#51458d', x - w, 0, x - w, -h * 0.56, tip, -h, x + w, -h * 0.5, x + w, 0);
    polygon(c, hot ? '#ff9b42' : '#796caf', x - w + 1, 0, x - w + 1, -h * 0.56, tip, -h, x, 0);
    polygon(c, hot ? '#fffab4' : '#ac9aea', x - w, -h * 0.56, tip, -h, x + w, -h * 0.5, x, -h * 0.32);
    if (hot) polygon(c, '#ffffff', tip, -h, x + w, -h * 0.5, x, -h * 0.58);
  };
  for (let d = 0; d < distance - fissure.halfWidth; d += 24) {
    const behind = (distance - d) / 2;
    if (behind > 124) continue;
    const h = Math.round((1 - behind / 124) * (18 + (d % 5) * 2));
    if (h > 1) shard(-Math.round(behind), 6, h, d % 48 ? -3 : 2, false);
  }
  for (let i = 0; i < 7; i++) {
    const t = (distance / 84 + i / 7) % 1;
    const y = -4 * t * (1 - t) * (12 + (i * 13) % 24);
    rect(c, i % 2 ? '#ffe490' : '#b381ae', 16 - t * 35, y, 1 + i % 2, 2);
  }
  polygon(c, '#ff386c', -14, -1, 17, -1, 8, 2, 11, 4, -5, 6, 3, 3, -14, 2);
  shard(-6, 5, 21, -5, true);
  shard(6, 5, 16, 5, true);
  shard(0, 6, fissure.height / 2, 3, true);
  c.restore();
}
