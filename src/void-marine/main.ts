/// <reference types="vite/client" />
import Phaser from 'phaser';
import { GAME_W, GAME_H, feel } from './constants';
import { TitleScene } from './TitleScene';
import { GameScene } from './GameScene';
import { setupControls } from './touch';
import { sfx } from './sfx';
import { effects } from './ui';

setupControls();
const cabinet = document.getElementById('cabinet')!;
const sound = document.getElementById('sound')!;
const fullscreen = document.getElementById('fullscreen')!;

const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
effects.hidden = !feel.enabled;
effects.title = 'Screen shake and flashes (V)';
effects.setAttribute('aria-pressed', String(!motion.matches));
effects.onclick = () => {
  effects.setAttribute('aria-pressed', String(effects.getAttribute('aria-pressed') !== 'true'));
  effects.blur();
};

function toggleButton(el: HTMLElement, active: boolean, label: string) {
  el.setAttribute('aria-pressed', String(active));
  el.setAttribute('aria-label', label);
  el.title = label;
  el.blur();
}
sound.onclick = () => {
  sfx.muted = !sfx.muted;
  toggleButton(sound, sfx.muted, sfx.muted ? 'Enable sound (M)' : 'Mute sound (M)');
  if (!sfx.muted) sfx.jump();
};

function expand(active: boolean) {
  cabinet.classList.toggle('expanded', active);
  toggleButton(fullscreen, active, active ? 'Exit fullscreen (F)' : 'Fullscreen (F)');
}
fullscreen.onclick = async () => {
  const active = !cabinet.classList.contains('expanded');
  expand(active);
  if (document.fullscreenElement) await document.exitFullscreen();
  else if (active)
    await cabinet.requestFullscreen?.().catch(() => {
      /* use window size */
    });
};
document.addEventListener('fullscreenchange', () => expand(!!document.fullscreenElement));
window.addEventListener('keydown', (e) => {
  if (e.repeat || e.altKey || e.ctrlKey || e.metaKey) return;
  if (e.code === 'KeyM') sound.click();
  if (feel.enabled && e.code === 'KeyV') effects.click();
  if (e.code === 'KeyF') fullscreen.click();
});
new Phaser.Game({
  type: Phaser.CANVAS,
  width: GAME_W,
  height: GAME_H,
  parent: 'game-container',
  pixelArt: true,
  audio: { noAudio: true },
  scene: [TitleScene, GameScene],
  scale: { mode: Phaser.Scale.NONE },
});
