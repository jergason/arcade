import { at, catHead, circle, gold, ink, jewel, red, shape } from './art';
import { bestFor, unlocked } from './records';
import { GEMS, SNEAK_SECONDS } from './constants';
import { laserCycle } from './lasers';
import { rooms, type Route } from './procgen';
import { POWER_SECONDS, type Run } from './run';

export const element = (id: string) => document.getElementById(id)!;
const setText = (id: string, text: string) => {
  const node = element(id);
  if (node.textContent !== text) node.textContent = text;
};

const glyphs = {
  C: 'M18 1L17 10L9 8L8 26L19 23L19 32L6 34L0 30L1 4L6 0Z',
  A: 'M0 33L4 1L16 0L21 33L14 34L13 28L8 28L7 34ZM8 21L12 21L10 8Z',
  M: 'M0 33L1 0L9 1L12 13L16 1L23 0L24 34L17 33L17 14L12 28L7 14L7 34Z',
  E: 'M1 1L18 0L17 8L8 7L8 13L16 12L16 20L8 19L8 26L19 25L18 33L0 34Z',
  R: 'M1 33L0 1L15 0L19 4L18 17L14 20L21 33L13 34L8 22L8 33ZM7 7V15L12 14V7Z',
  S: 'M19 1L18 10L8 7L8 12L19 16L18 30L13 34L0 33L1 24L11 27L11 21L1 18L1 4L5 0Z',
  N: 'M1 0L8 1L14 18L13 0L20 1L20 33L13 34L7 16L7 33L0 34Z',
  K: 'M0 1L8 0L7 13L14 1L22 1L13 16L22 32L14 34L7 20L8 33L1 34Z'
};

export const drawHeader = () => {
  const gem = (element('gem') as HTMLCanvasElement).getContext('2d')!;
  jewel(gem, 51, 45, 3);

  const canvas = element('logo') as HTMLCanvasElement;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.save();
  ctx.scale(3, 3);
  at(ctx, 32, 28, -0.13, () => {
    circle(ctx, gold, 0, 0, 24);
    ctx.scale(1.2, 1.2);
    catHead(ctx);
    shape(ctx, red, 'M-9 9L9 10L8 14L-12 12L-24 17L-21 10L-26 8Z');
  });

  // Give the paper letters a slightly uneven baseline and tilt.
  const { C, A, M, E, R, S, N, K } = glyphs;
  const offsets = [0, -2, 1, 0, -1, 1];
  const tilts = [-0.05, 0.045, -0.025, 0.06, -0.04, 0.035];
  const word = (letters: string[], color: string) => {
    ctx.fillStyle = color;
    letters.forEach((path, i) => {
      at(ctx, 0, offsets[i], tilts[i], () => ctx.fill(new Path2D(path), 'evenodd'));
      ctx.translate(path === M ? 27 : 23, 0);
    });
  };
  ctx.translate(68, 11);
  word([C, A, M, E, R, A], ink);
  ctx.translate(10, 0);
  word([S, N, E, A, K], red);
  ctx.restore();
};

const pad = (n: number) => String(n).padStart(2, '0');
export const clock = (t: number) => {
  const ticks = Math.floor(t * 10 + 1e-7);
  return pad(Math.floor(ticks / 600)) + ':' + pad(Math.floor(ticks / 10) % 60) + '.' + ticks % 10;
};

const tip = (run: Run) => {
  const style = run.device.kind;
  switch (run.device.kind) {
    case 'lasers': {
      const { phase, seconds } = laserCycle(run.device, run.elapsed);
      const label = phase === 'live' ? 'Lasers on' : phase === 'warning' ? 'Lasers in' : 'Lasers off';
      return { style: 'laser-' + phase, text: label + ' ' + (Math.ceil(seconds * 10) / 10).toFixed(1) + 's' };
    }
    case 'relay': return { style, text: '⚡ Cut power for ' + POWER_SECONDS + 's' };
    case 'blackout': return { style, text: '⚡ Power off ' + (run.device.until - run.elapsed).toFixed(1) + 's' };
    case 'duct': return { style, text: '» Sneak into vent' };
    case 'none': return { style, text: '' };
  }
};

export const briefing = (run: Run) => {
  switch (run.room.feature.kind) {
    case 'lasers': return 'Solid lasers catch you instantly. Cross when they go dark. Gold dashes mean they’re about to fire.'
      + (run.route.mode === 'remix' ? ' The patrol guards a way around.' : '');
    case 'relay': return 'Step on the blue switch to disable the two blue-marked cameras for ' + POWER_SECONDS + ' seconds.';
    case 'duct': return 'Sneak onto the purple arrows to slip through the vent. The shortcut skips a gem.';
    case 'none': return run.route.mode === 'remix'
      ? 'Double back to the left exit. Cut through the patrol or go the long way for the far gem.' : '';
  }
};

const gauge = (id: string, fraction: number) => {
  const percent = Math.round(fraction * 100);
  const meter = element(id);
  if (meter.getAttribute('aria-valuenow') !== String(percent)) {
    meter.setAttribute('aria-valuenow', String(percent));
    (meter.firstElementChild as HTMLElement).style.transform = 'scaleX(' + percent / 100 + ')';
  }
};

export const hud = (run: Run, racing: boolean) => {
  const { route, seenBy, exposure, sneak } = run;
  setText('level', (route.mode === 'remix' ? 'Mix ' : '') + pad(route.level));
  const { text, style } = tip(run);
  const tipNode = element('tip');
  if (tipNode.hidden !== !text) tipNode.hidden = !text;
  if (tipNode.className !== style) tipNode.className = style;
  setText('tip', text);
  const best = bestFor(route);
  element('best').hidden = !best;
  if (best) setText('best', (racing ? 'Race ' : 'Best ') + clock(best.time));
  element('best').classList.toggle('racing', racing);
  setText('name', run.room.name);
  setText('time', clock(run.elapsed));
  setText('count', run.loot + '/' + GEMS);
  setText('status', sneak.mode === 'active' ? 'Sneaking' : sneak.mode === 'spent' ? 'Release'
    : sneak.seconds < SNEAK_SECONDS ? 'Refilling' : 'Sneak');
  element('reserve').classList.toggle('low', sneak.mode === 'spent' || sneak.seconds <= 1);
  gauge('charge', sneak.seconds / SNEAK_SECONDS);
  setText('danger', seenBy > 1 ? 'Overlap!' : seenBy ? 'Spotted!' : 'Exposure');
  element('risk').classList.toggle('hot', seenBy > 0);
  gauge('meter', exposure);
};

export const finish = (run: Run) => {
  const prev = bestFor(run.route);
  const rank = run.ghost ? (run.loot === GEMS ? 'Perfect' : 'Ghost') : 'Escaped';
  const best = !prev || prev.time > run.elapsed ? '  ·  New best' : '  ·  Best ' + clock(prev.time);
  return { rank, result: clock(run.elapsed) + best + '\n' + run.loot + '/' + GEMS + ' gems' + (run.ghost ? '  ·  Unseen' : '') };
};

export type Action = [text: string, apply: () => void, locked?: boolean];

export const dialog = (run: Run, title: string, details: string, actions: Action[], list = false) => {
  const { route, room } = run;
  setText('kicker', (route.mode === 'remix' ? 'Remix ' : '') + pad(route.level) + ' / ' + room.name);
  setText('title', title);
  setText('details', details);
  element('panel').classList.toggle('caught', run.phase === 'caught');
  element('actions').classList.toggle('list', list);
  element('actions').replaceChildren(...actions.map(([text, apply, locked]) => {
    const button = document.createElement('button');
    button.textContent = text;
    button.disabled = !!locked;
    button.onclick = apply;
    return button;
  }));
  element('overlay').hidden = false;
};

export const stages = (run: Run, launch: (route: Route) => void, back: () => void) => {
  const buttons = rooms.map(({ name }, i): Action => {
    const level = i + 1;
    const record = bestFor({ mode: 'campaign', level });
    const locked = !unlocked(level);
    const score = record ? '\n' + clock(record.time) + (record.perfect ? ' ★' : ' • ' + record.gems + '/3') : '';
    return [pad(level) + ' ' + (locked ? 'Locked' : name + score), () => launch({ mode: 'campaign', level }), locked];
  });
  dialog(run, 'Rooms', 'Get all three gems unseen for a perfect run.',
    [...buttons, ['Back', back], ['Remix', () => launch(remix())]], true);
};

export const remix = (): Route => ({ mode: 'remix', level: 1, seed: Math.floor(Math.random() * 1_000_000) });

export const initialRoute = (query: URLSearchParams): Route => {
  const seed = query.get('mix');
  if (!seed || !/^\d{1,9}$/.test(seed)) return { mode: 'campaign', level: 1 };
  const level = Number(query.get('room'));
  return { mode: 'remix', seed: Number(seed), level: Number.isSafeInteger(level) && level > 0 && level < 10000 ? level : 1 };
};

export const linkRoom = (route: Route) => {
  const url = new URL(location.href);
  if (route.mode === 'remix') {
    url.searchParams.set('mix', String(route.seed));
    url.searchParams.set('room', String(route.level));
  } else {
    url.searchParams.delete('mix');
    url.searchParams.delete('room');
  }
  if (url.href !== location.href) history.replaceState(history.state, '', url);
};
