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
  nextLessonId = null,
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

    <div class="typing-arena ${boxed ? 'boxed' : ''}" data-role="arena">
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
      });

      const lessonBadge = resp.lesson_progress
        ? `<span class="pill pill-accent">${resp.lesson_progress.completed ? 'Passed' : 'Try Again'} • ${'★'.repeat(resp.lesson_progress.stars)}${'☆'.repeat(3 - resp.lesson_progress.stars)}</span>`
        : '';

      resultMount.innerHTML = `
        <div class="card" style="display:flex; flex-direction:column; gap:1rem;">
          <div style="display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:0.75rem;">
            <div style="display:flex; align-items:baseline; gap:1.5rem; flex-wrap:wrap;">
              <div>
                <div style="font-size:0.76rem; color:var(--text-muted); text-transform:uppercase;">Speed</div>
                <div style="font-size:1.75rem; font-weight:700; font-family:var(--font-mono); color:var(--accent);">${Math.round(summary.wpm)} <span style="font-size:0.9rem;">wpm</span></div>
              </div>
              <div>
                <div style="font-size:0.76rem; color:var(--text-muted); text-transform:uppercase;">Accuracy</div>
                <div style="font-size:1.75rem; font-weight:700; font-family:var(--font-mono);">${summary.accuracy.toFixed(1)}%</div>
              </div>
              <div>
                <div style="font-size:0.76rem; color:var(--text-muted); text-transform:uppercase;">Raw</div>
                <div style="font-size:1.25rem; font-weight:600; font-family:var(--font-mono); color:var(--text-muted);">${Math.round(summary.rawWpm)}</div>
              </div>
              <div>
                <div style="font-size:0.76rem; color:var(--text-muted); text-transform:uppercase;">Consistency</div>
                <div style="font-size:1.25rem; font-weight:600; font-family:var(--font-mono); color:var(--text-muted);">${summary.consistency.toFixed(0)}%</div>
              </div>
            </div>
            ${lessonBadge}
          </div>

          <div style="display:flex; gap:0.6rem; flex-wrap:wrap;">
            ${nextLessonId && onNextLesson
              ? `<button type="button" class="btn btn-primary" data-role="next-lesson">Next Lesson →</button>`
              : `<button type="button" class="btn btn-primary" data-role="next-round">Next Round →</button>`
            }
            <button type="button" class="btn" data-role="repeat-session">Repeat</button>
            ${onBackHome ? `<button type="button" class="btn btn-ghost" data-role="back-home">Home</button>` : ''}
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
    if (e.key === 'Tab') tabDown = false;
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
