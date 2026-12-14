import { label, pixels } from './art';
import { bestFor } from './records';
import { GEMS } from './constants';
import { rooms, type Route } from './procgen';
import { POWER_SECONDS, type Run } from './run';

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

export const tip = (run: Run) => {
  switch (run.device.kind) {
    case 'relay': return '⚡ Cut power for ' + POWER_SECONDS + 's';
    case 'blackout': return '⚡ Power off ' + (run.device.until - run.elapsed).toFixed(1) + 's';
    case 'duct': return '» Sneak into vent';
    case 'none': return '';
  }
};

export const briefing = (run: Run) => {
  switch (run.room.feature.kind) {
    case 'relay': return 'Step on the blue switch to disable the two blue-marked cameras for ' + POWER_SECONDS + ' seconds.';
    case 'duct': return 'Sneak onto the purple arrows to slip through the vent. The shortcut skips a gem.';
    case 'none':
      if (run.route.mode !== 'remix') return '';
      return run.room.exit.x < run.room.start.x
        ? 'Double back to the left exit. Cut through the patrol or go the long way for the far gem.'
        : 'The patrol watches the long way around. Time the middle crossing for a faster escape.';
  }
};

export const hud = (run: Run, racing: boolean) => {
  const { route, seenBy, exposure } = run;
  setText('level', (route.mode === 'remix' ? 'Mix ' : '') + pad(route.level));
  const hint = tip(run);
  const tipNode = element('tip');
  if (tipNode.hidden !== !hint) tipNode.hidden = !hint;
  if (tipNode.className !== run.device.kind) tipNode.className = run.device.kind;
  setText('tip', hint);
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
    const locked = i > 0 && !bestFor({ mode: 'campaign', level: i });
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
