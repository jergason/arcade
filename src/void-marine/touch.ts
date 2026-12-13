import type Phaser from 'phaser';
import type { Input } from './run';

const held = new Set<string>();
const pressed = new Set<string>();
const controls = [
  'ArrowLeft',
  'ArrowRight',
  'ArrowUp',
  'KeyA',
  'KeyD',
  'KeyW',
  'Space',
  'ShiftLeft',
  'ShiftRight',
  'KeyX',
];

export function resetControls() {
  held.clear();
  pressed.clear();
  document.querySelectorAll('.active').forEach((el) => el.classList.remove('active'));
}

export function sceneKeys(scene: Phaser.Scene, handler: (e: KeyboardEvent) => void) {
  window.addEventListener('keydown', handler);
  scene.events.once('shutdown', () => window.removeEventListener('keydown', handler));
}

export function setupControls() {
  window.addEventListener('keydown', (e) => {
    if (
      !controls.includes(e.code) ||
      e.metaKey ||
      e.ctrlKey ||
      e.altKey ||
      e.target instanceof HTMLButtonElement ||
      e.target instanceof HTMLAnchorElement
    )
      return;
    e.preventDefault();
    if (!e.repeat) pressed.add(e.code);
    held.add(e.code);
  });
  window.addEventListener('keyup', (e) => held.delete(e.code));
  window.addEventListener('blur', resetControls);

  for (const id of ['left', 'right', 'jump', 'dash', 'shoot']) {
    const el = document.getElementById('btn-' + id)!;
    el.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      el.setPointerCapture(e.pointerId);
      el.classList.add('active');
      held.add(id);
      pressed.add(id);
    });
    el.addEventListener('lostpointercapture', () => {
      el.classList.remove('active');
      held.delete(id);
    });
    el.addEventListener('contextmenu', (e) => e.preventDefault());
  }
}

export function readInput(): Input {
  const down = (...keys: string[]) => keys.some((k) => held.has(k));
  const edge = (...keys: string[]) => keys.some((k) => pressed.has(k));
  const input = {
    axis: Number(down('right', 'KeyD', 'ArrowRight')) - Number(down('left', 'KeyA', 'ArrowLeft')),
    jump: edge('jump', 'ArrowUp', 'KeyW'),
    held: down('jump', 'ArrowUp', 'KeyW'),
    shoot: down('shoot', 'Space') || edge('shoot', 'Space'),
    dash: edge('dash', 'ShiftLeft', 'ShiftRight', 'KeyX'),
  };
  pressed.clear();
  return input;
}
