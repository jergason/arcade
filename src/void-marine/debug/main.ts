import { STEP } from '../constants';
import { BOSS_HP, MINI_BOSSES } from '../levels';
import { renderer } from '../render';
import type { Input, Run } from '../run';
import { sfx } from '../sfx';
import { readInput, resetControls, setupControls } from '../touch';
import { effects } from '../ui';
import { bosses, createScenario, miniBosses, readSetup, rooms, weapons } from './scenarios';

const byId = (id: string) => document.getElementById(id)!;
const select = (id: string) => byId(id) as HTMLSelectElement;
const scene = select('scene');
const loadout = select('loadout');
const speed = select('speed');
const half = document.querySelector<HTMLInputElement>('#rage input')!;
const pickups = byId('pickups') as HTMLFieldSetElement;
const lamp = byId('btn-lamp');
const screen = document.querySelector('canvas')!.getContext('2d')!;
screen.imageSmoothingEnabled = false;

for (const [label, encounters] of Object.entries({ Rooms: rooms, Bosses: bosses, 'Mini-bosses': miniBosses })) {
  const group = document.createElement('optgroup');
  group.label = label;
  for (const { name, id } of encounters) group.append(new Option(name, id));
  scene.append(group);
}
for (const [id, label] of Object.entries(weapons)) loadout.add(new Option(label, id));

let setup = readSetup(new URLSearchParams(location.search));
scene.value = setup.encounter.id;
loadout.value = setup.weapon;
half.checked = setup.kind !== 'room' && setup.halfHealth;
effects.setAttribute('aria-pressed', String(!matchMedia('(prefers-reduced-motion: reduce)').matches));
sfx.muted = true;

let run: Run;
let draw: ReturnType<typeof renderer>;
let mode: 'Ready' | 'Playing' | 'Paused';
let elapsed = 0;
const finished = () => ['cleared', 'won', 'lost'].includes(run.phase.type);
const ms = (t: number) => (t > 0 ? Math.ceil(t) + ' ms' : 'Ready');

function display(id: string, value: string) {
  const el = byId(id);
  if (el.textContent !== value) el.textContent = value;
}

function targetInfo(run: Run) {
  const b = run.boss;
  if (b) return ['Boss HP', b.hp + ' / ' + BOSS_HP[b.type]];
  if (setup.kind === 'miniBoss') {
    return ['Mini-boss HP', (run.enemies[0]?.hp ?? 0) + ' / ' + MINI_BOSSES[setup.encounter.id].hp];
  }
  if (run.theme.hazard === 'plants') return ['Plant', run.plants[0]?.state ?? 'Defeated'];
  if (run.theme.hazard === 'icicles') return ['Icicles', run.icicles.type];
  if (run.fragiles.length) {
    const broken = run.fragiles.filter((t) => t.state === 'broken').length;
    return ['Broken tiles', broken + ' / ' + run.fragiles.length];
  }
  if (run.layout.loot.length) return ['Pickups', run.items.length + ' left'];
  return ['Enemies', run.enemies.length + ' left'];
}

function paint() {
  draw(screen);
  const p = run.player;
  const [label, value] = targetInfo(run);
  const done = finished();
  display('status', run.phase.type === 'playing' ? mode : run.phase.type);
  display('frame', 'Tick ' + Math.round(run.time / STEP));
  display('playback', done ? 'Replay' : mode === 'Playing' ? 'Pause' : 'Play');
  (byId('step') as HTMLButtonElement).disabled = done;
  pickups.disabled = done;
  const mainWeapon =
    p.weapon === 'flamethrower'
      ? 'Flame ' + p.flameFuel + '%'
      : p.weapon === 'rifle' && p.spread > 0
        ? 'Triple ' + (p.spread / 1000).toFixed(2) + 's'
        : weapons[p.weapon];
  display('weapon', run.lamp ? 'Pistol' : mainWeapon);
  lamp.setAttribute('aria-pressed', String(run.lamp));
  display('reload', ms(p.reload));
  display('dash', ms(p.cooldown));
  display('target-label', label);
  display('target', value);
}

function reset() {
  resetControls();
  const params = new URLSearchParams({ scene: scene.value, weapon: loadout.value });
  if (half.checked) params.set('hp', 'half');
  setup = readSetup(params);
  if (setup.kind === 'room') {
    half.checked = false;
    params.delete('hp');
  }
  byId('rage').hidden = setup.kind === 'room';
  display('hint', setup.encounter.hint);
  history.replaceState(null, '', '?' + params);
  run = createScenario(setup);
  lamp.hidden = run.theme.hazard !== 'darkness';
  draw = renderer(run, { menus: false });
  elapsed = 0;
  mode = 'Ready';
  paint();
}

function tick(input: Input) {
  run.step(input);
  for (const sound of run.sounds) sfx[sound]();
}

function toggle() {
  if (finished()) reset();
  mode = mode === 'Playing' ? 'Paused' : 'Playing';
  paint();
}

function step() {
  if (finished()) return;
  mode = 'Paused';
  elapsed = 0;
  tick(readInput());
  paint();
}

function action(id: string, handler: () => void) {
  const el = byId(id);
  el.onclick = (event) => {
    if (event.detail > 0) el.blur();
    handler();
  };
}
action('reset', reset);
action('playback', toggle);
action('step', step);
action('effects', () => {
  effects.setAttribute('aria-pressed', String(effects.getAttribute('aria-pressed') !== 'true'));
  paint();
});
action('audio', () => {
  sfx.muted = !sfx.muted;
  byId('audio').setAttribute('aria-pressed', String(!sfx.muted));
});
action('copy', async () => {
  try {
    await navigator.clipboard.writeText(location.href);
    display('copy', 'Link copied');
  } catch {
    display('copy', 'Copy address bar');
  }
  setTimeout(() => display('copy', 'Copy setup link'), 1600);
});
for (const [id, label] of [
  ['spread', 'Triple'],
  ['flamethrower', 'Flame'],
  ['missile', 'Missile'],
] as const) {
  const button = document.createElement('button');
  button.id = id;
  button.textContent = label;
  pickups.append(button);
  action(id, () => {
    run.equip(id);
    paint();
  });
}

// Keep arrow keys and Space native while editing a form field.
for (const field of [scene, loadout, half, speed]) {
  field.onkeydown = (e) => {
    if (e.code === 'Escape') field.blur();
    e.stopPropagation();
  };
  field.onchange = () => {
    if (!field.matches(':focus-visible')) field.blur();
    if (field !== speed) reset();
  };
}
setupControls();
window.addEventListener('keydown', (e) => {
  if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.code === 'KeyP' || e.code === 'Escape') toggle();
  if (e.code === 'Period') step();
  if (e.code === 'KeyR') reset();
});
window.addEventListener('blur', () => {
  if (mode === 'Playing' && !finished()) toggle();
});

reset();
let previous = performance.now();
function frame(now: number) {
  const delta = Math.min(100, now - previous);
  previous = now;
  if (!finished() && mode === 'Ready') {
    const input = readInput();
    if (Object.values(input).some(Boolean)) {
      mode = 'Playing';
      tick(input);
      paint();
    }
  } else if (!finished() && mode === 'Playing') {
    elapsed += delta * Number(speed.value);
    if (elapsed >= STEP) {
      while (elapsed >= STEP && !finished()) {
        tick(readInput());
        elapsed -= STEP;
      }
      paint();
    }
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
