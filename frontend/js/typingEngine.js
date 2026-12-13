/** Core typing engine: measures WPM, accuracy, substitutions, Tab/Enter, and hesitation pauses. */

export class TypingSessionEngine {
  constructor({
    text,
    mode = 'words',
    durationLimit = 0,
    onUpdate = () => {},
    onKeyFeedback = () => {},
    onComplete = () => {},
    onExtendRequest = null,
    audio = null,
  }) {
    this.text = text || '';
    this.chars = Array.from(this.text);
    this.states = new Array(this.chars.length).fill('pending');
    this.cursor = 0;

    this.mode = mode;
    this.durationLimit = durationLimit;
    this.onUpdate = onUpdate;
    this.onKeyFeedback = onKeyFeedback;
    this.onComplete = onComplete;
    this.onExtendRequest = onExtendRequest;
    this.audio = audio;

    this.startedAt = null;
    this.lastKeystrokeAt = null;
    this.prevExpectedChar = null;
    this.timerId = null;
    this.completed = false;
    this.extending = false;

    this.totalKeystrokes = 0;
    this.correctKeystrokes = 0;
    this.errorKeystrokes = 0;

    this.keyEvents = [];                 // { expected, latencyMs, isCorrect } for median & pause detection
    this.confusionCounts = new Map();    // "exp\0typ" -> count
    this.bigramTelemetry = new Map();    // bigram -> { attempts, errors, totalLatencyMs }
    this.wpmSamples = [];
    this.rawWpmSamples = [];
    this.lastSampleSecond = 0;
  }

  startIfNeeded() {
    if (this.startedAt !== null) return;
    this.startedAt = performance.now();
    this.lastKeystrokeAt = this.startedAt;
    this.timerId = window.setInterval(() => this._tick(), 200);
  }

  _tick() {
    if (this.completed || this.startedAt === null) return;
    const elapsedSec = (performance.now() - this.startedAt) / 1000;
    const wholeSec = Math.floor(elapsedSec);
    if (wholeSec > this.lastSampleSecond) {
      this.lastSampleSecond = wholeSec;
      const m = this.getMetrics(elapsedSec);
      this.wpmSamples.push(m.wpm);
      this.rawWpmSamples.push(m.rawWpm);
    }
    this.onUpdate(this.getMetrics(elapsedSec));

    if (this.mode === 'time' && this.durationLimit > 0 && elapsedSec >= this.durationLimit) {
      this.finish();
    }
  }

  handleKeyDown(event) {
    if (this.completed) return;
    if (event.ctrlKey || event.metaKey || event.altKey) return;

    if (event.key === 'Backspace') {
      event.preventDefault();
      if (this.audio) this.audio.playClick(false, 'Backspace');
      this.onKeyFeedback({ expected: null, typed: 'Backspace', isCorrect: true, code: 'Backspace' });
      if (this.cursor > 0) {
        this.cursor -= 1;
        this.states[this.cursor] = 'pending';
        this.prevExpectedChar = this.cursor > 0 ? this.chars[this.cursor - 1] : null;
        this.onUpdate(this.getMetrics());
      }
      return;
    }

    const expected = this.chars[this.cursor];
    if (expected === undefined) return;

    let typed = event.key;
    if (typed === 'Enter' && expected === '\n') {
      typed = '\n';
    } else if (typed === 'Tab' && expected === '\t') {
      typed = '\t';
    } else if (typed.length !== 1) {
      return;
    }

    event.preventDefault();
    this.startIfNeeded();

    const now = performance.now();
    const rawDelta = this.lastKeystrokeAt ? now - this.lastKeystrokeAt : 180;
    const latencyMs = Math.min(1400, Math.max(30, rawDelta));
    this.lastKeystrokeAt = now;

    const isCorrect = typed === expected;
    this.totalKeystrokes += 1;
    if (isCorrect) {
      this.correctKeystrokes += 1;
      this.states[this.cursor] = 'correct';
    } else {
      this.errorKeystrokes += 1;
      this.states[this.cursor] = 'incorrect';
      const confKey = `${expected}\0${typed}`;
      this.confusionCounts.set(confKey, (this.confusionCounts.get(confKey) || 0) + 1);
    }

    this.keyEvents.push({ expected, latencyMs, isCorrect });

    if (
      this.prevExpectedChar !== null &&
      this.prevExpectedChar !== ' ' &&
      expected !== ' ' &&
      expected !== '\n' &&
      expected !== '\t'
    ) {
      const bg = `${this.prevExpectedChar}${expected}`;
      const bt = this.bigramTelemetry.get(bg) || { attempts: 0, errors: 0, totalLatencyMs: 0 };
      bt.attempts += 1;
      if (!isCorrect) bt.errors += 1;
      bt.totalLatencyMs += latencyMs;
      this.bigramTelemetry.set(bg, bt);
    }

    if (this.audio) {
      this.audio.playClick(!isCorrect, event.code);
    }
    this.onKeyFeedback({ expected, typed, isCorrect, code: event.code });

    this.prevExpectedChar = expected;
    this.cursor += 1;
    this.onUpdate(this.getMetrics());

    if (
      this.mode === 'time' &&
      !this.extending &&
      this.onExtendRequest &&
      this.chars.length - this.cursor < 35
    ) {
      this.extending = true;
      this.onExtendRequest((moreText) => {
        if (moreText && !this.completed) {
          const extra = Array.from(` ${moreText}`);
          this.chars.push(...extra);
          this.states.push(...new Array(extra.length).fill('pending'));
          this.text = this.chars.join('');
        }
        this.extending = false;
      });
    }

    if (this.mode !== 'time' && this.cursor >= this.chars.length) {
      this.finish();
    }
  }

  getMetrics(elapsedOverrideSec = null) {
    const elapsedSec =
      elapsedOverrideSec !== null
        ? elapsedOverrideSec
        : this.startedAt !== null
          ? (performance.now() - this.startedAt) / 1000
          : 0;
    const minutes = Math.max(elapsedSec / 60, 0.01);
    const currentCorrectSlots = this.states.filter((s) => s === 'correct').length;

    const wpm = this.startedAt ? Math.round(((currentCorrectSlots / 5) / minutes) * 10) / 10 : 0;
    const rawWpm = this.startedAt ? Math.round(((this.totalKeystrokes / 5) / minutes) * 10) / 10 : 0;
    const accuracy =
      this.totalKeystrokes > 0
        ? Math.round((this.correctKeystrokes / this.totalKeystrokes) * 1000) / 10
        : 100.0;

    const remainingSeconds =
      this.mode === 'time' && this.durationLimit > 0
        ? Math.max(0, Math.ceil(this.durationLimit - elapsedSec))
        : null;

    return {
      elapsedSec: Math.round(elapsedSec * 10) / 10,
      remainingSeconds,
      wpm: Math.min(350, wpm),
      rawWpm: Math.min(400, rawWpm),
      accuracy,
      cursor: this.cursor,
      totalChars: this.chars.length,
      correctChars: currentCorrectSlots,
      errorChars: this.errorKeystrokes,
      nextExpectedChar: this.chars[this.cursor] ?? null,
    };
  }

  _computeConsistency() {
    if (this.wpmSamples.length < 2) return 100.0;
    const mean = this.wpmSamples.reduce((a, b) => a + b, 0) / this.wpmSamples.length;
    if (mean <= 1) return 100.0;
    const variance =
      this.wpmSamples.reduce((acc, val) => acc + (val - mean) ** 2, 0) / this.wpmSamples.length;
    const cv = Math.sqrt(variance) / mean;
    return Math.round(Math.max(0, Math.min(100, (1 - cv) * 100)) * 10) / 10;
  }

  _computeMedianLatency() {
    if (this.keyEvents.length === 0) return 180.0;
    const sorted = this.keyEvents.map((e) => e.latencyMs).sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    return sorted.length % 2 !== 0 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
  }

  finish() {
    if (this.completed) return null;
    this.completed = true;
    this.destroy();

    const m = this.getMetrics();
    const medianLatencyMs = this._computeMedianLatency();
    const hesitationThreshold = Math.max(320, medianLatencyMs * 2.1);

    const keyAgg = new Map();
    for (let i = 0; i < this.keyEvents.length; i += 1) {
      const ev = this.keyEvents[i];
      const cur = keyAgg.get(ev.expected) || { attempts: 0, errors: 0, hesitations: 0, totalLatencyMs: 0 };
      cur.attempts += 1;
      if (!ev.isCorrect) cur.errors += 1;
      // Skip very first keystroke of the test from hesitation pause detection
      if (i > 0 && ev.latencyMs > hesitationThreshold) {
        cur.hesitations += 1;
      }
      cur.totalLatencyMs += ev.latencyMs;
      keyAgg.set(ev.expected, cur);
    }

    const keyStats = Array.from(keyAgg.entries()).map(([key_char, st]) => ({
      key_char,
      attempts: st.attempts,
      errors: st.errors,
      hesitations: st.hesitations,
      avg_latency_ms: Math.round((st.totalLatencyMs / Math.max(1, st.attempts)) * 10) / 10,
    }));

    const confusionPairs = Array.from(this.confusionCounts.entries()).map(([pairKey, count]) => {
      const [expected_char, typed_char] = pairKey.split('\0');
      return { expected_char, typed_char, count };
    });

    const bigramStats = Array.from(this.bigramTelemetry.entries()).map(([bigram, st]) => ({
      bigram,
      attempts: st.attempts,
      errors: st.errors,
      avg_latency_ms: Math.round((st.totalLatencyMs / Math.max(1, st.attempts)) * 10) / 10,
    }));

    const summary = {
      ...m,
      duration_seconds: Math.max(0.5, m.elapsedSec),
      consistency: this._computeConsistency(),
      wpm_samples: this.wpmSamples,
      raw_wpm_samples: this.rawWpmSamples,
      median_latency_ms: Math.round(medianLatencyMs * 10) / 10,
      key_stats: keyStats,
      confusion_pairs: confusionPairs,
      bigram_stats: bigramStats,
    };
    this.onComplete(summary);
    return summary;
  }

  destroy() {
    if (this.timerId !== null) {
      window.clearInterval(this.timerId);
      this.timerId = null;
    }
  }
}
