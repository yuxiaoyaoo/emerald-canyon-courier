// Synthesised sound: engine hum that follows the throttle, wind that
// follows airspeed, and little chimes for rings, the parcel and landing.
// Everything is generated with WebAudio — no audio files to load.

export class CourierAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.engineOsc = null;
    this.engineGain = null;
    this.windGain = null;
  }

  // Browsers require a user gesture before audio; called on first input.
  ensureStarted() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return;
    this.ctx = new AudioCtor();

    // Engine: two detuned saws through a lowpass, pitch from throttle.
    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.value = 0.0;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 420;
    this.engineOsc = this.ctx.createOscillator();
    this.engineOsc.type = 'sawtooth';
    this.engineOsc.frequency.value = 72;
    const sub = this.ctx.createOscillator();
    sub.type = 'triangle';
    sub.frequency.value = 36;
    this.engineOsc.connect(filter);
    sub.connect(filter);
    filter.connect(this.engineGain);
    this.engineGain.connect(this.ctx.destination);
    this.engineOsc.start();
    sub.start();
    this.subOsc = sub;

    // Wind: filtered noise, gain from airspeed.
    const noiseLength = this.ctx.sampleRate * 2;
    const buffer = this.ctx.createBuffer(1, noiseLength, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < noiseLength; i++) data[i] = Math.random() * 2 - 1;
    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;
    const band = this.ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = 900;
    band.Q.value = 0.6;
    this.windGain = this.ctx.createGain();
    this.windGain.gain.value = 0;
    noise.connect(band);
    band.connect(this.windGain);
    this.windGain.connect(this.ctx.destination);
    noise.start();
  }

  update(state) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const rpm = 58 + state.throttle * 86;
    this.engineOsc.frequency.setTargetAtTime(rpm, t, 0.12);
    this.subOsc.frequency.setTargetAtTime(rpm / 2, t, 0.12);
    this.engineGain.gain.setTargetAtTime(state.finished ? 0.012 : 0.045, t, 0.2);
    const wind = Math.max(0, (state.speed - 45) / 73) * 0.075;
    this.windGain.gain.setTargetAtTime(wind, t, 0.25);
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.ctx) {
      if (this.muted) this.ctx.suspend();
      else this.ctx.resume();
    }
    return this.muted;
  }

  tone(freq, when, duration, type = 'sine', gain = 0.14) {
    if (!this.ctx || this.muted) return;
    const start = this.ctx.currentTime + when;
    const osc = this.ctx.createOscillator();
    const env = this.ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    env.gain.setValueAtTime(0, start);
    env.gain.linearRampToValueAtTime(gain, start + 0.02);
    env.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    osc.connect(env);
    env.connect(this.ctx.destination);
    osc.start(start);
    osc.stop(start + duration + 0.05);
  }

  playEvent(event) {
    if (!this.ctx || this.muted) return;
    switch (event) {
      case 'ring':
        this.tone(880, 0, 0.35);
        this.tone(1318, 0.09, 0.4);
        break;
      case 'ring-centre':
        [880, 1108, 1318, 1760].forEach((f, i) => this.tone(f, i * 0.08, 0.45));
        break;
      case 'ring-missed':
        this.tone(392, 0, 0.3, 'triangle', 0.1);
        this.tone(330, 0.12, 0.35, 'triangle', 0.1);
        break;
      case 'parcel-drop':
        this.tone(1200, 0, 0.5, 'sine', 0.08);
        this.tone(700, 0.18, 0.5, 'sine', 0.06);
        break;
      case 'parcel-delivered':
        [659, 880, 1046].forEach((f, i) => this.tone(f, i * 0.1, 0.5));
        break;
      case 'parcel-missed':
        this.tone(440, 0, 0.4, 'triangle', 0.1);
        break;
      case 'scrape':
        this.tone(110, 0, 0.35, 'sawtooth', 0.16);
        this.tone(82, 0.05, 0.4, 'square', 0.1);
        break;
      case 'stall':
        this.tone(1568, 0, 0.16, 'square', 0.045);
        break;
      case 'landed':
        [523, 659, 784, 1046].forEach((f, i) => this.tone(f, i * 0.13, 0.7));
        break;
      case 'crashed':
        this.tone(70, 0, 0.9, 'sawtooth', 0.2);
        this.tone(52, 0.1, 1.1, 'square', 0.14);
        break;
    }
  }
}
