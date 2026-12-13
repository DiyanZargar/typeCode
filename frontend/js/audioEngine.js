/** Acoustic Web Audio synthesizer modeled after creamy lubricated linear mechanical switches (e.g. Aula F75 / Leobog Reaper on Poron + IXPE pad + PBT keycaps). */

export class AudioEngine {
  constructor() {
    this.enabled = localStorage.getItem('typecode_sound') !== 'off';
    this.ctx = null;
    this.pinkBuffer = null;
    this.impulseBuffer = null;
    this.masterGain = null;
  }

  _initContext() {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;

    if (!this.ctx) {
      this.ctx = new AudioCtx();

      // Master bus + gentle compressor prevents clipping during fast rolls
      const comp = this.ctx.createDynamicsCompressor();
      comp.threshold.value = -14;
      comp.knee.value = 18;
      comp.ratio.value = 4;
      comp.attack.value = 0.001;
      comp.release.value = 0.06;

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.85;
      this.masterGain.connect(comp);
      comp.connect(this.ctx.destination);
    }

    if (!this.pinkBuffer) {
      // Pre-shaped Paul Kellet pink noise (warm -3dB/oct slope, zero harsh white fizz)
      const len = Math.floor(this.ctx.sampleRate * 0.045);
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      for (let i = 0; i < len; i += 1) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.96900 * b2 + white * 0.1538520;
        b3 = 0.86650 * b3 + white * 0.3104856;
        b4 = 0.55000 * b4 + white * 0.5329522;
        b5 = -0.7616 * b5 - white * 0.0168980;
        const pink = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
        b6 = white * 0.115926;
        data[i] = Math.max(-1, Math.min(1, pink));
      }
      this.pinkBuffer = buf;
    }

    if (!this.impulseBuffer) {
      // Ultra-brief tapered impact impulse to excite plate/cavity bandpass resonators naturally
      const len = Math.floor(this.ctx.sampleRate * 0.014);
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i += 1) {
        const t = i / len;
        const env = Math.exp(-t * 11.0);
        data[i] = (Math.random() * 2 - 1) * env;
      }
      this.impulseBuffer = buf;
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
      this.playClick(false, 'KeyJ');
    }
    return this.enabled;
  }

  playClick(isError = false, code = '') {
    if (!this.enabled) return;
    const ctx = this._initContext();
    if (!ctx) return;

    if (ctx.state === 'suspended') {
      ctx.resume().then(() => this._triggerCreamyPress(ctx, isError, code)).catch(() => {});
    } else {
      this._triggerCreamyPress(ctx, isError, code);
    }
  }

  playRelease(code = '') {
    if (!this.enabled || !this.ctx || this.ctx.state !== 'running') return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const dest = this.masterGain || ctx.destination;
    const isSpace = code === 'Space';
    const isLarge = isSpace || code === 'Enter' || code === 'Backspace';
    const jitter = 0.94 + Math.random() * 0.12;

    if (this.pinkBuffer) {
      const src = ctx.createBufferSource();
      src.buffer = this.pinkBuffer;

      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime((isLarge ? 920 : 1450) * jitter, now);
      bp.Q.setValueAtTime(2.6, now);

      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(2200, now);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(isLarge ? 0.10 : 0.075, now + 0.0015);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.011);

      src.connect(bp);
      bp.connect(lp);
      lp.connect(gain);
      gain.connect(dest);

      src.start(now);
      src.stop(now + 0.015);
    }
  }

  _keyPitchFactor(code) {
    if (code === 'Space') return 0.68;
    if (code === 'Enter' || code === 'Backspace') return 0.78;
    if (!code) return 1.0;
    let hash = 0;
    for (let i = 0; i < code.length; i += 1) {
      hash = (hash * 31 + code.charCodeAt(i)) % 17;
    }
    return 0.93 + (hash / 16) * 0.14;
  }

  _triggerCreamyPress(ctx, isError, code) {
    const now = ctx.currentTime;
    const dest = this.masterGain || ctx.destination;
    const isSpace = code === 'Space';
    const isLarge = isSpace || code === 'Enter' || code === 'Backspace';
    const keyFactor = this._keyPitchFactor(code);
    const organic = (0.965 + Math.random() * 0.07) * keyFactor;

    // 1. Gasket/IXPE "Marble Pop" Formant (filtered noise ring, NOT an 808 sine kick!)
    if (this.impulseBuffer) {
      const marbleSrc = ctx.createBufferSource();
      marbleSrc.buffer = this.impulseBuffer;

      const cavityFilter = ctx.createBiquadFilter();
      cavityFilter.type = 'bandpass';
      const cavityFreq = (isError ? 260 : isSpace ? 250 : isLarge ? 290 : 395) * organic;
      cavityFilter.frequency.setValueAtTime(cavityFreq, now);
      cavityFilter.Q.setValueAtTime(isSpace ? 5.0 : 6.2, now);

      const marbleGain = ctx.createGain();
      marbleGain.gain.setValueAtTime(0.001, now);
      marbleGain.gain.linearRampToValueAtTime(isError ? 0.45 : isSpace ? 1.15 : 0.95, now + 0.0015);
      marbleGain.gain.exponentialRampToValueAtTime(0.001, now + (isSpace ? 0.032 : 0.024));

      marbleSrc.connect(cavityFilter);
      cavityFilter.connect(marbleGain);
      marbleGain.connect(dest);
      marbleSrc.start(now);
      marbleSrc.stop(now + 0.036);
    }

    // 2. Creamy PBT Bottom-Out Body (warm resonant mid-high tap rolled off smoothly above ~2.5kHz)
    if (this.pinkBuffer) {
      const capSrc = ctx.createBufferSource();
      capSrc.buffer = this.pinkBuffer;

      const creamyPeak = ctx.createBiquadFilter();
      creamyPeak.type = 'bandpass';
      const creamyFreq = (isError ? 780 : isSpace ? 860 : isLarge ? 1050 : 1420) * organic;
      creamyPeak.frequency.setValueAtTime(creamyFreq, now);
      creamyPeak.Q.setValueAtTime(isError ? 2.0 : 3.4, now);

      const pbtWarmth = ctx.createBiquadFilter();
      pbtWarmth.type = 'lowpass';
      pbtWarmth.frequency.setValueAtTime(isError ? 1300 : isLarge ? 2100 : 2750, now);

      const capGain = ctx.createGain();
      capGain.gain.setValueAtTime(0.001, now);
      capGain.gain.linearRampToValueAtTime(isError ? 0.24 : isSpace ? 0.56 : 0.48, now + 0.0012);
      capGain.gain.exponentialRampToValueAtTime(0.001, now + 0.017);

      capSrc.connect(creamyPeak);
      creamyPeak.connect(pbtWarmth);
      pbtWarmth.connect(capGain);
      capGain.connect(dest);
      capSrc.start(now);
      capSrc.stop(now + 0.022);
    }

    // 3. Subtle Desk/Plate Sub-Weight (ultra-tight 11ms damped bottom-out, zero electronic boop)
    const subOsc = ctx.createOscillator();
    const subGain = ctx.createGain();
    subOsc.type = 'sine';
    const subStart = (isSpace ? 132 : isLarge ? 148 : 175) * organic;
    const subEnd = (isSpace ? 78 : 96) * organic;
    subOsc.frequency.setValueAtTime(subStart, now);
    subOsc.frequency.exponentialRampToValueAtTime(subEnd, now + 0.011);

    subGain.gain.setValueAtTime(0.001, now);
    subGain.gain.linearRampToValueAtTime(isError ? 0.08 : isSpace ? 0.24 : 0.16, now + 0.0012);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.014);

    subOsc.connect(subGain);
    subGain.connect(dest);
    subOsc.start(now);
    subOsc.stop(now + 0.016);
  }
}
