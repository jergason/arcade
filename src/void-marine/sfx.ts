export class SFX {
  private ctx?: AudioContext;
  muted = false;

  // Short notes follow simulation time. Pausing never leaves a loop running.
  beat(step: number, level: number, boss: boolean) {
    const roots = [
      [0, -5, -2, -7],
      [0, 1, -5, -2],
      [0, 3, 7, 5],
      [0, -2, 3, -4],
    ];
    const bar = Math.floor(step / 16) % 4;
    const root = 110 * 2 ** ((roots[level][bar] + (boss ? -2 : 0)) / 12);
    const beat = step % 16;
    if (beat % 4 === 0 || beat === 10 || (boss && beat % 4 === 2)) {
      this._play(beat === 10 ? root : root / 2, 0.22, 'triangle', null, 0.075);
    }
    if (beat === 0 || beat === 8 || (boss && beat === 14)) this._play(112, 0.105, 'sine', 38, 0.09);
    if ([2, 5, 7, 11, 14].includes(beat)) {
      const scale = [0, 7, 12, 15, 19, 15, 12, 7];
      const index = (Math.floor(beat / 2) + bar + level) % scale.length;
      this._play(root * 2 * 2 ** (scale[index] / 12), 0.14, 'square', null, 0.012);
    }
  }

  private _play(f: number, d: number, t: OscillatorType = 'square', fe: number | null = null, v = 0.15) {
    if (this.muted || !window.AudioContext) return;
    this.ctx ??= new AudioContext();
    if (this.ctx.state === 'suspended') void this.ctx.resume();
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = t;
    o.frequency.setValueAtTime(f, this.ctx.currentTime);
    if (fe !== null) o.frequency.exponentialRampToValueAtTime(Math.max(fe, 20), this.ctx.currentTime + d);
    g.gain.setValueAtTime(v, this.ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + d);
    o.connect(g);
    g.connect(this.ctx.destination);
    o.start();
    o.stop(this.ctx.currentTime + d);
  }

  shoot() {
    this._play(610, 0.09, 'triangle', 108, 0.14);
  }
  pistol() {
    this._play(870, 0.055, 'square', 190, 0.045);
  }
  flame() {
    this._play(190, 0.07, 'sawtooth', 95, 0.075);
  }
  missile() {
    this._play(320, 0.22, 'sawtooth', 90, 0.16);
    setTimeout(() => this._play(140, 0.18, 'triangle', 55, 0.12), 50);
  }
  explode() {
    this._play(95, 0.38, 'sawtooth', 22, 0.26);
    setTimeout(() => this._play(62, 0.32, 'square', 18, 0.2), 70);
  }
  chomp() {
    this._play(240, 0.12, 'sawtooth', 58, 0.2);
    setTimeout(() => this._play(110, 0.14, 'square', 38, 0.16), 55);
  }
  struggle() {
    this._play(290, 0.08, 'square', 460, 0.11);
  }
  plantBreak() {
    this._play(380, 0.12, 'square', 820, 0.14);
    setTimeout(() => this._play(560, 0.16, 'triangle', 1240, 0.12), 70);
  }
  tileCrack() {
    this._play(940, 0.045, 'triangle', 520, 0.085);
  }
  tileBreak() {
    this._play(260, 0.13, 'sawtooth', 75, 0.14);
    setTimeout(() => this._play(680, 0.06, 'square', 280, 0.07), 25);
  }
  tileReform() {
    this._play(460, 0.09, 'sine', 920, 0.065);
  }
  hit() {
    this._play(200, 0.15, 'sawtooth', 80, 0.12);
  }
  enemyDie() {
    this._play(300, 0.1, 'square', 100, 0.1);
    setTimeout(() => this._play(150, 0.15, 'sawtooth', 40, 0.1), 50);
  }
  playerHit() {
    this._play(150, 0.3, 'sawtooth', 30, 0.2);
    setTimeout(() => this._play(100, 0.2, 'square', 20, 0.15), 100);
  }
  jump() {
    this._play(250, 0.1, 'square', 500, 0.08);
  }
  death() {
    for (let i = 0; i < 5; i++) setTimeout(() => this._play(200 - i * 30, 0.2, 'sawtooth', 30, 0.15), i * 80);
  }
  powerup() {
    this._play(440, 0.1, 'square', 880, 0.1);
    setTimeout(() => this._play(660, 0.1, 'square', 1320, 0.1), 100);
    setTimeout(() => this._play(880, 0.15, 'square', 1760, 0.1), 200);
  }
  bossHit() {
    this._play(180, 0.09, 'square', 63, 0.055);
  }
  bossShoot() {
    this._play(180, 0.15, 'sawtooth', 90, 0.1);
  }
  bossSlam() {
    this._play(60, 0.4, 'sawtooth', 20, 0.25);
    setTimeout(() => this._play(40, 0.3, 'square', 15, 0.2), 150);
  }
  victory() {
    [440, 554, 659, 880].forEach((f, i) =>
      setTimeout(() => this._play(f, 0.2, 'square', f * 1.5, 0.12), i * 150),
    );
  }
  levelComplete() {
    [523, 659, 784, 1047].forEach((f, i) =>
      setTimeout(() => this._play(f, 0.15, 'square', f * 1.2, 0.1), i * 120),
    );
  }
  lavaWarn() {
    this._play(80, 0.5, 'sawtooth', 40, 0.1);
  }
  freeze() {
    this._play(1200, 0.2, 'sine', 600, 0.08);
    setTimeout(() => this._play(800, 0.15, 'sine', 400, 0.06), 100);
  }
  dash() {
    this._play(560, 0.18, 'sawtooth', 65, 0.075);
  }
  dashReady() {
    this._play(760, 0.085, 'sine', 1320, 0.055);
  }
  crystal() {
    this._play(1350, 0.085, 'sine', 2100, 0.09);
  }
}

export const sfx = new SFX();
