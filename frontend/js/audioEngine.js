/** Web Audio synthesizer modeled after a gasket-mounted creamy/thocky keyboard (e.g. Aula F75 Pro). */

export class AudioEngine {
  constructor() {
    this.enabled = localStorage.getItem('typecode_sound') !== 'off';
    this.ctx = null;
    this.noiseBuffer = null;
    this.masterGain = null;
  }

  _initContext() {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx) {
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.75;
      this.masterGain.connect(this.ctx.destination);
    }
    if (!this.noiseBuffer) {
      const len = Math.floor(this.ctx.sampleRate * 0.06);
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i += 1) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = buf;
    }
    return this.ctx;
  }

  unlock() {
    const ctx = this._initContext();
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
  }

  toggle() {
    this.enabled = !this.enabled;
    localStorage.setItem('typecode_sound', this.enabled ? 'on' : 'off');
    if (this.enabled) {
      this.playClick(false, '');
    }
    return this.enabled;
  }

  playClick(isError = false, code = '') {
    if (!this.enabled) return;
    const ctx = this._initContext();
    if (!ctx) return;

    if (ctx.state === 'suspended') {
      ctx.resume().then(() => this._triggerThock(ctx, isError, code)).catch(() => {});
    } else {
      this._triggerThock(ctx, isError, code);
    }
  }

  _triggerThock(ctx, isError, code) {
    const now = ctx.currentTime;
    const isLargeKey = code === 'Space' || code === 'Enter' || code === 'Backspace';
    const jitter = 0.94 + Math.random() * 0.12;
    const dest = this.masterGain || ctx.destination;

    // 1. Deep gasket-mounted bottom-out thump ("thock" body, audible on laptop speakers & headphones)
    const thockOsc = ctx.createOscillator();
    const thockGain = ctx.createGain();
    const startFreq = (isError ? 130 : isLargeKey ? 150 : 185) * jitter;
    const endFreq = (isError ? 60 : isLargeKey ? 68 : 82) * jitter;

    thockOsc.type = 'sine';
    thockOsc.frequency.setValueAtTime(startFreq, now);
    thockOsc.frequency.exponentialRampToValueAtTime(endFreq, now + 0.05);

    thockGain.gain.setValueAtTime(0.001, now);
    thockGain.gain.linearRampToValueAtTime(isError ? 0.30 : isLargeKey ? 0.48 : 0.42, now + 0.003);
    thockGain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);

    thockOsc.connect(thockGain);
    thockGain.connect(dest);
    thockOsc.start(now);
    thockOsc.stop(now + 0.065);

    // 2. Creamy PBT keycap transient (bandpass + lowpass damped noise pop)
    if (this.noiseBuffer) {
      const noise = ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;

      const bandpass = ctx.createBiquadFilter();
      bandpass.type = 'bandpass';
      bandpass.frequency.setValueAtTime((isError ? 480 : isLargeKey ? 880 : 1150) * jitter, now);
      bandpass.Q.setValueAtTime(2.0, now);

      const lowpass = ctx.createBiquadFilter();
      lowpass.type = 'lowpass';
      lowpass.frequency.setValueAtTime(isError ? 1100 : 2600, now);

      const noiseGain = ctx.createGain();
      noiseGain.gain.setValueAtTime(0.001, now);
      noiseGain.gain.linearRampToValueAtTime(isError ? 0.14 : 0.32, now + 0.002);
      noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.025);

      noise.connect(bandpass);
      bandpass.connect(lowpass);
      lowpass.connect(noiseGain);
      noiseGain.connect(dest);

      noise.start(now);
      noise.stop(now + 0.032);
    }

    // 3. Woody / marbly plate resonance
    const bodyOsc = ctx.createOscillator();
    const bodyGain = ctx.createGain();
    bodyOsc.type = 'triangle';
    bodyOsc.frequency.setValueAtTime((isError ? 175 : isLargeKey ? 290 : 390) * jitter, now);
    bodyOsc.frequency.exponentialRampToValueAtTime((isError ? 90 : 145) * jitter, now + 0.026);

    bodyGain.gain.setValueAtTime(0.001, now);
    bodyGain.gain.linearRampToValueAtTime(isError ? 0.12 : 0.22, now + 0.002);
    bodyGain.gain.exponentialRampToValueAtTime(0.001, now + 0.03);

    bodyOsc.connect(bodyGain);
    bodyGain.connect(dest);
    bodyOsc.start(now);
    bodyOsc.stop(now + 0.035);
  }
}
