/** Dedicated Complexities Studio: LeetCode-style DSA Problem + Pseudocode + Multi-Language Typed Solutions. */

import { api } from '../api.js';
import { escapeHtml, mountTypingWidget } from '../typingWidget.js';

const DIFFICULTY_COLOR = {
  Easy: 'var(--success)',
  Medium: 'var(--accent)',
  Hard: 'var(--danger)',
};

export async function renderComplexitiesView(container, ctx, params = {}) {
  let activeWidget = null;
  let activeProblemId = params.problemId || null;
  let activeLanguage = params.language || localStorage.getItem('typecode_complexity_lang') || 'python';
  let selectedTopic = localStorage.getItem('typecode_complexity_topic') || 'all';
  let selectedDifficulty = localStorage.getItem('typecode_complexity_diff') || 'all';
  let searchQuery = '';

  function cleanupWidget() {
    if (activeWidget) {
      activeWidget.destroy();
      activeWidget = null;
    }
  }

  async function showProblemCatalog() {
    cleanupWidget();
    activeProblemId = null;
    ctx.setCurrentParams({});
    ctx.setBackHandler(null);

    const data = await api.get(`/api/complexities/${ctx.userId}/problems`);
    const { languages, topics, problems } = data;
    if (selectedTopic !== 'all' && !topics.includes(selectedTopic)) selectedTopic = 'all';
    const solvedAnyCount = problems.filter((p) => p.solved_languages.length > 0).length;
    const nextUnsolved = problems.find((p) => p.solved_languages.length === 0) || problems[0];

    function renderList() {
      const q = searchQuery.trim().toLowerCase();
      const filtered = problems.filter((p) => {
        if (selectedTopic !== 'all' && p.topic !== selectedTopic) return false;
        if (selectedDifficulty !== 'all' && p.difficulty !== selectedDifficulty) return false;
        if (q) {
          const hay = `#${p.number} ${p.title} ${p.topic}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });

      const listEl = container.querySelector('#complexities-problems-grid');
      if (!listEl) return;

      if (!filtered.length) {
        listEl.innerHTML = `<div class="card" style="grid-column:1 / -1; text-align:center; color:var(--text-muted); padding:2rem;">No matching DSA problems found.</div>`;
        return;
      }

      listEl.innerHTML = filtered.map((p) => {
        const diffColor = DIFFICULTY_COLOR[p.difficulty] || 'var(--text-muted)';
        const solvedPills = p.solved_languages.length > 0
          ? p.solved_languages.map((l) => `<span class="pill pill-accent" style="font-size:0.68rem;">✓ ${escapeHtml(l)}</span>`).join(' ')
          : '<span style="font-size:0.74rem; color:var(--text-sub);">Not typed yet</span>';
        return `
          <button type="button" class="lesson-tile" data-open-problem="${escapeHtml(p.id)}">
            <div style="display:flex; justify-content:space-between; align-items:center; inline-size:100%; gap:0.4rem;">
              <span style="font-family:var(--font-mono); font-size:0.78rem; color:var(--text-muted);">#${p.number}</span>
              <span style="font-size:0.75rem; font-weight:600; color:${diffColor};">${escapeHtml(p.difficulty)}</span>
            </div>
            <strong style="font-size:0.95rem; text-align:start;">${escapeHtml(p.title)}</strong>
            <div style="font-size:0.76rem; color:var(--text-muted);">${escapeHtml(p.topic)}</div>
            <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:0.35rem; inline-size:100%; margin-top:0.2rem;">
              <span style="font-family:var(--font-mono); font-size:0.74rem; color:var(--accent);">
                ⏱ ${escapeHtml(p.time_complexity)} • 💾 ${escapeHtml(p.space_complexity)}
              </span>
            </div>
            <div style="display:flex; gap:0.3rem; flex-wrap:wrap; margin-top:0.15rem;">${solvedPills}</div>
          </button>
        `;
      }).join('');

      listEl.querySelectorAll('[data-open-problem]').forEach((btn) => {
        btn.addEventListener('click', () => {
          openProblem(btn.dataset.openProblem, activeLanguage);
        });
      });
    }

    container.innerHTML = `
      <div class="dash-header">
        <div>
          <h1 style="font-size:1.55rem; font-weight:700;">Complexities</h1>
          <p style="color:var(--text-muted); font-size:0.9rem; margin-top:0.2rem;">
            LeetCode-style DSA patterns with pseudocode, Big-O analysis, and optimal solutions to type across ${languages.length} languages.
          </p>
        </div>
        <div style="display:flex; gap:0.55rem; align-items:center; flex-wrap:wrap;">
          <span class="pill pill-accent">${solvedAnyCount} / ${problems.length} Solved</span>
          ${nextUnsolved ? `
            <button type="button" class="btn btn-primary btn-sm" id="btn-start-next-dsa">
              ${solvedAnyCount > 0 ? 'Continue' : 'Start #1'} →
            </button>
          ` : ''}
        </div>
      </div>

      <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:0.75rem; margin-bottom:1rem;">
        <div style="display:flex; align-items:center; flex-wrap:wrap; gap:0.6rem; flex:1; min-inline-size:260px;">
          <input type="search" class="input" id="dsa-search-input"
            placeholder="Search #number or problem..."
            value="${escapeHtml(searchQuery)}"
            style="max-inline-size:260px;"
            aria-label="Search DSA problems">
          <select class="select" id="dsa-topic-select" style="max-inline-size:310px;" aria-label="Filter by DSA pattern">
            <option value="all">All Patterns (${problems.length})</option>
            ${topics.map((t) => {
              const cnt = problems.filter((p) => p.topic === t).length;
              return `<option value="${escapeHtml(t)}"${selectedTopic === t ? ' selected' : ''}>${escapeHtml(t)} (${cnt})</option>`;
            }).join('')}
          </select>
        </div>

        <div class="seg-group" id="dsa-diff-filters" aria-label="Difficulty filter">
          <button type="button" class="seg-btn" data-diff="all" aria-pressed="${selectedDifficulty === 'all'}">All</button>
          <button type="button" class="seg-btn" data-diff="Easy" aria-pressed="${selectedDifficulty === 'Easy'}">Easy</button>
          <button type="button" class="seg-btn" data-diff="Medium" aria-pressed="${selectedDifficulty === 'Medium'}">Medium</button>
          <button type="button" class="seg-btn" data-diff="Hard" aria-pressed="${selectedDifficulty === 'Hard'}">Hard</button>
        </div>
      </div>

      <div class="lessons-grid" id="complexities-problems-grid"></div>
    `;

    renderList();

    const startNextBtn = container.querySelector('#btn-start-next-dsa');
    if (startNextBtn && nextUnsolved) {
      startNextBtn.addEventListener('click', () => openProblem(nextUnsolved.id, activeLanguage));
    }

    container.querySelector('#dsa-search-input').addEventListener('input', (e) => {
      searchQuery = e.target.value;
      renderList();
    });

    container.querySelector('#dsa-topic-select').addEventListener('change', (e) => {
      selectedTopic = e.target.value;
      localStorage.setItem('typecode_complexity_topic', selectedTopic);
      renderList();
    });

    container.querySelectorAll('[data-diff]').forEach((btn) => {
      btn.addEventListener('click', () => {
        selectedDifficulty = btn.dataset.diff;
        localStorage.setItem('typecode_complexity_diff', selectedDifficulty);
        container.querySelectorAll('[data-diff]').forEach((b) => {
          b.setAttribute('aria-pressed', String(b === btn));
        });
        renderList();
      });
    });
  }

  async function openProblem(problemId, languageId) {
    cleanupWidget();
    activeLanguage = languageId || activeLanguage || 'python';
    localStorage.setItem('typecode_complexity_lang', activeLanguage);
    ctx.setBackHandler(() => showProblemCatalog());

    let payload;
    try {
      payload = await api.get(`/api/complexities/${ctx.userId}/${problemId}/start?language=${encodeURIComponent(activeLanguage)}`);
    } catch {
      await showProblemCatalog();
      return;
    }

    const prob = payload.problem;
    activeProblemId = prob.id;
    activeLanguage = prob.language_id;
    ctx.setCurrentParams({ problemId: prob.id, language: prob.language_id });

    const diffColor = DIFFICULTY_COLOR[prob.difficulty] || 'var(--text-muted)';
    const examplesHtml = (prob.examples || [])
      .map((ex) => `<pre class="concept-output" style="margin:0;">${escapeHtml(ex)}</pre>`)
      .join('');
    const constraintsHtml = (prob.constraints || [])
      .map((c) => `<li>${escapeHtml(c)}</li>`)
      .join('');
    const pseudocodeText = (prob.pseudocode || []).join('\n');

    container.innerHTML = `
      <div style="display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:0.75rem; margin-bottom:1.1rem;">
        <div style="display:flex; align-items:center; gap:0.85rem; flex-wrap:wrap;">
          <button type="button" class="btn btn-sm" id="btn-open-dsa-problems">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
              <line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/>
              <line x1="3" y1="6" x2="3.01" y2="6"/><line x1="3" y1="12" x2="3.01" y2="12"/><line x1="3" y1="18" x2="3.01" y2="18"/>
            </svg>
            <span>Problems</span>
          </button>
          <div>
            <div style="font-size:0.76rem; color:var(--text-muted); display:flex; gap:0.5rem; flex-wrap:wrap; align-items:center;">
              <span>#${prob.number} • ${escapeHtml(prob.topic)}</span>
              <span style="color:${diffColor}; font-weight:600;">${escapeHtml(prob.difficulty)}</span>
              <span style="font-family:var(--font-mono); color:var(--accent);">Time: ${escapeHtml(prob.time_complexity)}</span>
              <span style="font-family:var(--font-mono);">Space: ${escapeHtml(prob.space_complexity)}</span>
            </div>
            <h1 style="font-size:1.25rem; font-weight:700;">${escapeHtml(prob.title)}</h1>
          </div>
        </div>

        <div class="seg-group" id="dsa-lang-switcher" aria-label="Solution language">
          ${prob.available_languages.map((lang) => `
            <button type="button" class="seg-btn"
              data-switch-lang="${escapeHtml(lang.id)}"
              aria-pressed="${lang.id === prob.language_id}">${escapeHtml(lang.name)}</button>
          `).join('')}
        </div>
      </div>

      <div class="learn-code-split">
        <div id="complexity-widget-mount"></div>

        <aside class="concept-guide" aria-label="Problem and pseudocode guide">
          <div>
            <div class="card-title" style="margin-bottom:0.35rem;">Problem</div>
            <p style="font-size:0.88rem; color:var(--text); margin:0;">${escapeHtml(prob.statement)}</p>
          </div>

          ${examplesHtml ? `
            <div style="display:flex; flex-direction:column; gap:0.4rem;">
              <div class="card-title">Examples</div>
              ${examplesHtml}
            </div>
          ` : ''}

          ${pseudocodeText ? `
            <div>
              <div class="card-title" style="margin-bottom:0.35rem;">Pseudocode</div>
              <pre class="concept-output">${escapeHtml(pseudocodeText)}</pre>
            </div>
          ` : ''}

          ${prob.intuition ? `
            <div class="concept-callout">
              <strong style="display:block; font-size:0.78rem; color:var(--accent); margin-bottom:0.2rem;">
                Complexity Intuition (${escapeHtml(prob.time_complexity)} Time / ${escapeHtml(prob.space_complexity)} Space)
              </strong>
              <span>${escapeHtml(prob.intuition)}</span>
            </div>
          ` : ''}

          ${constraintsHtml ? `
            <div>
              <div class="card-title" style="margin-bottom:0.3rem;">Constraints</div>
              <ul class="concept-list">${constraintsHtml}</ul>
            </div>
          ` : ''}
        </aside>
      </div>
    `;

    container.querySelector('#btn-open-dsa-problems').addEventListener('click', () => {
      showProblemCatalog();
    });

    container.querySelectorAll('[data-switch-lang]').forEach((btn) => {
      btn.addEventListener('click', () => {
        openProblem(prob.id, btn.dataset.switchLang);
      });
    });

    activeWidget = mountTypingWidget(container.querySelector('#complexity-widget-mount'), {
      userId: ctx.userId,
      mode: 'complexity',
      subMode: prob.language_id,
      lessonId: prob.id,
      courseLanguage: prob.language_id,
      nextLessonId: payload.next_lesson_id,
      minAccuracy: prob.min_accuracy,
      promptData: payload,
      durationLimit: 0,
      boxed: true,
      storagePrefKey: 'typecode_complexity_kb',
      defaultShowKeyboard: false,
      keyboardLayout: ctx.config.keyboard_layout,
      audio: ctx.audio,
      onRestart: () => openProblem(prob.id, prob.language_id),
      onNextLesson: (nextId) => openProblem(nextId, prob.language_id),
      onBackHome: () => showProblemCatalog(),
    });
  }

  if (activeProblemId) {
    await openProblem(activeProblemId, activeLanguage);
  } else {
    await showProblemCatalog();
  }

  return cleanupWidget;
}
