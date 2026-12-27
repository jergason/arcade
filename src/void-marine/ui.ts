import Phaser from 'phaser';
import { GAME_H, GAME_W } from './constants';
import { polygon, print, rect, type Paint } from './pixels';

export const primary = document.getElementById('primary') as HTMLButtonElement;
export const secondary = document.getElementById('secondary') as HTMLButtonElement;
export const pause = document.getElementById('pause') as HTMLButtonElement;
export const effects = document.getElementById('effects') as HTMLButtonElement;

export function surface(scene: Phaser.Scene) {
  const texture = scene.textures.exists('screen')
    ? (scene.textures.get('screen') as Phaser.Textures.CanvasTexture)
    : scene.textures.createCanvas('screen', GAME_W, GAME_H)!;
  scene.add.image(0, 0, 'screen').setOrigin(0);
  texture.context.imageSmoothingEnabled = false;
  return texture.context;
}

let best = 0;
try {
  best = Number(localStorage.getItem('void-marine.best')) || 0;
} catch {
  /* private window */
}

export function bestScore(score = 0) {
  if (score > best) {
    best = score;
    try {
      localStorage.setItem('void-marine.best', String(best));
    } catch {
      /* session only */
    }
  }
  return best;
}

export function announce(text: string) {
  document.getElementById('message')!.textContent = text;
}

export function setButton(
  el: HTMLButtonElement,
  label: string,
  x: number,
  y: number,
  w: number,
  h: number,
  action: () => void,
) {
  el.setAttribute('aria-label', label);
  Object.assign(el.style, {
    left: (x - w / 2) / 8 + '%',
    top: y / 4.5 + '%',
    width: w / 8 + '%',
    height: h / 4.5 + '%',
  });
  el.hidden = false;
  el.onclick = () => {
    el.blur();
    action();
  };
}

export function button(c: Paint, label: string, x: number, y: number, width: number) {
  const hover = primary.matches(':hover,:focus-visible');
  const pressed = primary.matches(':active');
  const left = x - width / 2;
  const ink = '#170f32';
  y += pressed ? 4 : 0;
  rect(c, ink, left - 4, y + 4, width + 8, 50);
  rect(c, ink, left + 4, y - 4, width - 8, 66);
  rect(c, '#a64637', left + 4, y + 2, width - 8, 54);
  rect(c, '#df732d', left, y + 6, width, 46);
  rect(c, hover ? '#ffdf72' : '#ffc248', left, y + 5, width, 39);
  rect(c, hover ? '#ffdf72' : '#ffc248', left + 5, y, width - 10, 48);
  rect(c, '#fff0ad', left + 5, y, width - 10, 4);
  rect(c, '#ffeb82', left, y + 4, 4, 38);
  rect(c, '#ed8e31', left + 4, y + 44, width - 8, 4);
  const start = Math.round(x - (label.length * 20 - 3 + 32) / 2);
  polygon(c, ink, start, y + 12, start + 17, y + 24, start, y + 36);
  print(c, label, x + 16, y + 14, ink, 3, 'center', true);
}
