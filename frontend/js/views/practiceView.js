/** Minimal Monkeytype-style Playground with untimed Code mode + Auto-Adaptive Words/Time modes. */

import { api } from '../api.js';
import { escapeHtml, mountTypingWidget } from '../typingWidget.js';

export async function renderPracticeView(container, ctx, params = {}) {
  const cfg = ctx.config;
  const timePresets = cfg.practice.time_presets || [15, 30, 60, 120];
  const wordPresets = cfg.practice.word_presets || [15, 30, 50, 100];
  const codeLangs = cfg.code_languages || [{ id: 'python', name: 'Python' }];
  const prefsKey = `typecode_playground_prefs_${ctx.userId}`;
  const validModes = ['time', 'words', 'quote', 'code', 'zen', 'custom'];

  let saved = {};
  try {
    saved = JSON.parse(localStorage.getItem(prefsKey) || '{}') || {};
  } catch {
    saved = {};
  }

  const state = {
    mode: validModes.includes(params.mode) ? params.mode : (validModes.includes(saved.mode) ? saved.mode : 'time'),
    duration: Number(params.duration) || (timePresets.includes(Number(saved.duration)) ? Number(saved.duration) : (cfg.practice.default_duration_seconds || 30)),
    wordCount: Number(params.wordCount) || (wordPresets.includes(Number(saved.wordCount)) ? Number(saved.wordCount) : (cfg.practice.default_word_count || 30)),
    language: params.language || (codeLangs.some((l) => l.id === saved.language) ? saved.language : (codeLangs[0]?.id || 'python')),
    includePunctuation: params.includePunctuation !== undefined ? Boolean(params.includePunctuation) : Boolean(saved.includePunctuation),
    includeNumbers: params.includeNumbers !== undefined ? Boolean(params.includeNumbers) : Boolean(saved.includeNumbers),
    focusKeys: Array.isArray(params.focusKeys) ? params.focusKeys : [],
    customText: params.customText ?? saved.customText ?? '',
    activeWidget: null,
  };

  function savePrefs() {
    localStorage.setItem(prefsKey, JSON.stringify({
      mode: state.mode,
      duration: state.duration,
      wordCount: state.wordCount,
      language: state.language,
      includePunctuation: state.includePunctuation,
      includeNumbers: state.includeNumbers,
      customText: state.customText,
    }));
  }

  container.innerHTML = `
    <div class="playground-shell">
      <div class="mt-toolbar" role="toolbar" aria-label="Playground options">
        <div class="mt-group" id="mt-modifiers-group">
          <button type="button" class="mt-opt" data-toggle="punct" aria-pressed="${state.includePunctuation}">@ punctuation</button>
          <button type="button" class="mt-opt" data-toggle="nums" aria-pressed="${state.includeNumbers}"># numbers</button>
        </div>

        <div class="mt-group">
          <button type="button" class="mt-opt" data-mode="time" aria-pressed="${state.mode === 'time'}">time</button>
          <button type="button" class="mt-opt" data-mode="words" aria-pressed="${state.mode === 'words'}">words</button>
          <button type="button" class="mt-opt" data-mode="quote" aria-pressed="${state.mode === 'quote'}">quote</button>
          <button type="button" class="mt-opt" data-mode="code" aria-pressed="${state.mode === 'code'}">code</button>
          <button type="button" class="mt-opt" data-mode="zen" aria-pressed="${state.mode === 'zen'}">zen</button>
          <button type="button" class="mt-opt" data-mode="custom" aria-pressed="${state.mode === 'custom'}">custom</button>
        </div>

        <div class="mt-group" id="mt-sub-presets"></div>
      </div>

      <div id="practice-custom-panel" class="card" style="display:none; margin-bottom:1.25rem;">
        <div class="field">
          <label for="custom-practice-input">Custom Text</label>
          <textarea id="custom-practice-input" class="textarea" placeholder="Paste any words or code snippet...">${escapeHtml(state.customText)}</textarea>
        </div>
        <div style="margin-top:0.65rem; display:flex; justify-content:flex-end;">
          <button type="button" class="btn btn-primary btn-sm" id="btn-apply-custom">Start</button>
        </div>
      </div>

      <div id="practice-widget-mount"></div>
    </div>
  `;

  const modifiersGroup = container.querySelector('#mt-modifiers-group');
  const subPresetsEl = container.querySelector('#mt-sub-presets');
  const customPanel = container.querySelector('#practice-custom-panel');
  const widgetMount = container.querySelector('#practice-widget-mount');

  function renderSubPresets() {
    if (state.mode === 'time') {
      subPresetsEl.style.display = 'inline-flex';
      subPresetsEl.innerHTML = timePresets
        .map((sec) => `<button type="button" class="mt-opt" data-sub="${sec}" aria-pressed="${state.duration === sec}">${sec}</button>`)
        .join('');
    } else if (['words', 'zen'].includes(state.mode)) {
      subPresetsEl.style.display = 'inline-flex';
      subPresetsEl.innerHTML = wordPresets
        .map((cnt) => `<button type="button" class="mt-opt" data-sub="${cnt}" aria-pressed="${state.wordCount === cnt}">${cnt}</button>`)
        .join('');
    } else if (state.mode === 'code') {
      subPresetsEl.style.display = 'inline-flex';
      subPresetsEl.innerHTML = codeLangs
        .map((lang) => `<button type="button" class="mt-opt" data-lang="${escapeHtml(lang.id)}" aria-pressed="${state.language === lang.id}">${escapeHtml(lang.name)}</button>`)
        .join('');
    } else {
      subPresetsEl.style.display = 'none';
      subPresetsEl.innerHTML = '';
    }

    subPresetsEl.querySelectorAll('[data-sub]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const val = Number(btn.dataset.sub);
        if (state.mode === 'time') state.duration = val;
        else state.wordCount = val;
        savePrefs();
        renderSubPresets();
        loadPrompt();
      });
    });

    subPresetsEl.querySelectorAll('[data-lang]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.language = btn.dataset.lang;
        savePrefs();
        renderSubPresets();
        loadPrompt();
      });
    });
  }

  function updateToolbarStates() {
    container.querySelectorAll('[data-mode]').forEach((btn) => {
      btn.setAttribute('aria-pressed', String(btn.dataset.mode === state.mode));
    });
    modifiersGroup.style.display = state.mode === 'code' ? 'none' : 'inline-flex';
    container.querySelector('[data-toggle="punct"]').setAttribute('aria-pressed', String(state.includePunctuation));
    container.querySelector('[data-toggle="nums"]').setAttribute('aria-pressed', String(state.includeNumbers));
    customPanel.style.display = state.mode === 'custom' ? 'block' : 'none';
  }

  async function loadPrompt() {
    if (state.activeWidget) {
      state.activeWidget.destroy();
      state.activeWidget = null;
    }

    const reqCount = state.mode === 'time' ? Math.min(45, Math.max(30, state.duration)) : state.wordCount;
    const resp = await api.post('/api/practice/generate', {
      user_id: ctx.userId,
      mode: state.mode,
      word_count: reqCount,
      include_punctuation: state.includePunctuation,
      include_numbers: state.includeNumbers,
      language: state.mode === 'code' ? state.language : null,
      focus_keys: state.focusKeys,
      custom_text: state.mode === 'custom' ? state.customText || 'type your custom text here to begin' : null,
    });

    state.activeWidget = mountTypingWidget(widgetMount, {
      userId: ctx.userId,
      mode: state.mode,
      subMode: state.mode === 'time' ? `${state.duration}s` : state.mode === 'code' ? state.language : `${state.wordCount}w`,
      promptData: resp.prompt,
      durationLimit: state.mode === 'time' ? state.duration : 0,
      boxed: state.mode === 'code',
      storagePrefKey: 'typecode_playground_kb',
      defaultShowKeyboard: false,
      keyboardLayout: cfg.keyboard_layout,
      audio: ctx.audio,
      onRestart: () => loadPrompt(),
      onBackHome: () => ctx.navigate('dashboard'),
      extendRequestFn:
        state.mode === 'time'
          ? async () => {
              const more = await api.post('/api/practice/generate', {
                user_id: ctx.userId,
                mode: 'words',
                word_count: 30,
                include_punctuation: state.includePunctuation,
                include_numbers: state.includeNumbers,
              });
              return more.prompt.text;
            }
          : null,
    });
  }

  container.querySelectorAll('[data-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.mode = btn.dataset.mode;
      savePrefs();
      updateToolbarStates();
      renderSubPresets();
      loadPrompt();
    });
  });

  container.querySelector('[data-toggle="punct"]').addEventListener('click', () => {
    state.includePunctuation = !state.includePunctuation;
    savePrefs();
    updateToolbarStates();
    loadPrompt();
  });

  container.querySelector('[data-toggle="nums"]').addEventListener('click', () => {
    state.includeNumbers = !state.includeNumbers;
    savePrefs();
    updateToolbarStates();
    loadPrompt();
  });

  container.querySelector('#btn-apply-custom').addEventListener('click', () => {
    state.customText = container.querySelector('#custom-practice-input').value;
    savePrefs();
    loadPrompt();
  });

  updateToolbarStates();
  renderSubPresets();
  await loadPrompt();

  return () => {
    if (state.activeWidget) state.activeWidget.destroy();
  };
}
