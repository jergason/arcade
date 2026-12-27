import type Phaser from 'phaser';
import { feel } from './constants';
import type { Input } from './run';

const controls = ['left', 'right', 'jump', 'dash', 'shoot'] as const;
type Control = (typeof controls)[number];
const bindings: Partial<Record<string, Control>> = {
  ArrowLeft: 'left',
  KeyA: 'left',
  ArrowRight: 'right',
  KeyD: 'right',
  ArrowUp: 'jump',
  KeyW: 'jump',
  Space: 'shoot',
  ShiftLeft: 'dash',
  ShiftRight: 'dash',
  KeyX: 'dash',
};

// Track each physical key or finger separately, in press order.
const held = new Map<string | number, Control>();
const pressed = new Set<Control>();

export function resetControls() {
  held.clear();
  pressed.clear();
  document.querySelectorAll('#touch-controls .active').forEach((el) => el.classList.remove('active'));
}

export function sceneKeys(scene: Phaser.Scene, handler: (e: KeyboardEvent) => void) {
  window.addEventListener('keydown', handler);
  scene.events.once('shutdown', () => window.removeEventListener('keydown', handler));
}

function setTouch(pointer: number, action: Control | null) {
  const previous = held.get(pointer);
  if (previous === action) return;
  held.delete(pointer);
  if (previous && ![...held].some(([id, key]) => typeof id === 'number' && key === previous))
    document.getElementById('btn-' + previous)!.classList.remove('active');
  if (action) {
    held.set(pointer, action);
    pressed.add(action);
    document.getElementById('btn-' + action)!.classList.add('active');
  }
}

export function setupControls() {
  window.addEventListener('keydown', (e) => {
    const action = bindings[e.code];
    if (
      !action ||
      e.metaKey ||
      e.ctrlKey ||
      e.altKey ||
      e.target instanceof HTMLButtonElement ||
      e.target instanceof HTMLAnchorElement
    )
      return;
    e.preventDefault();
    if (e.repeat && feel.enabled) return;
    if (!e.repeat) pressed.add(action);
    held.set(e.code, action);
  });
  window.addEventListener('keyup', (e) => held.delete(e.code));
  window.addEventListener('blur', resetControls);

  for (const action of controls) {
    const el = document.getElementById('btn-' + action)!;
    el.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      el.setPointerCapture(e.pointerId);
      setTouch(e.pointerId, action);
    });
    if (feel.enabled && (action === 'left' || action === 'right')) {
      el.addEventListener('pointermove', (e) => {
        if (!held.has(e.pointerId)) return;
        const id = document.elementFromPoint(e.clientX, e.clientY)?.id;
        if (id === 'btn-left') setTouch(e.pointerId, 'left');
        if (id === 'btn-right') setTouch(e.pointerId, 'right');
      });
    }
    el.addEventListener('lostpointercapture', (e) => setTouch(e.pointerId, null));
    el.addEventListener('contextmenu', (e) => e.preventDefault());
  }
}

export function movementAxis(actions: readonly Control[]): Input['axis'] {
  const left = actions.lastIndexOf('left');
  const right = actions.lastIndexOf('right');
  if (left === right || (!feel.enabled && left >= 0 && right >= 0)) return 0;
  return right > left ? 1 : -1;
}

export function readInput(): Input {
  const actions = [...held.values()];
  const input: Input = {
    axis: movementAxis(actions),
    jump: pressed.has('jump'),
    held: actions.includes('jump'),
    shoot: pressed.has('shoot'),
    shootHeld: actions.includes('shoot'),
    dash: pressed.has('dash'),
  };
  pressed.clear();
  return input;
}
