import { at, circle, gold, ink, paper, rect, shape, type Pen } from './art';
import { LASER_RADIUS, laserCycle } from './lasers';
import { POWER_SECONDS, type Run } from './run';
import type { LaserGrid, Point } from './types';
import { radians } from './vision';

const blue = '#1160bb';
const purple = '#7c35a1';
const icons = {
  power: 'M0 -11H8L2 -3H10L-6 12L-2 3H-10Z',
  inlet: 'M-12 -7H-6L0 0L-6 7H-12L-6 0ZM0 -7H6L12 0L6 7H0L6 0Z',
  outlet: 'M-9 -9H9V-5H-9ZM-9 -2H9V2H-9ZM-9 5H9V9H-9Z',
};

const pad = (ctx: Pen, point: Point, icon: keyof typeof icons, t: number) => {
  at(ctx, point.x, point.y, -0.04, () => {
    const color = icon === 'power' ? blue : purple;
    shape(ctx, paper, 'M-18 -18H18V18H-18Z', ink, 3);
    rect(ctx, color, -15, -15, 30, 30);
    ctx.globalAlpha = 0.85 + Math.cos(t * 5) * 0.15;
    shape(ctx, '#fff', icons[icon]);
  });
};

const lasers = (ctx: Pen, grid: LaserGrid, elapsed: number) => {
  const { phase } = laserCycle(grid, elapsed);
  const live = phase === 'live';
  const light = live ? '#ff1664' : phase === 'warning' ? gold : '#764055';
  const emitter = () => {
    shape(ctx, ink, 'M-8 -10H-2L5 -6V6L-2 10H-8Z', paper, 2);
    rect(ctx, gold, -6, -7, 2, 14);
    rect(ctx, light, -2, -5, 5, 10);
    if (live) shape(ctx, '#fff', 'M0 0L5 -3L6 -10L8 -2L19 0L8 2L6 10L5 3Z');
  };
  for (const { x, y, vertical, length } of grid.lines) {
    at(ctx, x, y, vertical ? Math.PI / 2 : 0, () => {
      if (live) {
        rect(ctx, '#ff166439', 0, -7, length, 14);
        rect(ctx, '#8b093a', 0, -LASER_RADIUS, length, 2 * LASER_RADIUS);
        rect(ctx, light, 0, -2.1, length, 4.2);
        rect(ctx, '#fff9ed', 0, -0.9, length, 1.8);
      } else if (phase === 'warning') {
        for (let i = 8; i < length; i += 16) {
          rect(ctx, ink, i - 5, -2.5, 10, 5);
          rect(ctx, gold, i - 4, -1.5, 8, 3);
        }
      } else {
        for (let i = 8; i < length; i += 16) circle(ctx, '#66263e88', i, 0, 1.5);
      }
      emitter();
      at(ctx, length, 0, Math.PI, emitter);
    });
  }
};

export const drawDevice = (ctx: Pen, run: Run, t: number) => {
  const device = run.device;
  if (device.kind === 'none') return;
  if (device.kind === 'lasers') return lasers(ctx, device, run.elapsed);
  if (device.kind === 'duct') {
    pad(ctx, device.pad, 'inlet', t);
    pad(ctx, device.landing, 'outlet', t);
    return;
  }
  if (device.kind === 'relay') pad(ctx, device.pad, 'power', t);
  for (const i of device.linked) {
    const cam = run.cameras[i];
    if (device.kind === 'relay') {
      at(ctx, cam.x, cam.y, radians(cam.baseAngle), () => {
        rect(ctx, paper, -29, -12, 8, 24);
        rect(ctx, blue, -27, -10, 4, 20);
      });
    } else {
      const fraction = (device.until - run.elapsed) / POWER_SECONDS;
      rect(ctx, ink, cam.x - 18, cam.y - 26, 36, 10);
      rect(ctx, fraction < 0.25 ? '#ffaf36' : '#79deff', cam.x - 16, cam.y - 24, 32 * fraction, 6);
    }
  }
};
