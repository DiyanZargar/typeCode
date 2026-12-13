/** Dedicated Learn Code Hub + Split-Screen Coding Studio with Locked Sequential Topics. */

import { api } from '../api.js';
import { escapeHtml, mountTypingWidget } from '../typingWidget.js';

export async function renderLearnCodeView(container, ctx, params = {}) {
  let activeWidget = null;
  let activeLanguage = params.language || null;
  let activeLessonId = params.lessonId || null;

  function cleanupWidget() {
    if (activeWidget) {
      activeWidget.destroy();
      activeWidget = null;
    }
  }

  async function resolveCurrentLessonId(languageId) {
    const { lessons } = await api.get(`/api/courses/${ctx.userId}/${languageId}/lessons`);
    const nextUnlocked = lessons.find((l) => l.unlocked && !l.completed);
    return (nextUnlocked || lessons[lessons.length - 1] || lessons[0]).id;
  }

  async function showLanguageHub() {
    cleanupWidget();
    activeLanguage = null;
    activeLessonId = null;
    ctx.setCurrentParams({});
    ctx.setBackHandler(null);

    const { languages } = await api.get(`/api/courses/${ctx.userId}/languages`);

    container.innerHTML = `
      <div class="dash-header">
        <div>
          <h1 style="font-size:1.55rem; font-weight:700;">Learn Code</h1>
          <p style="color:var(--text-muted); font-size:0.9rem; margin-top:0.2rem;">
            Concept-first programming curricula with split-screen walkthroughs and sequential mastery.
          </p>
        </div>
        <span class="pill pill-accent">${languages.length} Languages</span>
      </div>

      <div class="mode-launcher-grid" id="learn-code-languages">
        ${languages.map((lang) => {
          const total = Math.max(1, lang.total_lessons);
          const pct = Math.min(100, Math.round((lang.completed_count / total) * 100));
          const cta = lang.completed_count > 0 ? 'Continue →' : 'Start →';
          return `
            <article class="launcher-card">
              <div>
                <div style="display:flex; justify-content:space-between; align-items:center; gap:0.5rem;">
                  <span class="pill pill-accent">${escapeHtml(lang.badge || lang.id)}</span>
                  <span style="font-family:var(--font-mono); font-size:0.78rem; color:var(--text-muted);">~${lang.estimated_days || 30}d course</span>
                </div>
                <h2 style="font-size:1.25rem; font-weight:700; margin-top:0.7rem;">${escapeHtml(lang.name)}</h2>
                <p style="color:var(--text-muted); font-size:0.86rem; margin-top:0.35rem;">${escapeHtml(lang.tagline)}</p>
              </div>
              <div>
                <div style="display:flex; justify-content:space-between; font-size:0.78rem; color:var(--text-muted); margin-bottom:0.35rem;">
                  <span>${lang.completed_count} / ${lang.total_lessons} topics</span>
                  <span>${pct}%</span>
                </div>
                <div class="progress-track" style="margin-bottom:0.85rem;">
                  <div class="progress-fill" style="inline-size:${pct}%;"></div>
                </div>
                <button type="button" class="btn btn-primary" style="inline-size:100%;" data-open-lang="${escapeHtml(lang.id)}">${cta}</button>
              </div>
            </article>
          `;
        }).join('')}
      </div>
    `;

    container.querySelectorAll('[data-open-lang]').forEach((btn) => {
      btn.addEventListener('click', () => {
        openCourseLesson(btn.dataset.openLang, null);
      });
    });
  }

  async function showTopicsList(languageId) {
    cleanupWidget();
    ctx.setBackHandler(() => openCourseLesson(languageId, activeLessonId));

    const { language, lessons } = await api.get(`/api/courses/${ctx.userId}/${languageId}/lessons`);
    const completedCount = lessons.filter((l) => l.completed).length;

    container.innerHTML = `
      <div class="dash-header">
        <div>
          <h1 style="font-size:1.5rem; font-weight:700;">${escapeHtml(language.name)} Topics</h1>
          <p style="color:var(--text-muted); font-size:0.88rem; margin-top:0.2rem;">
            ${escapeHtml(language.tagline)} — clear each lesson sequentially to unlock the next.
          </p>
        </div>
        <div style="display:flex; gap:0.5rem; align-items:center;">
          <span class="pill pill-accent">${completedCount} / ${lessons.length} Cleared</span>
          <button type="button" class="btn btn-sm" id="btn-resume-course">Resume Current</button>
        </div>
      </div>

      <div class="lessons-grid" id="course-topics-grid">
        ${lessons.map((lesson) => {
          const isLocked = !lesson.unlocked;
          const isCurrent = lesson.id === activeLessonId;
          const badge = lesson.is_project
            ? '<span class="pill pill-accent" style="font-size:0.7rem;">Project</span>'
            : `<span style="font-family:var(--font-mono); font-size:0.75rem; color:var(--text-muted);">#${lesson.order}</span>`;
          return `
            <button type="button" class="lesson-tile"
              data-open-course-lesson="${escapeHtml(lesson.id)}"
              data-unlocked="${lesson.unlocked}"
              style="${isLocked ? 'opacity:0.45; cursor:not-allowed;' : ''}${isCurrent ? 'border-color:var(--accent);' : ''}">
              <div style="display:flex; justify-content:space-between; align-items:center; inline-size:100%;">
                ${badge}
                ${isLocked
                  ? '<span style="font-size:0.78rem; color:var(--text-sub);" aria-label="Locked">🔒 Locked</span>'
                  : (lesson.completed
                    ? '<span class="pill pill-accent" style="font-size:0.72rem;">✓ Done</span>'
                    : `<span style="font-size:0.74rem; color:var(--text-muted);">${escapeHtml(lesson.days || '')}</span>`
                  )
                }
              </div>
              <strong style="font-size:0.92rem;">${escapeHtml(lesson.title)}</strong>
              <span style="font-size:0.76rem; color:var(--text-muted);">
                ${escapeHtml(lesson.topic)} • ${lesson.min_accuracy}% acc${lesson.best_wpm > 0 ? ` • Best ${Math.round(lesson.best_wpm)}` : ''}
              </span>
            </button>
          `;
        }).join('')}
      </div>
    `;

    container.querySelector('#btn-resume-course').addEventListener('click', () => {
      openCourseLesson(languageId, activeLessonId);
    });

    container.querySelectorAll('[data-open-course-lesson]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (btn.dataset.unlocked !== 'true') {
          ctx.toast('Clear the previous topic first to unlock this one.');
          return;
        }
        openCourseLesson(languageId, btn.dataset.openCourseLesson);
      });
    });
  }

  async function openCourseLesson(languageId, lessonId) {
    cleanupWidget();
    activeLanguage = languageId;
    ctx.setBackHandler(() => showLanguageHub());

    let targetId = lessonId;
    if (!targetId) {
      targetId = await resolveCurrentLessonId(languageId);
    }

    let payload;
    try {
      payload = await api.get(`/api/courses/${ctx.userId}/${languageId}/${targetId}/start`);
    } catch {
      targetId = await resolveCurrentLessonId(languageId);
      payload = await api.get(`/api/courses/${ctx.userId}/${languageId}/${targetId}/start`);
    }

    const lesson = payload.lesson;
    activeLessonId = lesson.id;
    ctx.setCurrentParams({ language: languageId, lessonId: lesson.id });

    const walkthroughHtml = (lesson.walkthrough || [])
      .map((step) => `<li>${escapeHtml(step)}</li>`)
      .join('');

    container.innerHTML = `
      <div style="display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:0.75rem; margin-bottom:1.1rem;">
        <div style="display:flex; align-items:center; gap:0.85rem; flex-wrap:wrap;">
          <button type="button" class="btn btn-sm" id="btn-open-course-topics">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
              <line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/>
              <line x1="3" y1="6" x2="3.01" y2="6"/><line x1="3" y1="12" x2="3.01" y2="12"/><line x1="3" y1="18" x2="3.01" y2="18"/>
            </svg>
            <span>Topics</span>
          </button>
          <div>
            <div style="font-size:0.76rem; color:var(--text-muted);">
              ${escapeHtml(lesson.language_name)} • ${escapeHtml(lesson.topic)} • ${escapeHtml(lesson.days || `Lesson ${lesson.order}`)} • Pass ≥ ${lesson.min_accuracy}%
            </div>
            <h1 style="font-size:1.25rem; font-weight:700;">${escapeHtml(lesson.title)}</h1>
          </div>
        </div>
        ${lesson.is_project ? '<span class="pill pill-accent">Mini-Project</span>' : `<span class="pill">Topic #${lesson.order}</span>`}
      </div>

      <div class="learn-code-split">
        <div id="learn-code-widget-mount"></div>

        <aside class="concept-guide" aria-label="Concept guide">
          <div>
            <div class="card-title" style="margin-bottom:0.35rem;">How this code works</div>
            <p style="font-size:0.88rem; color:var(--text); margin:0;">${escapeHtml(lesson.summary)}</p>
          </div>

          ${walkthroughHtml ? `
            <div>
              <div class="card-title" style="margin-bottom:0.4rem;">Line-by-line walkthrough</div>
              <ol class="concept-list">${walkthroughHtml}</ol>
            </div>
          ` : ''}

          ${lesson.ai_concept ? `
            <div class="concept-callout">
              <strong style="display:block; font-size:0.78rem; color:var(--accent); margin-bottom:0.2rem;">AI-Forward Concept</strong>
              <span>${escapeHtml(lesson.ai_concept)}</span>
            </div>
          ` : ''}

          ${lesson.expected_output ? `
            <div>
              <div class="card-title" style="margin-bottom:0.35rem;">Expected output</div>
              <pre class="concept-output">${escapeHtml(lesson.expected_output)}</pre>
            </div>
          ` : ''}
        </aside>
      </div>
    `;

    container.querySelector('#btn-open-course-topics').addEventListener('click', () => {
      showTopicsList(languageId);
    });

    activeWidget = mountTypingWidget(container.querySelector('#learn-code-widget-mount'), {
      userId: ctx.userId,
      mode: 'learn_code',
      subMode: languageId,
      lessonId: lesson.id,
      courseLanguage: languageId,
      nextLessonId: payload.next_lesson_id,
      minAccuracy: lesson.min_accuracy,
      promptData: payload,
      durationLimit: 0,
      boxed: true,
      storagePrefKey: 'typecode_learncode_kb',
      defaultShowKeyboard: false,
      keyboardLayout: ctx.config.keyboard_layout,
      audio: ctx.audio,
      onRestart: () => openCourseLesson(languageId, lesson.id),
      onNextLesson: (nextId) => openCourseLesson(languageId, nextId),
      onBackHome: () => showLanguageHub(),
    });
  }

  if (activeLanguage) {
    await openCourseLesson(activeLanguage, activeLessonId);
  } else {
    await showLanguageHub();
  }

  return cleanupWidget;
}
