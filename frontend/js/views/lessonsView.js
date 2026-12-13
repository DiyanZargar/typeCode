/** 10-Stage 600-Lesson Curriculum + Focused Lesson Studio with Toggleable Virtual Keyboard. */

import { api } from '../api.js';
import { escapeHtml, mountTypingWidget } from '../typingWidget.js';

export async function renderLessonsView(container, ctx, params = {}) {
  let activeWidget = null;
  let currentStageId = params.stageId || null;

  function cleanupWidget() {
    if (activeWidget) {
      activeWidget.destroy();
      activeWidget = null;
    }
  }

  async function showStages() {
    cleanupWidget();
    currentStageId = null;
    ctx.setCurrentParams({});
    ctx.setBackHandler(null); // Top back goes to Home

    const data = await api.get(`/api/lessons/${ctx.userId}/stages`);
    container.innerHTML = `
      <div class="dash-header">
        <div>
          <h1 style="font-size:1.55rem; font-weight:700;">10-Finger Curriculum</h1>
          <p style="color:var(--text-muted); font-size:0.9rem; margin-top:0.2rem;">
            ${data.total} progressive lessons from 2 index fingers (F &amp; J) to full 10-finger mastery.
          </p>
        </div>
        <span class="pill pill-accent">${data.completed} / ${data.total} Completed</span>
      </div>

      <div class="stages-grid">
        ${data.stages.map((st) => `
          <article class="card stage-card">
            <div style="display:flex; justify-content:space-between; align-items:center; gap:0.5rem;">
              <span class="pill">Stage ${st.order} • ${st.finger_count} Fingers</span>
              <span style="font-size:0.82rem; color:var(--text-muted);">${st.completed_count}/${st.lesson_count}</span>
            </div>
            <h2 style="font-size:1.08rem; font-weight:700;">${escapeHtml(st.title)}</h2>
            <p style="font-size:0.86rem; color:var(--text-muted); flex:1;">${escapeHtml(st.subtitle)}</p>
            <progress max="${st.lesson_count}" value="${st.completed_count}" style="inline-size:100%;"></progress>
            <div style="display:flex; gap:0.5rem; margin-top:0.25rem;">
              <button type="button" class="btn btn-primary btn-sm" data-open-stage="${escapeHtml(st.id)}">
                Open Stage (${st.lesson_count} lessons)
              </button>
            </div>
          </article>
        `).join('')}
      </div>
    `;

    container.querySelectorAll('[data-open-stage]').forEach((btn) => {
      btn.addEventListener('click', () => showStageLessons(btn.dataset.openStage));
    });
  }

  async function showStageLessons(stageId) {
    cleanupWidget();
    currentStageId = stageId;
    ctx.setCurrentParams({ stageId });
    ctx.setBackHandler(() => showStages());

    const [{ lessons }, stageMeta] = await Promise.all([
      api.get(`/api/lessons/${ctx.userId}?stage_id=${encodeURIComponent(stageId)}`),
      api.get(`/api/lessons/${ctx.userId}/stages`),
    ]);
    const stage = stageMeta.stages.find((s) => s.id === stageId);

    container.innerHTML = `
      <div class="dash-header">
        <div>
          <h1 style="font-size:1.45rem; font-weight:700;">${stage ? escapeHtml(stage.title) : 'Lessons'}</h1>
          <p style="color:var(--text-muted); font-size:0.88rem; margin-top:0.2rem;">
            ${stage ? escapeHtml(stage.subtitle) : ''}
          </p>
        </div>
        <span class="pill pill-accent">${lessons.filter((l) => l.completed).length} / ${lessons.length} Done</span>
      </div>

      <div class="lessons-grid">
        ${lessons.map((lesson) => {
          const stars = `${'★'.repeat(lesson.stars)}${'☆'.repeat(3 - lesson.stars)}`;
          return `
            <button type="button" class="lesson-tile" data-open-lesson="${escapeHtml(lesson.id)}">
              <div style="display:flex; justify-content:space-between; align-items:center; inline-size:100%;">
                <span style="font-family:var(--font-mono); font-size:0.78rem; color:var(--text-muted);">#${lesson.order}</span>
                <span class="lesson-stars">${stars}</span>
              </div>
              <strong style="font-size:0.95rem;">${escapeHtml(lesson.title)}</strong>
              <span style="font-size:0.78rem; color:var(--text-muted);">
                ${lesson.min_accuracy}% acc • ${lesson.target_wpm} wpm${lesson.best_wpm > 0 ? ` • Best ${Math.round(lesson.best_wpm)}` : ''}
              </span>
            </button>
          `;
        }).join('')}
      </div>
    `;

    container.querySelectorAll('[data-open-lesson]').forEach((btn) => {
      btn.addEventListener('click', () => openLesson(btn.dataset.openLesson));
    });
  }

  async function openLesson(lessonId) {
    cleanupWidget();
    const payload = await api.get(`/api/lessons/${ctx.userId}/${lessonId}/start`);
    const lesson = payload.lesson;
    currentStageId = lesson.stage_id;
    ctx.setCurrentParams({ stageId: lesson.stage_id, lessonId });
    ctx.setBackHandler(() => showStageLessons(lesson.stage_id));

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
          <div>
            <div style="font-size:0.78rem; color:var(--text-muted);">Stage ${lesson.stage_order} • Lesson ${lesson.order}</div>
            <h1 style="font-size:1.3rem; font-weight:700;">${escapeHtml(lesson.title)}</h1>
          </div>
          <div style="display:flex; gap:0.35rem; flex-wrap:wrap; align-items:center;">${keyTags}</div>
        </div>

        <div id="lesson-widget-mount"></div>
      </div>
    `;

    activeWidget = mountTypingWidget(container.querySelector('#lesson-widget-mount'), {
      userId: ctx.userId,
      mode: 'lesson',
      subMode: lesson.stage_id,
      lessonId: lesson.id,
      nextLessonId: payload.next_lesson_id,
      promptData: payload,
      durationLimit: 0,
      boxed: true,
      storagePrefKey: 'typecode_lesson_kb',
      defaultShowKeyboard: true,
      keyboardLayout: ctx.config.keyboard_layout,
      audio: ctx.audio,
      onRestart: () => openLesson(lessonId),
      onNextLesson: (nextId) => openLesson(nextId),
      onBackHome: () => ctx.navigate('dashboard'),
    });
  }

  if (params.lessonId) {
    await openLesson(params.lessonId);
  } else if (currentStageId) {
    await showStageLessons(currentStageId);
  } else {
    await showStages();
  }

  return cleanupWidget;
}
