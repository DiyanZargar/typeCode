/** Minimal shared typing widget for Playground and Lessons with Keyboard & Translucent Hand toggles. */

import { api } from './api.js';
import { renderTypingChars } from './charts.js';
import { KeyboardRenderer } from './keyboardRenderer.js';
import { TypingSessionEngine } from './typingEngine.js';

export function mountTypingWidget(rootEl, {
  userId,
  mode,
  subMode = 'standard',
  lessonId = null,
  courseLanguage = null,
  nextLessonId = null,
  minAccuracy = 94.0,
  promptData,
  durationLimit = 0,
  boxed = false,
  storagePrefKey = 'typecode_playground_kb',
  defaultShowKeyboard = false,
  keyboardLayout,
  audio,
  onRestart,
  onNextLesson = null,
  onBackHome = null,
  extendRequestFn = null,
}) {
  const savedKb = localStorage.getItem(storagePrefKey);
  const savedHandMode = localStorage.getItem('typecode_hand_mode') || 'both';

  const state = {
    showKeyboard: savedKb !== null ? savedKb === 'on' : defaultShowKeyboard,
    handMode: ['both', 'left', 'right', 'off'].includes(savedHandMode) ? savedHandMode : 'both',
    engine: null,
    kbRenderer: new KeyboardRenderer(keyboardLayout),
  };

  rootEl.innerHTML = `
    <div class="live-meters">
      <div class="meter-cluster">
        <div class="live-stat">
          <span class="live-stat-num" data-m="wpm">0</span>
          <span class="live-stat-lbl">wpm</span>
        </div>
        <div class="live-stat">
          <span class="live-stat-num" data-m="acc">100%</span>
          <span class="live-stat-lbl">acc</span>
        </div>
        <div class="live-stat">
          <span class="live-stat-num" data-m="timer" style="color: var(--text-muted);">${durationLimit > 0 ? `${durationLimit}s` : '0.0s'}</span>
          <span class="live-stat-lbl">${durationLimit > 0 ? 'left' : 'time'}</span>
        </div>
      </div>

      <div class="widget-controls">
        <button type="button" class="icon-toggle-btn" data-act="toggle-kb" aria-pressed="${state.showKeyboard}" title="Toggle virtual keyboard">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
            <rect x="2" y="5" width="20" height="14" rx="2"/>
            <path d="M6 9h.01M10 9h.01M14 9h.01M18 9h.01M6 13h.01M10 13h.01M14 13h.01M18 13h.01M8 16h8"/>
          </svg>
          <span>Keyboard</span>
        </button>

        <button type="button" class="icon-toggle-btn" data-act="toggle-hands-menu" aria-pressed="${state.handMode !== 'off'}" aria-expanded="false" ${state.showKeyboard ? '' : 'hidden'} title="Hand guide">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
            <path d="M18 11V6a2 2 0 0 0-4 0v4M14 10V4a2 2 0 0 0-4 0v6M10 10.5V6a2 2 0 0 0-4 0v8l-1.5-1.5a2 2 0 0 0-2.8 2.8l4.6 4.6A4 4 0 0 0 9.1 21H15a5 5 0 0 0 5-5v-5a2 2 0 0 0-2 0z"/>
          </svg>
          <span>Hands</span>
        </button>

        <div class="hands-popover" data-role="hands-popover" hidden>
          <div style="display:flex; justify-content:space-between; align-items:center;">
            <span style="font-size:0.82rem; font-weight:600;">Hand guide</span>
            <button type="button" class="btn btn-ghost btn-sm" data-act="hands-off" style="min-block-size:24px; padding:0.15rem 0.45rem; font-size:0.74rem;">
              ${state.handMode === 'off' ? 'Off' : 'Turn off'}
            </button>
          </div>
          <div class="hands-options-row">
            <button type="button" class="hands-choice" data-hand-mode="both" aria-pressed="${state.handMode === 'both'}">
              <span>Both</span>
            </button>
            <button type="button" class="hands-choice" data-hand-mode="left" aria-pressed="${state.handMode === 'left'}">
              <span>Left</span>
            </button>
            <button type="button" class="hands-choice" data-hand-mode="right" aria-pressed="${state.handMode === 'right'}">
              <span>Right</span>
            </button>
          </div>
        </div>

        <button type="button" class="icon-toggle-btn" data-act="toggle-sound" aria-pressed="${audio.enabled}" title="Sound">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
            <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/>
            <path d="M15.54 8.46a5 5 0 0 1 0 7.07"/>
          </svg>
          <span>${audio.enabled ? 'On' : 'Off'}</span>
        </button>

        <button type="button" class="icon-toggle-btn" data-act="restart" title="Restart">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
            <path d="M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5"/>
          </svg>
        </button>
      </div>
    </div>

    <div class="typing-arena ${boxed ? 'boxed' : ''} ${mode === 'code' || mode === 'learn_code' || mode === 'complexity' ? 'code-arena' : ''}" data-role="arena">
      <textarea class="typing-hidden-input" aria-label="Typing input field" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false"></textarea>
      <div class="typing-words" data-role="words"></div>
    </div>

    <div class="typing-hints" data-role="hints" style="margin-top:0; margin-bottom:0.85rem;">
      <span><span class="kbd-cap">Tab</span> + <span class="kbd-cap">Enter</span> restart</span>
    </div>

    <div data-role="kb-mount"></div>

    <div data-role="result-mount" style="margin-top: 1.25rem;"></div>
  `;

  const arenaEl = rootEl.querySelector('[data-role="arena"]');
  const liveMetersEl = rootEl.querySelector('.live-meters');
  const inputEl = rootEl.querySelector('.typing-hidden-input');
  const wordsEl = rootEl.querySelector('[data-role="words"]');
  const kbMount = rootEl.querySelector('[data-role="kb-mount"]');
  const hintsEl = rootEl.querySelector('[data-role="hints"]');
  const resultMount = rootEl.querySelector('[data-role="result-mount"]');
  const handsBtn = rootEl.querySelector('[data-act="toggle-hands-menu"]');
  const handsPopover = rootEl.querySelector('[data-role="hands-popover"]');
  const handsOffBtn = rootEl.querySelector('[data-act="hands-off"]');

  const wpmEl = rootEl.querySelector('[data-m="wpm"]');
  const accEl = rootEl.querySelector('[data-m="acc"]');
  const timerEl = rootEl.querySelector('[data-m="timer"]');

  function syncHandButtons() {
    handsBtn.hidden = !state.showKeyboard;
    handsBtn.setAttribute('aria-pressed', String(state.handMode !== 'off'));
    handsOffBtn.textContent = state.handMode === 'off' ? 'Off' : 'Turn off';
    handsPopover.querySelectorAll('[data-hand-mode]').forEach((btn) => {
      btn.setAttribute('aria-pressed', String(btn.dataset.handMode === state.handMode));
    });
  }

  function refreshKeyboard() {
    syncHandButtons();
    if (!state.showKeyboard) {
      kbMount.innerHTML = '';
      handsPopover.hidden = true;
      return;
    }
    state.kbRenderer.render(kbMount, { handMode: state.handMode });
    const nextChar = state.engine ? state.engine.chars[state.engine.cursor] : null;
    window.requestAnimationFrame(() => state.kbRenderer.highlightExpected(nextChar));
  }

  function renderMetrics(m) {
    wpmEl.textContent = String(Math.round(m.wpm));
    accEl.textContent = `${m.accuracy.toFixed(1)}%`;
    accEl.style.color = m.accuracy >= 94 ? 'var(--accent)' : m.accuracy >= 88 ? 'var(--warning)' : 'var(--error)';
    timerEl.textContent = m.remainingSeconds !== null ? `${m.remainingSeconds}s` : `${m.elapsedSec.toFixed(1)}s`;
    renderTypingChars(wordsEl, state.engine.chars, state.engine.states, state.engine.cursor);
    if (state.showKeyboard) {
      state.kbRenderer.highlightExpected(m.nextExpectedChar);
    }
  }

  async function handleComplete(summary) {
    inputEl.disabled = true;
    inputEl.blur();
    arenaEl.hidden = true;
    liveMetersEl.hidden = true;
    kbMount.innerHTML = '';
    handsPopover.hidden = true;
    hintsEl.style.display = 'none';
    resultMount.innerHTML = `<div class="card"><p style="color:var(--text-muted);">Saving session...</p></div>`;

    try {
      const resp = await api.post('/api/sessions', {
        user_id: userId,
        mode,
        sub_mode: subMode,
        lesson_id: lessonId,
        course_language: courseLanguage,
        duration_seconds: summary.duration_seconds,
        wpm: summary.wpm,
        raw_wpm: summary.rawWpm,
        accuracy: summary.accuracy,
        consistency: summary.consistency,
        median_latency_ms: summary.median_latency_ms,
        total_chars: summary.totalChars,
        correct_chars: summary.correctChars,
        error_chars: summary.errorChars,
        weak_keys_targeted: promptData.targeted_keys || [],
        key_stats: summary.key_stats,
        confusion_pairs: summary.confusion_pairs,
        bigram_stats: summary.bigram_stats,
        word_stats: summary.word_stats || [],
      });

      const passedLesson = Boolean(resp.lesson_progress?.completed);
      const starsCount = Number(resp.lesson_progress?.stars ?? (passedLesson ? 3 : 0));
      const lessonBadge = resp.lesson_progress
        ? `<div class="results-meta-item"><span class="results-hero-label">${passedLesson ? 'cleared' : `need ${minAccuracy}%`}</span><span class="results-meta-val" style="color:${passedLesson ? 'var(--warning)' : 'var(--error)'};">${passedLesson ? `${'★'.repeat(starsCount)}${'☆'.repeat(3 - starsCount)}` : 'locked'}</span></div>`
        : '';

      const canAdvanceLesson = Boolean(lessonId && nextLessonId && onNextLesson && passedLesson);

      const speedChartSvg = buildSpeedCurveSvg(
        summary.wpm_samples?.length ? summary.wpm_samples : [summary.wpm, summary.wpm],
        summary.raw_wpm_samples?.length ? summary.raw_wpm_samples : [summary.rawWpm, summary.rawWpm]
      );

      resultMount.innerHTML = `
        <div class="results-stage">
          <div class="results-hero-grid">
            <div class="results-hero-col">
              <div>
                <div class="results-hero-label">wpm</div>
                <div class="results-hero-value">${Math.round(summary.wpm)}</div>
              </div>
              <div>
                <div class="results-hero-label">acc</div>
                <div class="results-hero-value" style="font-size:2.55rem;">${summary.accuracy.toFixed(1)}<span style="font-size:1.35rem;">%</span></div>
              </div>
            </div>

            <div class="results-chart-wrap" aria-label="Speed over time">
              ${speedChartSvg}
            </div>
          </div>

          <div class="results-meta-row">
            <div class="results-meta-item">
              <span class="results-hero-label">test type</span>
              <span class="results-meta-val" style="font-size:1.05rem; color:var(--accent);">${escapeHtml(mode)} ${escapeHtml(subMode)}</span>
            </div>
            <div class="results-meta-item">
              <span class="results-hero-label">raw</span>
              <span class="results-meta-val">${Math.round(summary.rawWpm)}</span>
            </div>
            <div class="results-meta-item">
              <span class="results-hero-label">characters</span>
              <span class="results-meta-val">${summary.correctChars}<span style="color:var(--text-muted);">/</span><span style="color:var(--error);">${summary.errorChars}</span></span>
            </div>
            <div class="results-meta-item">
              <span class="results-hero-label">consistency</span>
              <span class="results-meta-val">${summary.consistency.toFixed(0)}%</span>
            </div>
            <div class="results-meta-item">
              <span class="results-hero-label">time</span>
              <span class="results-meta-val">${Math.round(summary.duration_seconds)}s</span>
            </div>
            ${lessonBadge}
          </div>

          <div class="results-actions-row">
            ${lessonId
              ? (canAdvanceLesson
                  ? `<button type="button" class="btn btn-primary" data-role="next-lesson">Next Lesson →</button>`
                  : `<button type="button" class="btn btn-primary" data-role="repeat-session">Repeat to Unlock Next</button>`)
              : `<button type="button" class="btn btn-primary" data-role="next-round">Next Round →</button>`
            }
            ${lessonId && canAdvanceLesson ? `
              <button type="button" class="icon-toggle-btn" data-role="repeat-session" title="Repeat">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
                  <path d="M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5"/>
                </svg>
                <span>Repeat</span>
              </button>
            ` : (!lessonId ? `
              <button type="button" class="icon-toggle-btn" data-role="repeat-session" title="Repeat">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
                  <path d="M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5"/>
                </svg>
                <span>Repeat</span>
              </button>
            ` : '')}
            ${onBackHome ? `
              <button type="button" class="icon-toggle-btn" data-role="back-home" title="Home">
                <span>Home</span>
              </button>
            ` : ''}
          </div>
        </div>
      `;

      const nextRoundBtn = resultMount.querySelector('[data-role="next-round"]');
      if (nextRoundBtn && onRestart) nextRoundBtn.addEventListener('click', () => onRestart());
      const nextLessonBtn = resultMount.querySelector('[data-role="next-lesson"]');
      if (nextLessonBtn && onNextLesson) nextLessonBtn.addEventListener('click', () => onNextLesson(nextLessonId));
      const repeatBtn = resultMount.querySelector('[data-role="repeat-session"]');
      if (repeatBtn && onRestart) repeatBtn.addEventListener('click', () => onRestart());
      const backBtn = resultMount.querySelector('[data-role="back-home"]');
      if (backBtn && onBackHome) backBtn.addEventListener('click', () => onBackHome());
    } catch (err) {
      resultMount.innerHTML = `<div class="card"><p style="color:var(--error);">Could not save session: ${escapeHtml(err.message)}</p></div>`;
    }
  }

  state.engine = new TypingSessionEngine({
    text: promptData.text,
    mode,
    durationLimit,
    audio,
    onUpdate: renderMetrics,
    onKeyFeedback: (fb) => {
      if (state.showKeyboard) state.kbRenderer.flashKey(fb);
    },
    onComplete: handleComplete,
    onExtendRequest: extendRequestFn
      ? async (done) => {
          const extra = await extendRequestFn();
          done(extra);
          renderMetrics(state.engine.getMetrics());
        }
      : null,
  });

  renderMetrics(state.engine.getMetrics());
  refreshKeyboard();

  arenaEl.addEventListener('click', () => {
    handsPopover.hidden = true;
    inputEl.focus();
  });

  let tabDown = false;
  inputEl.addEventListener('keydown', (e) => {
    const expected = state.engine.chars[state.engine.cursor];
    if (e.key === 'Tab' && expected !== '\t') {
      e.preventDefault();
      tabDown = true;
      return;
    }
    if (e.key === 'Enter' && tabDown) {
      e.preventDefault();
      if (onRestart) onRestart();
      return;
    }
    tabDown = false;
    state.engine.handleKeyDown(e);
  });

  inputEl.addEventListener('keyup', (e) => {
    if (e.key === 'Tab') {
      tabDown = false;
      return;
    }
    if (audio && !e.metaKey && !e.ctrlKey && !e.altKey) {
      audio.playRelease(e.code);
    }
  });

  rootEl.querySelector('[data-act="toggle-kb"]').addEventListener('click', (e) => {
    state.showKeyboard = !state.showKeyboard;
    localStorage.setItem(storagePrefKey, state.showKeyboard ? 'on' : 'off');
    e.currentTarget.setAttribute('aria-pressed', String(state.showKeyboard));
    refreshKeyboard();
    inputEl.focus();
  });

  handsBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    const willOpen = handsPopover.hidden;
    handsPopover.hidden = !willOpen;
    handsBtn.setAttribute('aria-expanded', String(willOpen));
  });

  handsPopover.querySelectorAll('[data-hand-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.handMode = btn.dataset.handMode;
      localStorage.setItem('typecode_hand_mode', state.handMode);
      handsPopover.hidden = true;
      handsBtn.setAttribute('aria-expanded', 'false');
      refreshKeyboard();
      inputEl.focus();
    });
  });

  handsOffBtn.addEventListener('click', () => {
    state.handMode = state.handMode === 'off' ? 'both' : 'off';
    localStorage.setItem('typecode_hand_mode', state.handMode);
    handsPopover.hidden = true;
    handsBtn.setAttribute('aria-expanded', 'false');
    refreshKeyboard();
    inputEl.focus();
  });

  const onDocClick = (e) => {
    if (!handsPopover.hidden && !handsPopover.contains(e.target) && !handsBtn.contains(e.target)) {
      handsPopover.hidden = true;
      handsBtn.setAttribute('aria-expanded', 'false');
    }
  };
  document.addEventListener('click', onDocClick);

  rootEl.querySelector('[data-act="toggle-sound"]').addEventListener('click', (e) => {
    const enabled = audio.toggle();
    e.currentTarget.setAttribute('aria-pressed', String(enabled));
    e.currentTarget.querySelector('span').textContent = enabled ? 'On' : 'Off';
    inputEl.focus();
  });

  rootEl.querySelector('[data-act="restart"]').addEventListener('click', () => {
    if (onRestart) onRestart();
  });

  window.setTimeout(() => inputEl.focus(), 40);

  return {
    destroy() {
      document.removeEventListener('click', onDocClick);
      if (state.engine) state.engine.destroy();
    },
    focus() {
      inputEl.focus();
    },
  };
}

export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function buildSpeedCurveSvg(wpmSamples, rawSamples) {
  const w = 520;
  const h = 150;
  const padY = 14;
  const pts = wpmSamples.length >= 2 ? wpmSamples : [wpmSamples[0] || 0, wpmSamples[0] || 0];
  const raws = rawSamples.length === pts.length ? rawSamples : pts;
  const maxVal = Math.max(40, ...pts, ...raws);

  const toCoords = (arr) =>
    arr.map((val, i) => {
      const x = (i / Math.max(1, arr.length - 1)) * w;
      const y = h - padY - ((val / maxVal) * (h - padY * 2));
      return [x, y];
    });

  const smoothPath = (coords) => {
    if (coords.length < 2) return '';
    let d = `M ${coords[0][0].toFixed(1)} ${coords[0][1].toFixed(1)}`;
    for (let i = 1; i < coords.length; i += 1) {
      const [x0, y0] = coords[i - 1];
      const [x1, y1] = coords[i];
      const cx = ((x0 + x1) / 2).toFixed(1);
      d += ` C ${cx} ${y0.toFixed(1)}, ${cx} ${y1.toFixed(1)}, ${x1.toFixed(1)} ${y1.toFixed(1)}`;
    }
    return d;
  };

  const wpmCoords = toCoords(pts);
  const rawCoords = toCoords(raws);
  const wpmD = smoothPath(wpmCoords);
  const rawD = smoothPath(rawCoords);
  const areaD = `${wpmD} L ${w} ${h} L 0 ${h} Z`;

  return `
    <svg class="results-chart-svg" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" role="img" aria-label="WPM curve">
      <defs>
        <linearGradient id="tc-wpm-area" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="var(--accent)" stop-opacity="0.22"/>
          <stop offset="100%" stop-color="var(--accent)" stop-opacity="0"/>
        </linearGradient>
      </defs>
      <line x1="0" y1="${h * 0.25}" x2="${w}" y2="${h * 0.25}" stroke="var(--border)" stroke-opacity="0.4" stroke-dasharray="3 4"/>
      <line x1="0" y1="${h * 0.6}" x2="${w}" y2="${h * 0.6}" stroke="var(--border)" stroke-opacity="0.4" stroke-dasharray="3 4"/>
      <path d="${rawD}" fill="none" stroke="var(--text-sub)" stroke-width="1.6" stroke-dasharray="4 4"/>
      <path d="${areaD}" fill="url(#tc-wpm-area)"/>
      <path d="${wpmD}" fill="none" stroke="var(--accent)" stroke-width="2.5" stroke-linecap="round"/>
    </svg>
  `;
}
