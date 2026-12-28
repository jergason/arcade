import Phaser from 'phaser';
import { boardScale } from './art';
import { WIDTH, HEIGHT } from './constants';
import { GameScene } from './GameScene';
import './game.css';

new Phaser.Game({
  type: Phaser.CANVAS,
  parent: 'stage',
  width: WIDTH * boardScale,
  height: HEIGHT * boardScale,
  backgroundColor: '#230f19',
  scene: [GameScene],
  audio: { noAudio: true },
  input: { keyboard: false, mouse: false, touch: false },
  scale: { mode: Phaser.Scale.NONE },
});
