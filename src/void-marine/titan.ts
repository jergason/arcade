import { clamp, fissure, swing, type Boss } from './boss';
import { FLOOR, GAME_W, TILE } from './constants';
import { polygon, rect, type Paint } from './pixels';

const ground = FLOOR - 32;
const idleY = (b: Boss) => b.y + 4 + Math.sin(b.age * 0.004) * 4;

function fistY(b: Boss) {
  const idle = idleY(b);
  if (b.strike.type === 'fissure') {
    const distance = Math.abs(b.strike.x - b.strike.origin);
    return ground + (idle - ground) * clamp((distance - 42) / (fissure.recoverDistance - 42), 0, 1);
  }
  const raised = b.y - 100;
  if (b.next < 160) return raised + (ground - raised) * (1 - b.next / 160) ** 2;
  if (b.next < fissure.windup) {
    const lift = clamp((fissure.windup - b.next) / 420, 0, 1);
    return idle + (raised - idle) * lift * (2 - lift);
  }
  return idle;
}

// The same arc drives the sprite, its light and the damaging part of the blow.
export function titanFists(b: Boss) {
  const strike = b.strike;
  return [-1, 1].map((side) => {
    const x = b.x + side * fissure.fistOffset;
    if (strike.type !== 'swing' || strike.dir !== side || strike.elapsed >= swing.windup + swing.recovery)
      return { side, x, y: fistY(b), phase: 'idle' as const };

    const t = strike.elapsed - swing.windup;
    const end = clamp(b.x + side * swing.reach, b.arena + 32, b.arena + GAME_W - TILE - 32);
    const raised = b.y - 76;
    if (t < -swing.sweep) {
      const lift = clamp(strike.elapsed / 340, 0, 1);
      return { side, x, y: idleY(b) + (raised - idleY(b)) * lift, phase: 'windup' as const, end };
    }
    if (t < swing.impact) {
      const arc = Math.min(1, 1 + t / swing.sweep);
      return {
        side,
        x: x + (end - x) * arc ** 2,
        y: ground - (ground - raised) * (1 - arc) ** 3,
        phase: 'smash' as const,
      };
    }
    const back = (t - swing.impact) / (swing.recovery - swing.impact);
    return { side, x: end + (x - end) * back, y: ground + (idleY(b) - ground) * back, phase: 'idle' as const };
  });
}

export function drawTitan(
  c: Paint,
  b: Boss,
  body: HTMLCanvasElement,
  fist: HTMLCanvasElement,
  smash: HTMLCanvasElement,
) {
  // Lift alternating boots as the Titan advances. Keep the planted foot on the floor.
  const step = Math.sin(b.moveTime * Math.PI / 240);
  c.save();
  c.translate(Math.round(b.x), b.y);
  c.scale(4, 4);
  for (const side of [-1, 1]) {
    const leg = side < 0 ? 0 : 18;
    const lift = Math.round(Math.max(0, side * step) * 3);
    c.drawImage(body, leg, 30, 18, 12, leg - 18 + side * lift, 9 - lift, 18, 12);
  }
  const bob = Math.round(Math.abs(step));
  c.drawImage(body, 0, 0, 36, 30 + bob, -18, -21 - bob, 36, 30 + bob);
  c.restore();

  for (const hand of titanFists(b)) {
    const { side, x, y, phase } = hand;
    c.save();
    c.translate(Math.round(b.x), Math.round(b.y));
    c.scale(side * 4, 4);
    const wrist = Math.round((y - b.y) / 4);
    const end = Math.round(Math.abs(x - b.x) / 4);
    const links = Math.max(3, Math.ceil((end - 15) / 8));
    for (let i = 1; i <= links; i++) {
      c.save();
      const t = i / (links + 1);
      c.translate(Math.round(15 + (end - 15) * t), Math.round(-5 + (wrist + 5) * t));
      polygon(c, '#09091f', -6, -2, -3, -6, 3, -6, 6, -2, 5, 4, 0, 6, -5, 4);
      polygon(c, '#40467c', -5, -2, -3, -5, 3, -5, 5, -2, 4, 3, 0, 5, -4, 3);
      polygon(c, '#757aba', -5, -2, -3, -5, 3, -5, 0, -2, -4, 1);
      polygon(c, '#242049', 4, -3, 4, 3, 0, 5, -4, 3, 1, 1);
      rect(c, phase === 'idle' ? '#23dcca' : '#ff7339', -1, -2, 3, 1);
      c.restore();
    }
    if (phase === 'windup') {
      const reach = Math.round(Math.abs(hand.end - b.x) / 4);
      for (let i = end; i <= reach + 5; i += 6) {
        rect(c, '#ff703e', i, 15, 2);
        rect(c, '#ffcc65', i + 1, 16, 2);
        rect(c, '#fff0a3', i + 2, 17, 2);
        rect(c, '#ffcc65', i + 1, 18, 2);
        rect(c, '#ff703e', i, 19, 2);
      }
    }
    c.drawImage(phase === 'idle' ? fist : smash, end - 8, wrist - 8);
    c.restore();
  }
}

export function drawFissure(c: Paint, b: Boss) {
  const front = b.strike;
  if (front.type !== 'fissure') return;
  const distance = Math.abs(front.x - front.origin);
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
