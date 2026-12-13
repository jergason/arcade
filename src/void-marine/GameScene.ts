import Phaser from 'phaser';
import { STEP } from './constants';
import { newRun, Run, type Progress } from './run';
import { renderer } from './render';
import { readInput, resetControls, sceneKeys } from './touch';
import { sfx } from './sfx';
import { announce, bestScore, pause, primary, secondary, setButton, surface } from './ui';

export class GameScene extends Phaser.Scene {
  constructor() {
    super('GameScene');
  }

  create(data: { progress: Progress; practice: boolean }) {
    const c = surface(this);
    const run = new Run(data.progress);
    const draw = renderer(run, window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    let elapsed = 0;
    let paused = false;
    let practice = data.practice;
    let lastBeat = -1;
    const finished = () => ['lost', 'won', 'cleared'].includes(run.phase.type);
    const quit = () => this.scene.start('TitleScene');
    const proceed = () => {
      if (paused) setPaused(false);
      else if (run.phase.type === 'cleared') {
        const progress = { ...run.progress, level: run.progress.level + 1, doubleJump: true };
        this.scene.restart({ progress, practice });
      } else if (finished()) this.scene.restart({ progress: newRun(), practice: false });
    };

    function syncButtons() {
      resetControls();
      pause.hidden = finished();
      pause.setAttribute('aria-pressed', String(paused));
      pause.setAttribute('aria-label', paused ? 'Resume' : 'Pause');
      pause.title = paused ? 'Resume (Esc)' : 'Pause (Esc)';
      if (paused || finished()) {
        const label = paused ? 'Resume' : run.phase.type === 'cleared' ? 'Continue' : 'Play again';
        setButton(primary, label, 400, 249, 272, 56, proceed);
        setButton(secondary, 'Quit to title', 400, 324, 200, 38, quit);
        announce(
          (paused ? 'Paused' : run.phase.type) +
            '. Score ' +
            run.progress.score +
            '. ' +
            label +
            ' with Enter.',
        );
      } else {
        primary.hidden = secondary.hidden = true;
        announce(run.theme.name);
      }
    }
    function setPaused(value: boolean) {
      if (finished() || paused === value) return;
      paused = value;
      syncButtons();
      draw(c, paused);
    }
    pause.onclick = () => {
      pause.blur();
      setPaused(!paused);
    };
    const blur = () => setPaused(true);
    window.addEventListener('blur', blur);
    this.game.events.on(Phaser.Core.Events.HIDDEN, blur);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      window.removeEventListener('blur', blur);
      this.game.events.off(Phaser.Core.Events.HIDDEN, blur);
      pause.onclick = primary.onclick = secondary.onclick = null;
      pause.hidden = primary.hidden = secondary.hidden = true;
      resetControls();
    });
    sceneKeys(this, (e: KeyboardEvent) => {
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.code === 'Escape' || e.code === 'KeyP') setPaused(!paused);
      if (e.target instanceof HTMLButtonElement || e.target instanceof HTMLAnchorElement) return;
      if (e.code === 'Enter' && (finished() || paused)) proceed();
      if (e.code === 'KeyR' && finished()) proceed();
      if (import.meta.env.DEV && e.code === 'KeyB' && !paused && !run.boss && run.phase.type === 'playing') {
        practice = true;
        run.progress.doubleJump = true;
        run.player.x = run.layout.bossArenaX + 110;
        run.enterArena();
      }
    });
    syncButtons();
    this.update = (_time: number, delta: number) => {
      if (paused || finished()) return;
      elapsed += Math.min(100, delta);
      while (elapsed >= STEP && !finished()) {
        run.step(readInput());
        for (const sound of run.sounds) sfx[sound]();
        elapsed -= STEP;
      }
      const beat = Math.floor(run.time / 125);
      if (lastBeat !== beat && run.phase.type === 'playing') {
        sfx.beat(beat, run.progress.level, !!run.boss);
        lastBeat = beat;
      }
      if (!practice) bestScore(run.progress.score);
      if (finished()) {
        if (run.phase.type === 'won') sfx.victory();
        if (run.phase.type === 'cleared') sfx.levelComplete();
        syncButtons();
      }
      draw(c, paused);
    };
  }
}
