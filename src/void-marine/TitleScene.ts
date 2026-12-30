import Phaser from 'phaser';
import { layer, print, rect, type Paint } from './pixels';
import { scenery, sparkle } from './scenery';
import { titleMarine } from './portrait';
import { sceneKeys } from './touch';
import { newRun } from './run';
import { LEVELS } from './levels';
import { sfx } from './sfx';
import { announce, bestScore, button, primary, secondary, setButton, surface } from './ui';

const letters: Record<string, string[]> = {
  V: [
    '1100011',
    '1100011',
    '1100011',
    '1100011',
    '1100011',
    '1100011',
    '0110110',
    '0110110',
    '0011100',
    '0011100',
  ],
  O: [
    '0111110',
    '1111111',
    '1100011',
    '1100011',
    '1100011',
    '1100011',
    '1100011',
    '1100011',
    '1111111',
    '0111110',
  ],
  I: Array(10).fill('11'),
  D: [
    '1111110',
    '1111111',
    '1100011',
    '1100011',
    '1100011',
    '1100011',
    '1100011',
    '1100011',
    '1111111',
    '1111110',
  ],
  M: [
    '110000011',
    '111000111',
    '111101111',
    '111111111',
    '110111011',
    '110010011',
    '110000011',
    '110000011',
    '110000011',
    '110000011',
  ],
  A: [
    '0111110',
    '1111111',
    '1100011',
    '1100011',
    '1111111',
    '1111111',
    '1100011',
    '1100011',
    '1100011',
    '1100011',
  ],
  R: [
    '1111110',
    '1111111',
    '1100011',
    '1100011',
    '1111110',
    '1111100',
    '1101110',
    '1100111',
    '1100011',
    '1100011',
  ],
  N: [
    '1100011',
    '1110011',
    '1110011',
    '1111011',
    '1111011',
    '1101111',
    '1101111',
    '1100111',
    '1100111',
    '1100011',
  ],
  E: ['111111', '111111', '110000', '110000', '111110', '111110', '110000', '110000', '111111', '111111'],
};

function word(
  c: Paint,
  label: string,
  center: number,
  top: number,
  sx: number,
  sy: number,
  colors: string[],
) {
  const glyphs = [...label].map((ch) => letters[ch]);
  const width = glyphs.reduce((w, g) => w + g[0].length * sx + 3, -3);
  const height = 10 * sy;
  function stamp(offset: number, border: number, flat?: string) {
    let left = Math.round(center - width / 2);
    for (const glyph of glyphs) {
      for (let y = 0; y < height; y++) {
        const row = glyph[Math.floor(y / sy)];
        const above = glyph[Math.floor((y - 1) / sy)];
        const below = glyph[Math.floor((y + 1) / sy)];
        for (let j = 0; j < row.length; j++) {
          if (row[j] === '0') continue;
          const x = left + j * sx + Math.floor((height / 2 - y) / 5);
          const color =
            above?.[j] !== '1'
              ? colors[0]
              : below?.[j] !== '1'
                ? colors[4]
                : colors[y < height * 0.49 ? 1 : y < height * 0.76 ? 2 : 3];
          rect(c, flat || color, x - border, top + y + offset - border, sx + border * 2, 1 + border * 2);
        }
      }
      left += glyph[0].length * sx + 3;
    }
  }
  stamp(5, 3, '#100d32');
  stamp(0, 3, '#100d32');
  stamp(4, 0, colors[5]);
  stamp(2, 0, colors[4]);
  stamp(0, 0);
}

function logo() {
  return layer(400, 225, (c) => {
    for (let i = 0; i < 3; i++) {
      const y = 48 + i * 8;
      for (const [x, w] of [
        [27 + i * 4, 32 - i * 4],
        [177, 31 - i * 5],
      ]) {
        rect(c, '#100d32', x - 2, y - 2, w + 4, 10);
        rect(c, '#6355b7', x, y, w, 6);
        rect(c, '#bbb4fa', x, y, w, 4);
        rect(c, '#f5edff', x, y, w, 1);
      }
    }
    word(c, 'VOID', 118, 30, 4.5, 5, ['#ffffff', '#fffaff', '#e3ddff', '#c5bffe', '#7161cc', '#473294']);
    word(c, 'MARINE', 116, 87, 4.5, 4, ['#d5ffff', '#68ffef', '#32f2e7', '#21cdde', '#177db2', '#2f418a']);
    sparkle(c, 82, 30, '#ffffff');
    sparkle(c, 165, 87, '#ffffff');
  });
}

export class TitleScene extends Phaser.Scene {
  constructor() {
    super('TitleScene');
  }

  create() {
    const c = surface(this);
    const background = scenery(0, true);
    const marine = titleMarine();
    const title = logo();
    const start = (level = 0, practice = false) => {
      primary.hidden = secondary.hidden = true;
      sfx.powerup();
      this.scene.start('GameScene', { progress: newRun(level), practice });
    };
    setButton(primary, 'Start game', 232, 266, 264, 56, () => start());
    setButton(secondary, 'Debug mode', 232, 338, 264, 48, () => location.assign('/void-marine/debug/'));
    announce(
      'Void Marine. Enter or Space to start. Arrows or WASD to move and jump, Space to shoot, Shift to dash.',
    );
    sceneKeys(this, (e: KeyboardEvent) => {
      if (
        e.repeat ||
        e.altKey ||
        e.metaKey ||
        e.ctrlKey ||
        e.target instanceof HTMLButtonElement ||
        e.target instanceof HTMLAnchorElement
      )
        return;
      if (e.code === 'Space' || e.code === 'Enter') start();
      if (import.meta.env.DEV && LEVELS[Number(e.key) - 1]) start(Number(e.key) - 1, true);
    });
    this.update = (time: number) => {
      background(c, 0, time);
      marine(c, time);
      c.drawImage(title, 0, -24, 800, 450);
      button(c, 'START GAME', 232, 266, 264);
      const hover = secondary.matches(':hover,:focus-visible');
      const y = secondary.matches(':active') ? 342 : 338;
      rect(c, '#170f32', 96, y - 4, 272, 60);
      rect(c, hover ? '#68ffef' : '#9385e0', 100, y, 264, 48);
      rect(c, hover ? '#393271' : '#231d4b', 104, y + 4, 256, 40);
      print(c, 'DEBUG MODE', 232, y + 14, hover ? '#ffffff' : '#e3ddff', 3, 'center', true);
      const score = String(bestScore()).padStart(6, '0');
      rect(c, '#100d32cc', 114, 400, 236, 32);
      print(c, 'HIGH SCORE', 128, 409, '#f3ebff', 2);
      print(c, score, 336, 409, '#ffcf64', 2, 'right', true);
    };
  }
}
