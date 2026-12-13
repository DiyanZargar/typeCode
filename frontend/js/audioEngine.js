/** Web Audio synthesizer modeled after a gasket-mounted creamy/thocky keyboard (e.g. Aula F75 Pro). */

export class AudioEngine {
  constructor() {
    this.enabled = localStorage.getItem('typecode_sound') !== 'off';
    this.ctx = null;
    this.noiseBuffer = null;
  }

  _ensureCtx() {
    if (!this.ctx && typeof AudioContext !== 'undefined') {
      this.ctx = new AudioContext();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    if (this.ctx && !this.noiseBuffer) {
      // Pre-generate a short 60ms white-noise buffer for creamy switch transients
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

  toggle() {
    this.enabled = !this.enabled;
    localStorage.setItem('typecode_sound', this.enabled ? 'on' : 'off');
    return this.enabled;
  }

  playClick(isError = false, code = '') {
    if (!this.enabled) return;
    const ctx = this._ensureCtx();
    if (!ctx) return;

    const now = ctx.currentTime;
    const isLargeKey = code === 'Space' || code === 'Enter' || code === 'Backspace';
    const jitter = 0.94 + Math.random() * 0.12; // organic per-key variation

    // 1. Deep gasket-mounted bottom-out thump ("thock" body)
    const thockOsc = ctx.createOscillator();
    const thockGain = ctx.createGain();
    const startFreq = (isError ? 110 : isLargeKey ? 128 : 158) * jitter;
    const endFreq = (isError ? 52 : isLargeKey ? 54 : 66) * jitter;

    thockOsc.type = 'sine';
    thockOsc.frequency.setValueAtTime(startFreq, now);
    thockOsc.frequency.exponentialRampToValueAtTime(endFreq, now + 0.048);

    thockGain.gain.setValueAtTime(0.001, now);
    thockGain.gain.linearRampToValueAtTime(isError ? 0.18 : isLargeKey ? 0.28 : 0.24, now + 0.003);
    thockGain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);

    thockOsc.connect(thockGain);
    thockGain.connect(ctx.destination);
    thockOsc.start(now);
    thockOsc.stop(now + 0.06);

    // 2. Warm PBT keycap creamy transient (bandpass + lowpass damped noise pop)
    if (this.noiseBuffer) {
      const noise = ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;

      const bandpass = ctx.createBiquadFilter();
      bandpass.type = 'bandpass';
      bandpass.frequency.setValueAtTime((isError ? 420 : isLargeKey ? 720 : 940) * jitter, now);
      bandpass.Q.setValueAtTime(2.4, now);

      const lowpass = ctx.createBiquadFilter();
      lowpass.type = 'lowpass';
      lowpass.frequency.setValueAtTime(isError ? 900 : 2100, now);

      const noiseGain = ctx.createGain();
      noiseGain.gain.setValueAtTime(0.001, now);
      noiseGain.gain.linearRampToValueAtTime(isError ? 0.09 : 0.16, now + 0.002);
      noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.022);

      noise.connect(bandpass);
      bandpass.connect(lowpass);
      lowpass.connect(noiseGain);
      noiseGain.connect(ctx.destination);

      noise.start(now);
      noise.stop(now + 0.03);
    }

    // 3. Subtle low-mid woody resonance ("marbly" plate body)
    const bodyOsc = ctx.createOscillator();
    const bodyGain = ctx.createGain();
    bodyOsc.type = 'triangle';
    bodyOsc.frequency.setValueAtTime((isError ? 145 : isLargeKey ? 240 : 310) * jitter, now);
    bodyOsc.frequency.exponentialRampToValueAtTime((isError ? 78 : 115) * jitter, now + 0.024);

    bodyGain.gain.setValueAtTime(0.001, now);
    bodyGain.gain.linearRampToValueAtTime(isError ? 0.06 : 0.09, now + 0.002);
    bodyGain.gain.exponentialRampToValueAtTime(0.001, now + 0.028);

    bodyOsc.connect(bodyGain);
    bodyGain.connect(ctx.destination);
    bodyOsc.start(now);
    bodyOsc.stop(now + 0.032);
  }
}
