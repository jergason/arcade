import { label, pixels } from './art';
import { bestFor } from './records';
import { GEMS } from './constants';
import { rooms, type Route } from './procgen';
import type { Run } from './run';

export const element = (id: string) => document.getElementById(id)!;
const setText = (id: string, text: string) => {
  const node = element(id);
  if (node.textContent !== text) node.textContent = text;
};

export const logo = () => {
  const ctx = (element('logo') as HTMLCanvasElement).getContext('2d')!;
  ctx.clearRect(0, 0, 318, 42);
  ctx.save();
  ctx.translate(1, 3);
  pixels(ctx, [
    '...www...............',
    '..wwwwwww............',
    '.wwwwwwwwwww.........',
    '.aaswwwwwwwwwww......',
    '..aaaaswwwwwwwwwww...',
    '.....aaaaswwwwwwwww..',
    '.......aaaaaswwwwww..',
    '.......aa.aaaaasww...',
    '......aa.....aaa.....',
    '.....aa........rrrr..',
    'aa..aa..........rprr.',
    'aa.aa............rr..',
    'aaaa.................',
    'aaa..................',
    'aa...................',
  ], { w: '#eaf5ff', a: '#8096b2', s: '#bdcedf', r: '#ff4266', p: '#ffb0a4' });
  ctx.restore();
  ctx.setTransform(1, 0, -0.2, 1.25, 7, 6);
  for (const [text, x, color] of [['CAMERA', 119, '#f2f7ff'], ['SNEAK', 255, '#60f5dc']] as const) {
    [...text].forEach((char, i) => {
      const cx = Math.round(x + (i - (text.length - 1) / 2) * 22);
      label(ctx, char, cx, 3, '#233c56', 3, 2);
      label(ctx, char, cx, 0, color, 3, 2);
    });
  }
  ctx.resetTransform();
};

const pad = (n: number) => String(n).padStart(2, '0');
export const clock = (t: number) => {
  const ticks = Math.floor(t * 10 + 1e-7);
  return pad(Math.floor(ticks / 600)) + ':' + pad(Math.floor(ticks / 10) % 60) + '.' + ticks % 10;
};

export const hud = (run: Run, racing: boolean) => {
  const { route, seenBy, exposure } = run;
  setText('level', (route.mode === 'remix' ? 'Mix ' : '') + pad(route.level));
  const best = bestFor(route);
  element('best').hidden = !best;
  if (best) setText('best', (racing ? 'Race ' : 'Best ') + clock(best.time));
  element('best').classList.toggle('racing', racing);
  setText('name', run.room.name);
  setText('time', clock(run.elapsed));
  setText('count', run.loot + '/' + GEMS);
  setText('status', seenBy > 1 ? 'Overlap!' : seenBy ? 'Spotted!' : run.sneaking ? 'Sneaking' : 'Exposure');
  element('risk').classList.toggle('hot', seenBy > 0);
  const percent = Math.round(exposure * 100);
  const meter = element('meter');
  if (meter.getAttribute('aria-valuenow') !== String(percent)) {
    meter.setAttribute('aria-valuenow', String(percent));
    (meter.firstElementChild as HTMLElement).style.transform = 'scaleX(' + percent / 100 + ')';
  }
};

export const finish = (run: Run) => {
  const prev = bestFor(run.route);
  const rank = run.ghost ? (run.loot === GEMS ? 'Perfect' : 'Ghost') : 'Escaped';
  const best = run.route.mode === 'remix' ? '' : !prev || prev.time > run.elapsed ? '  ·  New best' : '  ·  Best ' + clock(prev.time);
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
    const locked = i > 0 && !bestFor({ mode: 'campaign', level: i });
    const score = record ? '\n' + clock(record.time) + (record.perfect ? ' ★' : ' • ' + record.gems + '/3') : '';
    return [pad(level) + ' ' + (locked ? 'Locked' : name + score), () => launch({ mode: 'campaign', level }), locked];
  });
  dialog(run, 'Rooms', 'Get all three gems unseen for a perfect run.',
    [...buttons, ['Back', back], ['Remix', () => launch(remix())]], true);
};

export const remix = (): Route => ({ mode: 'remix', level: 1, seed: Math.floor(Math.random() * 2 ** 32) });
