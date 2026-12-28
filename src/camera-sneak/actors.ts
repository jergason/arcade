import { at, caption, catHead, circle, gold, ink, jewel, paper, rect, red, shape, type Pen } from './art';
import { SNEAK_SECONDS, WIDTH } from './constants';
import { busted, type Run } from './run';
import type { CameraState, GuardState, Point } from './types';
import { radians } from './vision';

export const gem = (ctx: Pen, { x, y }: Point, t: number) => {
  circle(ctx, '#62340f47', x + 1, y + 14, 11, 2.6);
  at(ctx, x, y + Math.sin(t * 3 + x) * 1.4, -0.12, () => {
    shape(ctx, ink, 'M10 -13L17 -15L19 -23L21 -16L28 -14L21 -12L19 -5L17 -12Z');
    jewel(ctx, 0, 0, 1);
  });
};

export const exitGate = (ctx: Pen, { x, y }: Point) => {
  const side = x < WIDTH / 2 ? -1 : 1;
  at(ctx, x, y, -0.045 * side, () => {
    ctx.scale(side, 1);
    shape(ctx, '#006957', 'M-24 -20L13 -20V-30L44 0L13 30V20L-25 19Z', paper, 4);
    ctx.scale(side, 1);
    caption(ctx, 'EXIT', paper, 17);
  });
};

export const camera = (ctx: Pen, cam: CameraState, locked: boolean) => {
  at(ctx, cam.x, cam.y, radians(cam.baseAngle), () => {
    shape(ctx, gold, 'M-19 -10H-15V-3H3V3H-15V10H-19Z', ink, 3);
    if (!cam.range) {
      circle(ctx, ink, 0, 0, 11);
      shape(ctx, null, 'M-6 0H6', '#7be4ff', 4);
      return;
    }
    ctx.rotate(radians(cam.currentAngle - cam.baseAngle));
    shape(ctx, ink, 'M-10 -12L8 -10L10 -5L19 -11L19 11L10 5L8 10L-12 11Z', paper, 3);
    shape(ctx, gold, 'M15 -7L18 -9V9L15 7Z');
    shape(ctx, paper, 'M-8 0Q0 -12 8 0Q1 12 -8 0Z');
    circle(ctx, ink, 1, 0, 4.2);
    circle(ctx, cam.detected ? gold : red, 2, 0, 2.4);
    circle(ctx, paper, 3, -1, 1.2);
    const turn = Math.cos(cam.time);
    if (locked || Math.abs(turn) < 0.12) return;
    ctx.scale(1, Math.sign(turn));
    shape(ctx, ink, 'M23 4L27 9L30 4L27 14Z');
  });
};

export const watchman = (ctx: Pen, g: GuardState, t: number) => {
  if (g.noiseTimer > 0) at(ctx, g.x, g.y - 34, 0.08, () => {
    shape(ctx, red, 'M-10 -11H10V10H-10Z', paper, 3);
    caption(ctx, '!', paper, 18);
  });
  at(ctx, g.x, g.y, 0, () => {
    circle(ctx, '#36201f3d', 0, 13, 15, 4);
    if (!g.pauseTimer && !g.noiseTimer) ctx.rotate(0.07 * Math.sin(t * 11));
    shape(ctx, ink, 'M-12 12L-9 -3H10L13 13L4 12L-1 8L-4 14Z', paper, 3);
    shape(ctx, '#f88d38', 'M-10 -8L9 -9L11 1Q0 9 -10 0Z', ink, 3);
    shape(ctx, ink, 'M-11 -5L-17 -14L0 -20L15 -15L11 -10L15 -6Z', paper, 2);
    circle(ctx, gold, 1, -13, 3);
    const gaze = 2 * Math.cos(radians(g.currentAngle));
    circle(ctx, ink, -3 + gaze, -3, 1.6, 2.4);
    circle(ctx, ink, 3 + gaze, -3, 1.6, 2.4);
    shape(ctx, ink, 'M-8 3Q-2 -3 0 1Q4 -3 8 3Q4 5 0 3Q-3 6 -8 3');
    shape(ctx, gold, 'M-1 6L3 6L1 10Z');
  });
};

const blush = '#ff9384';
const stride = 32;

const slyFace = (ctx: Pen, gaze: number) => {
  shape(ctx, ink, 'M-16 -11L-5 -7Q0 -8 5 -7L14 -13L13 -3Q18 9 1 10Q-16 10 -13 -2Z', paper, 3);
  shape(ctx, blush, 'M-13.5 -8.5L-8 -6L-12 -4ZM8 -6L12.5 -10L11.5 -5Z');
  for (const side of [-1, 1]) {
    at(ctx, 0, 0, 0, () => {
      ctx.scale(side, 1);
      shape(ctx, ink, 'M11 2L21 0L21 1.6ZM11 4L20 5L19 6.5Z');
      shape(ctx, paper, 'M1.5 -1Q6 -3.5 11 -3Q12 4 6 4Q1.5 4 1.5 -1Z');
      const pupil = 6.2 + side * gaze;
      circle(ctx, ink, pupil, 0.4, 2.3, 2.9);
      circle(ctx, paper, pupil - 0.7, -0.6, 0.9);
      circle(ctx, blush, 9, 5, 1.9, 0.85);
    });
  }
  shape(ctx, null, 'M-2.5 5.6Q-1.5 7 0 5Q1.3 7 2.7 5.3', paper, 1);
  shape(ctx, blush, 'M-1.8 3Q0 2.4 1.8 3L0 5Z');
};

const paw = (ctx: Pen, side: number, cycle: number, bob: number) => {
  // Swing forward in a high arc, then stay planted while the body moves past.
  const airborne = cycle < 0.5;
  const up = airborne ? Math.sin(cycle * 2 * Math.PI) : 0;
  const offset = airborne ? -Math.cos(cycle * 2 * Math.PI) / 4 : 0.75 - cycle;
  const x = 11.5 * side + stride * offset + (side > 0 ? 6 : 3) * up;
  const y = 13.5 - 6 * up;
  const leg = new Path2D();
  leg.moveTo(side * 8, 6 + bob);
  leg.quadraticCurveTo(x - 5, y - 1 + 5 * up, x, y);
  shape(ctx, null, leg, paper, 7);
  circle(ctx, paper, x, y, 5, 4.5);
  shape(ctx, null, leg, ink, 4.5);
  at(ctx, x, y, 0.35 - up, () => {
    circle(ctx, ink, 0, 0, 3.8, 3.2);
    if (up > 0.2) {
      ctx.scale(1, up);
      circle(ctx, blush, 0, 0.9, 1.65, 1.3);
      for (const toe of [-1, 0, 1]) circle(ctx, blush, toe * 2, -1.9 + Math.abs(toe) * 0.6, 0.8);
    } else {
      shape(ctx, null, 'M1 2.9L1.6 1.3M-1 3L-0.6 1.7', paper, 0.8);
    }
  });
};

const tiptoe = (ctx: Pen, distance: number, idle: number) => {
  const cycle = distance / stride;
  const phase = cycle * 2 * Math.PI;
  const lift = Math.cos(phase);
  const bob = -Math.cos(2 * phase);
  const flick = 3 * lift + 2 * Math.sin(idle * 3);
  const tail = `M-9 7C-28 12 -17 ${-13 + flick} -25 ${-10 + flick}Q-29 ${-9 + flick} -27 ${-6 + flick}`;
  shape(ctx, null, tail, paper, 8);
  shape(ctx, null, tail, ink, 5);
  at(ctx, -6, 4 + bob, 0.15 * Math.sin(phase), () => {
    shape(ctx, ink, 'M-10 3Q-11 -10 2 -7L15 -1L12 5Q-4 8 -10 3Z', paper, 3);
    shape(ctx, red, 'M8 -1L-16 -7L-12 -2L-18 2L-1 1L12 4L17 -2Z');
  });

  paw(ctx, -1, (cycle + 0.75) % 1, bob);
  paw(ctx, 1, (cycle + 0.25) % 1, bob);
  // A quick look over the shoulder while holding a paw in the air.
  const peek = Math.min(1, Math.max(0, 4 - 10 * Math.abs(idle % 3 - 1.5)));
  at(ctx, 5 + lift - peek, -6 + bob, 0.04 + 0.06 * lift - peek * 0.16, () => slyFace(ctx, 2 - 4 * peek));
};

type Pose = { step: number } | { travel: number } | { idle: number };

export const burglar = (ctx: Pen, { x, y }: Point, angle: number, pose: Pose) => {
  at(ctx, x, y, 0, () => {
    circle(ctx, '#47211345', -1, 14, 17, 4);
    ctx.scale(Math.cos(angle) < -0.01 ? -1 : 1, 1);
    ctx.lineCap = 'round';
    if ('idle' in pose) return tiptoe(ctx, 0, pose.idle);
    if ('travel' in pose) return tiptoe(ctx, pose.travel, 0);
    const { step } = pose;
    const tail = 'M-3 9C-32 14 -14 -8 -25 -3';
    shape(ctx, null, tail, paper, 7);
    shape(ctx, null, tail, ink, 4);
    at(ctx, 0, 0, step * 0.14, () => {
      shape(ctx, ink, 'M-12 14L-9 6Q-8 -4 7 0L12 15L4 15L2 11L-3 14Z', paper, 3);
      shape(ctx, red, 'M-10 -1L9 0L8 5L-8 4L-21 10L-18 5L-24 2Z');
    });
    at(ctx, 2, -9 + step * 1.2, -0.07, () => catHead(ctx, paper));
  });
};

export const marker = (ctx: Pen, run: Run, t: number) => {
  const { x, y } = run.player;
  if (busted(run)) {
    at(ctx, x, y - 47, -0.09, () => {
      shape(ctx, ink, 'M-54 -15L54 -17L50 13L6 13L0 22L-6 13L-50 15Z', paper, 3);
      caption(ctx, 'BUSTED!', gold, 20);
    });
    return;
  }
  if (run.sneak.mode === 'active') {
    const { seconds } = run.sneak;
    rect(ctx, ink, x - 16, y + 28, 32, 5);
    rect(ctx, seconds <= 1 ? '#ffa875' : '#87ebc5', x - 15, y + 29, 30 * seconds / SNEAK_SECONDS, 3);
  }
  if (run.phase === 'ready' || run.seenBy) {
    const top = run.seenBy ? y - 44 : y - 46 + 2 * Math.cos(t * 5);
    at(ctx, x, top, -0.09, () => {
      shape(ctx, ink, 'M-21 -11L22 -10L20 9L3 10L-2 17L-5 10L-22 10Z', paper, 2);
      if (run.seenBy) caption(ctx, '!', gold, 19);
      else caption(ctx, 'YOU', paper, 14);
    });
  }
  if (run.exposure > 0) {
    const arc = new Path2D();
    arc.arc(x, y, 24, -Math.PI / 2, Math.PI * (2 * run.exposure - 0.5));
    shape(ctx, null, arc, ink, 6);
    shape(ctx, null, arc, run.seenBy ? gold : '#73ecbb', 3);
  }
};
