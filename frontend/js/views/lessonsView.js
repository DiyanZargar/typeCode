/** Sequential Step-by-Step Lesson Studio + Toggleable Locked/Unlocked Lessons List. */

import { api } from '../api.js';
import { escapeHtml, mountTypingWidget } from '../typingWidget.js';

export async function renderLessonsView(container, ctx, params = {}) {
  let activeWidget = null;
  let activeLessonId = params.lessonId || null;

  function cleanupWidget() {
    if (activeWidget) {
      activeWidget.destroy();
      activeWidget = null;
    }
  }

  async function resolveCurrentLessonId() {
    const { lessons } = await api.get(`/api/lessons/${ctx.userId}`);
    const nextUnlocked = lessons.find((l) => l.unlocked && !l.completed);
    return (nextUnlocked || lessons[lessons.length - 1] || lessons[0]).id;
  }

  async function showLessonsList() {
    cleanupWidget();
    // Clicking Back from the list returns to the active lesson
    ctx.setBackHandler(() => openLesson(activeLessonId));

    const { lessons } = await api.get(`/api/lessons/${ctx.userId}`);
    const completedCount = lessons.filter((l) => l.completed).length;

    container.innerHTML = `
      <div class="dash-header">
        <div>
          <h1 style="font-size:1.5rem; font-weight:700;">Lessons</h1>
          <p style="color:var(--text-muted); font-size:0.88rem; margin-top:0.2rem;">
            Sequential progression — clear each lesson to unlock the next.
          </p>
        </div>
        <div style="display:flex; gap:0.5rem; align-items:center;">
          <span class="pill pill-accent">${completedCount} / ${lessons.length} Cleared</span>
          <button type="button" class="btn btn-sm" id="btn-back-to-active">Resume Current</button>
        </div>
      </div>

      <div class="lessons-grid" id="seq-lessons-grid">
        ${lessons.map((lesson) => {
          const stars = `${'★'.repeat(lesson.stars)}${'☆'.repeat(3 - lesson.stars)}`;
          const isLocked = !lesson.unlocked;
          const isCurrent = lesson.id === activeLessonId;
          return `
            <button type="button" class="lesson-tile"
              data-open-lesson="${escapeHtml(lesson.id)}"
              data-unlocked="${lesson.unlocked}"
              style="${isLocked ? 'opacity:0.45; cursor:not-allowed;' : ''}${isCurrent ? 'border-color:var(--accent);' : ''}">
              <div style="display:flex; justify-content:space-between; align-items:center; inline-size:100%;">
                <span style="font-family:var(--font-mono); font-size:0.78rem; color:var(--text-muted);">#${lesson.order}</span>
                ${isLocked
                  ? `<span style="font-size:0.78rem; color:var(--text-sub);" aria-label="Locked">🔒 Locked</span>`
                  : `<span class="lesson-stars">${stars}</span>`
                }
              </div>
              <strong style="font-size:0.92rem;">${escapeHtml(lesson.title)}</strong>
              <span style="font-size:0.76rem; color:var(--text-muted);">
                ${lesson.min_accuracy}% acc • ${lesson.target_wpm} wpm${lesson.best_wpm > 0 ? ` • Best ${Math.round(lesson.best_wpm)}` : ''}
              </span>
            </button>
          `;
        }).join('')}
      </div>
    `;

    container.querySelector('#btn-back-to-active').addEventListener('click', () => {
      openLesson(activeLessonId);
    });

    container.querySelectorAll('[data-open-lesson]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (btn.dataset.unlocked !== 'true') {
          ctx.toast('Clear the previous lesson first to unlock this one.');
          return;
        }
        openLesson(btn.dataset.openLesson);
      });
    });
  }

  async function openLesson(lessonId) {
    cleanupWidget();
    // Top Back button always returns straight to Home from an active lesson
    ctx.setBackHandler(null);

    let targetId = lessonId || activeLessonId;
    if (!targetId) {
      targetId = await resolveCurrentLessonId();
    }

    let payload;
    try {
      payload = await api.get(`/api/lessons/${ctx.userId}/${targetId}/start`);
    } catch {
      targetId = await resolveCurrentLessonId();
      payload = await api.get(`/api/lessons/${ctx.userId}/${targetId}/start`);
    }

    const lesson = payload.lesson;
    activeLessonId = lesson.id;
    ctx.setCurrentParams({ lessonId: lesson.id });

    const keyTags = (lesson.target_keys || [])
      .slice(0, 8)
      .map((k) => {
        const label = k === ' ' ? 'Space' : k === '\n' ? 'Enter' : k === '\t' ? 'Tab' : k;
        return `<span class="badge-key">${escapeHtml(label)}</span>`;
      })
      .join('');

    container.innerHTML = `
      <div class="playground-shell">
        <div style="display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:0.75rem; margin-bottom:1.15rem;">
          <div style="display:flex; align-items:center; gap:0.85rem; flex-wrap:wrap;">
            <button type="button" class="btn btn-sm" id="btn-open-lessons-list">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
                <line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/>
                <line x1="3" y1="6" x2="3.01" y2="6"/><line x1="3" y1="12" x2="3.01" y2="12"/><line x1="3" y1="18" x2="3.01" y2="18"/>
              </svg>
              <span>Lessons</span>
            </button>
            <div>
              <div style="font-size:0.76rem; color:var(--text-muted);">Lesson ${lesson.order} • Pass ≥ ${lesson.min_accuracy}%</div>
              <h1 style="font-size:1.25rem; font-weight:700;">${escapeHtml(lesson.title)}</h1>
            </div>
          </div>
          <div style="display:flex; gap:0.35rem; flex-wrap:wrap; align-items:center;">${keyTags}</div>
        </div>

        <div id="lesson-widget-mount"></div>
      </div>
    `;

    container.querySelector('#btn-open-lessons-list').addEventListener('click', () => {
      showLessonsList();
    });

    activeWidget = mountTypingWidget(container.querySelector('#lesson-widget-mount'), {
      userId: ctx.userId,
      mode: 'lesson',
      subMode: lesson.stage_id,
      lessonId: lesson.id,
      nextLessonId: payload.next_lesson_id,
      minAccuracy: lesson.min_accuracy,
      promptData: payload,
      durationLimit: 0,
      boxed: true,
      storagePrefKey: 'typecode_lesson_kb',
      defaultShowKeyboard: true,
      keyboardLayout: ctx.config.keyboard_layout,
      audio: ctx.audio,
      onRestart: () => openLesson(lesson.id),
      onNextLesson: (nextId) => openLesson(nextId),
      onBackHome: () => ctx.navigate('dashboard'),
    });
  }

  await openLesson(activeLessonId);
  return cleanupWidget;
}
