import Phaser from 'phaser';
import { agentInput, initAgentMode, updateAgentState } from './agentAPI';
import { boardScale } from './art';
import { REFILL_SECONDS, SNEAK_SECONDS, STEP } from './constants';
import { rooms, type Route } from './procgen';
import { bestFor, loadRecords, sample, saveRecord, type Trace } from './records';
import { CAPTURE_SECONDS, renderer } from './render';
import { createRun, tick, type Input, type Run } from './run';
import { Sound } from './sound';
import { type Action, briefing, clock, dialog, drawHeader, element, finish, hud, initialRoute, linkRoom, remix, stages } from './ui';
import { nearestConeDistance } from './vision';

export class GameScene extends Phaser.Scene {
  private run!: Run;
  private draw!: ReturnType<typeof renderer>;
  private surface!: Phaser.Textures.CanvasTexture;
  private soundFx = new Sound();
  private readonly reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  private paused = false;
  private timeBank = 0;
  private motion = 0;
  private keys = new Set<string>();
  private finger: number | null = null;
  private stick = { x: 0, y: 0 };
  private sneak = false;
  private panelDelay = 0;
  private trace: Trace = [];
  private rival: Trace = [];
  private report: ReturnType<typeof finish> | null = null;

  create() {
    const { width, height } = this.scale;
    this.surface = this.textures.createCanvas('board', width, height)!;
    this.surface.context.scale(boardScale, boardScale);
    this.add.image(0, 0, 'board').setOrigin(0);
    loadRecords();
    drawHeader();
    this.bindControls();
    this.loadRoom(initialRoute(new URLSearchParams(location.search)));
    initAgentMode({
      restart: () => this.retry(),
      nextLevel: () => this.next(),
    });
    this.publish();
  }

  private loadRoom(route: Route, racing = false) {
    this.resetInput();
    this.hidePanel();
    this.panelDelay = 0;
    this.timeBank = 0;
    this.motion = 0;
    this.run = createRun(route);
    linkRoom(route);
    this.report = null;
    this.rival = racing ? bestFor(route)?.trace ?? [] : [];
    this.trace = [];
    sample(this.trace, this.run);
    this.draw = renderer(this.surface.context, this.run);
    this.paint();
  }

  private retry() {
    this.loadRoom(this.run.route, this.rival.length > 0);
    this.soundFx.play('retry');
  }

  private next() {
    const { route } = this.run;
    this.loadRoom(route.mode === 'campaign' && route.level === rooms.length
      ? remix() : { ...route, level: route.level + 1 });
  }

  private hidePanel() {
    element('overlay').hidden = true;
    this.paused = false;
    element('pause').removeAttribute('disabled');
    element('pause').classList.remove('alt');
    element('pause').setAttribute('aria-label', 'Pause game');
    element('pause').title = 'Pause (Esc)';
  }

  private raceActions(): Action[] {
    const route = this.run.route;
    return bestFor(route)?.trace.length ? [['Race best', () => this.loadRoom(route, true)]] : [];
  }

  private pause(choose = false) {
    if (this.run.phase === 'won' || this.run.phase === 'caught') return;
    if (this.paused && !choose) return this.hidePanel();
    this.resetStick();
    this.paused = true;
    element('pause').classList.add('alt');
    element('pause').setAttribute('aria-label', 'Resume game');
    element('pause').title = 'Resume (Esc)';
    const chooseRoom = () => stages(this.run, r => this.loadRoom(r), choose ? () => this.hidePanel() : show);
    const show = () => dialog(this.run, 'Paused',
      'Reach the green exit. Grab all three gems unseen for a perfect run.\n' +
      `Sneak for up to ${SNEAK_SECONDS}s. Stand or run to refill in ${REFILL_SECONDS}s.\n` +
      (briefing(this.run) || 'Sneaking shortens camera range and silences footsteps. Striped beams fill exposure 3× faster.'),
      [['Resume', () => this.hidePanel()], ['Retry', () => this.retry()],
        ['Rooms', chooseRoom], ...this.raceActions()]);
    if (choose) chooseRoom();
    else show();
  }

  private result() {
    const run = this.run;
    const showRooms = () => stages(run, r => this.loadRoom(r), () => this.result());
    if (this.report) {
      const { rank, result } = this.report;
      const last = run.route.mode === 'campaign' && run.route.level === rooms.length;
      dialog(run, last ? 'All clear' : rank, (last ? rank + '  ·  ' : '') + result,
        [[last ? 'Remix' : 'Next room', () => this.next()], ['Retry', () => this.retry()], ['Rooms', showRooms], ...this.raceActions()]);
    } else {
      const tip = run.seenBy > 1 ? 'Striped overlaps fill exposure 3× faster.'
        : run.guards.some(g => g.detected) ? 'Sneak to keep patrols from hearing you.'
        : 'Slip behind cover to drain exposure.';
      dialog(run, 'Caught', clock(run.elapsed) + '  ·  ' + run.loot + '/3 gems\n' + tip,
        [['Retry', () => this.retry()], ['Rooms', showRooms]]);
    }
  }

  private bindControls() {
    const controller = new AbortController();
    const { signal } = controller;
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && !agentInput.enabled && !this.paused && this.run.phase === 'playing') this.pause();
    }, { signal });
    this.events.once('shutdown', () => { controller.abort(); this.soundFx.close(); });
    window.addEventListener('keydown', event => {
      if (event.metaKey || event.altKey || event.ctrlKey) return;
      const code = event.code;
      if (code.startsWith('Arrow') || code === 'Space') event.preventDefault();
      if (event.repeat) return;
      this.soundFx.unlock();
      if (code === 'Escape' || code === 'KeyP') return this.pause();
      if (code === 'KeyM') return element('sound').click();
      if (code === 'KeyR') return this.retry();
      if (code === 'KeyN' && this.run.phase === 'won') return this.next();
      if ((code === 'Enter' || code === 'Space') && this.panelDelay > 0) {
        return this.run.phase === 'won' ? this.next() : this.retry();
      }
      if (code === 'Enter' || code === 'Space') {
        if (event.target instanceof HTMLButtonElement) {
          event.preventDefault();
          event.target.click();
        } else if (!element('overlay').hidden) {
          element('actions').querySelector('button')?.click();
        }
        return;
      }
      if (!this.paused || code.startsWith('Shift')) this.keys.add(code);
    }, { signal });
    window.addEventListener('keyup', e => this.keys.delete(e.code), { signal });
    window.addEventListener('blur', () => {
      this.keys.clear();
      this.resetStick();
      if (!agentInput.enabled && !this.paused && this.run.phase === 'playing') this.pause();
    }, { signal });
    window.addEventListener('pointerdown', () => this.soundFx.unlock(), { signal });
    const click = (id: string, fn: () => void) => element(id).addEventListener('click', () => {
      element(id).blur();
      fn();
    }, { signal });
    click('remix', () => this.loadRoom(remix()));
    click('room', () => {
      if (this.run.phase === 'caught' || this.run.phase === 'won') {
        this.panelDelay = 0;
        stages(this.run, r => this.loadRoom(r), () => this.result());
      } else this.pause(true);
    });
    click('pause', () => this.pause());
    click('sound', () => {
      const muted = this.soundFx.muted = !this.soundFx.muted;
      const action = muted ? 'Enable sound' : 'Mute sound';
      element('sound').setAttribute('aria-label', action);
      element('sound').title = action + ' (M)';
      element('sound').classList.toggle('alt', muted);
      this.soundFx.unlock();
      this.soundFx.play('retry');
    });
    click('retry', () => this.retry());
    click('sneak', () => this.setSneak(!this.sneak));
    const stick = element('stick');
    const drag = (e: PointerEvent) => {
      if (e.pointerId !== this.finger) return;
      const bounds = stick.getBoundingClientRect();
      const x = e.clientX - bounds.left - bounds.width / 2;
      const y = e.clientY - bounds.top - bounds.height / 2;
      const radius = bounds.width * 0.3;
      const scale = Math.max(radius, Math.hypot(x, y));
      this.stick = { x: Math.abs(x) > 0.2 * scale ? x / scale : 0, y: Math.abs(y) > 0.2 * scale ? y / scale : 0 };
      this.drawStick();
    };
    stick.addEventListener('pointerdown', e => {
      this.finger = e.pointerId;
      stick.setPointerCapture(e.pointerId);
      drag(e);
    }, { signal });
    stick.addEventListener('pointermove', drag, { signal });
    stick.addEventListener('lostpointercapture', e => {
      if (e.pointerId === this.finger) this.resetStick();
    }, { signal });
  }

  private drawStick() {
    const thumb = element('stick').firstElementChild as HTMLElement;
    thumb.style.transform = 'translate(' + this.stick.x * 55 + '%, ' + this.stick.y * 55 + '%)';
  }

  private resetStick() {
    this.finger = null;
    this.stick = { x: 0, y: 0 };
    this.drawStick();
  }

  private setSneak(on: boolean) {
    this.sneak = on;
    element('sneak').setAttribute('aria-pressed', String(on));
  }

  private resetInput() {
    this.keys.clear();
    this.setSneak(false);
    this.resetStick();
  }

  private controls(): Input {
    if (agentInput.enabled) return { x: agentInput.vx, y: agentInput.vy, sneak: agentInput.sneaking };
    const key = (a: string, b: string) => Number(this.keys.has(a) || this.keys.has(b));
    return {
      x: this.stick.x || key('KeyD', 'ArrowRight') - key('KeyA', 'ArrowLeft'),
      y: this.stick.y || key('KeyS', 'ArrowDown') - key('KeyW', 'ArrowUp'),
      sneak: this.sneak || !!key('ShiftLeft', 'ShiftRight'),
    };
  }

  update(_time: number, delta: number) {
    const stepping = agentInput.enabled && agentInput.stepMode;
    if (stepping && agentInput.pendingSteps <= 0) return;
    if (stepping) agentInput.pendingSteps--;
    if (this.paused) return;
    const dt = stepping ? agentInput.fixedDt / 1000 : Math.min(0.1, delta / 1000);
    const before = this.run;
    if (before.phase === 'won' || before.phase === 'caught') {
      if (this.panelDelay > 0) {
        this.motion += dt;
        this.draw(before, this.motion, this.rival, this.reducedMotion.matches);
        this.panelDelay -= dt;
        if (this.panelDelay < 1e-9) {
          this.panelDelay = 0;
          this.result();
        }
      }
      return;
    }
    this.motion += dt;
    this.timeBank += dt;
    const input = this.controls();
    while (this.timeBank + 1e-9 >= STEP) {
      this.run = tick(this.run, input, STEP);
      sample(this.trace, this.run);
      this.timeBank -= STEP;
    }
    if (this.sneak && this.run.sneak.mode === 'spent') this.setSneak(false);
    if (this.run.device.kind !== before.device.kind) {
      this.soundFx.play(before.device.kind === 'duct' ? 'duct'
        : before.device.kind === 'blackout' ? 'restore' : 'blackout');
    }
    if (this.run.loot > before.loot) this.soundFx.play('gem');
    if (this.run.seenBy && !before.seenBy) this.soundFx.play('alarm');
    if (before.exposure > 0 && !this.run.exposure) this.soundFx.play('clear');
    if (this.run.phase === 'won') {
      this.report = finish(this.run);
      if (!agentInput.enabled) saveRecord(this.run, this.trace);
    }
    if (this.run.phase === 'won' || this.run.phase === 'caught') {
      element('pause').setAttribute('disabled', '');
      this.soundFx.play(this.run.phase);
      this.panelDelay = this.run.phase === 'caught' && !this.reducedMotion.matches ? CAPTURE_SECONDS : 0.33;
    }
    this.paint();
  }

  private paint() {
    this.draw(this.run, this.motion, this.rival, this.reducedMotion.matches);
    hud(this.run, this.rival.length > 0);
    this.publish();
  }

  private publish() {
    if (!agentInput.enabled) return;
    const r = this.run;
    const { x, y } = r.player;
    updateAgentState({
      route: r.route, device: r.device, room: r.room,
      playerX: x, playerY: y, playerAngle: r.angle, moving: r.moving, sneak: r.sneak,
      cams: r.cameras, guards: r.guards, exitX: r.room.exit.x, exitY: r.room.exit.y,
      caught: r.phase === 'caught', won: r.phase === 'won', exposure: r.exposure, seenBy: r.seenBy,
      ghost: r.ghost, gems: r.gems, level: r.route.level, elapsed: r.elapsed, grid: r.room.grid,
      proximity: Math.min(...[...r.cameras, ...r.guards].map(s => nearestConeDistance(r.room.grid, x, y, s))),
    });
  }
}
