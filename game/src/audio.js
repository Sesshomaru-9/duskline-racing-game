// Sound, synthesized live with WebAudio — no audio files, no network.
// Engine hum follows speed, tyres hiss on a drift, and the start lights beep.

export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.engineOsc = null;
    this.engineGain = null;
    this.skidGain = null;
  }

  ensure() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    // Engine: two detuned sawtooths through a low-pass filter.
    this.engineOsc = this.ctx.createOscillator();
    this.engineOsc.type = 'sawtooth';
    this.engineOsc.frequency.value = 60;
    const osc2 = this.ctx.createOscillator();
    osc2.type = 'square';
    osc2.frequency.value = 30;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 900;
    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.value = 0;
    const g2 = this.ctx.createGain();
    g2.gain.value = 0.4;
    this.engineOsc.connect(filter);
    osc2.connect(g2);
    g2.connect(filter);
    filter.connect(this.engineGain);
    this.engineGain.connect(this.ctx.destination);
    this.engineOsc.start();
    osc2.start();
    // Skid: looped white noise through a band-pass.
    const len = this.ctx.sampleRate * 0.5;
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1100;
    this.skidGain = this.ctx.createGain();
    this.skidGain.gain.value = 0;
    noise.connect(bp);
    bp.connect(this.skidGain);
    this.skidGain.connect(this.ctx.destination);
    noise.start();
  }

  // Called every frame while racing.
  update(speedNorm, drifting, racing) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const engineLevel = racing ? 0.05 + speedNorm * 0.05 : 0;
    this.engineGain.gain.setTargetAtTime(engineLevel, t, 0.08);
    this.engineOsc.frequency.setTargetAtTime(55 + speedNorm * 165, t, 0.06);
    this.skidGain.gain.setTargetAtTime(drifting && racing ? 0.09 : 0, t, 0.05);
  }

  beep(freq = 440, dur = 0.14, type = 'sine', level = 0.18) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.value = freq;
    g.gain.setValueAtTime(level, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g);
    g.connect(this.ctx.destination);
    o.start(t);
    o.stop(t + dur);
  }

  countdownBeep() { this.beep(440, 0.14); }
  goBeep() { this.beep(880, 0.32, 'sine', 0.24); }
  lapChime() { this.beep(660, 0.12); setTimeout(() => this.beep(990, 0.2), 110); }
  finishFanfare() {
    [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => this.beep(f, 0.22, 'triangle', 0.2), i * 130));
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.ctx && this.engineGain) {
      this.engineGain.gain.value = 0;
      this.skidGain.gain.value = 0;
    }
    return this.muted;
  }
}
