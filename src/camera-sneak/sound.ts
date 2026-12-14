type Cue = 'gem' | 'alarm' | 'caught' | 'won' | 'retry' | 'clear' | 'duct' | 'blackout' | 'restore';

const notes: Record<Cue, number[]> = {
  duct: [880, 440, 990],
  blackout: [659, 330, 165],
  restore: [220, 440],
  gem: [880, 1320, 1760],
  alarm: [590, 750],
  caught: [392, 311, 247, 147],
  won: [523, 659, 784, 1047, 1319],
  retry: [262, 523],
  clear: [740, 554],
};

export class Sound {
  private ctx?: AudioContext;
  muted = false;

  unlock() {
    if (this.muted || !window.AudioContext) return;
    this.ctx ??= new AudioContext();
    if (this.ctx.state === 'suspended') void this.ctx.resume();
  }

  play(cue: Cue) {
    const ctx = this.ctx;
    if (!ctx || this.muted) return;
    notes[cue].forEach((frequency, i) => {
      const osc = ctx.createOscillator();
      const volume = ctx.createGain();
      const start = ctx.currentTime + i * (cue === 'gem' ? 0.05 : 0.088);
      osc.type = cue === 'alarm' || cue === 'caught' ? 'square' : 'triangle';
      osc.frequency.value = frequency;
      volume.gain.setValueAtTime(0, start);
      volume.gain.linearRampToValueAtTime(osc.type === 'square' ? 0.035 : 0.095, start + 0.006);
      volume.gain.exponentialRampToValueAtTime(0.0001, start + 0.24);
      osc.connect(volume).connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.25);
    });
  }

  close() { void this.ctx?.close(); }
}
