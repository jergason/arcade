import { glow, pixels, rect, type Pen } from './art';
import { POWER_SECONDS, type Run } from './run';
import type { Point } from './types';

const blue = '#58e2ff';
const purple = '#d4a1ff';

const pad = (ctx: Pen, point: Point, icon: string[], color: string, t: number) => {
  ctx.save();
  ctx.translate(point.x, point.y);
  glow(ctx, 0, 0, 42, color + '45');
  rect(ctx, '#080f20', -18, -18, 36, 36);
  rect(ctx, '#58627d', -16, -16, 32, 32);
  rect(ctx, '#152038', -14, -14, 28, 28);
  ctx.globalAlpha = 0.78 + Math.cos(t * 5) * 0.22;
  for (const x of [-16, 14]) {
    rect(ctx, color, x, -12, 2, 24);
    rect(ctx, color, -12, x, 24, 2);
  }
  ctx.translate(-10, -10);
  pixels(ctx, icon, { '#': color, '+': '#ffffff' });
  ctx.restore();
};

const bolt = [
  '.....###..', '....###...', '...###....', '..####....', '.###+++##.',
  '.##+++##..', '....###...', '...###....', '...##.....', '..##......',
];
const inlet = [
  '.##..##...', '..##..##..', '...##..##.', '....##..##', '....++..++',
  '....++..++', '....##..##', '...##..##.', '..##..##..', '.##..##...',
];
const outlet = [
  '##########', '..........', '.########.', '..........', '..++++++..',
  '..++++++..', '..........', '.########.', '..........', '##########',
];

export const drawDevice = (ctx: Pen, run: Run, t: number) => {
  const device = run.device;
  if (device.kind === 'none') return;
  if (device.kind === 'blackout') {
    for (const i of device.linked) {
      const cam = run.cameras[i];
      const fraction = (device.until - run.elapsed) / POWER_SECONDS;
      rect(ctx, '#081528', cam.x - 17, cam.y - 24, 34, 7);
      rect(ctx, fraction < 0.25 ? '#ffb557' : blue, cam.x - 16, cam.y - 23, Math.ceil(32 * fraction), 5);
    }
    return;
  }
  if (device.kind === 'relay') {
    for (const i of device.linked) {
      const cam = run.cameras[i];
      rect(ctx, blue, cam.x - 11, cam.y - Math.sign(cam.baseAngle) * 22 - 2, 22, 4);
    }
    pad(ctx, device.pad, bolt, blue, t);
  } else {
    pad(ctx, device.pad, inlet, purple, t);
    pad(ctx, device.landing, outlet, purple, t);
  }
};
