import Phaser from 'phaser';
import { WIDTH, HEIGHT } from './constants';
import { GameScene } from './GameScene';
import './game.css';

new Phaser.Game({
  type: Phaser.CANVAS,
  parent: 'stage',
  width: WIDTH,
  height: HEIGHT,
  backgroundColor: '#111d30',
  scene: [GameScene],
  audio: { noAudio: true },
  input: { keyboard: false, mouse: false, touch: false },
  scale: { mode: Phaser.Scale.NONE },
});
