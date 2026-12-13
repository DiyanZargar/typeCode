/** Minimal Settings: Themes (only here), Typing Preferences, Profile Goals, and History Reset. */

import { api } from '../api.js';
import { escapeHtml } from '../typingWidget.js';

export async function renderSettingsView(container, ctx) {
  const usersPayload = await api.get('/api/users');
  const user = usersPayload.users.find((u) => u.id === ctx.userId) || usersPayload.users[0];
  const themes = ctx.themeManager.themes;

  const pgKb = localStorage.getItem('typecode_playground_kb') === 'on';
  const lessonKb = localStorage.getItem('typecode_lesson_kb') !== 'off';
  const fingerGuide = (localStorage.getItem('typecode_hand_mode') || 'both') !== 'off';

  container.innerHTML = `
    <div class="dash-header">
      <div>
        <h1 style="font-size:1.55rem; font-weight:700;">Settings</h1>
        <p style="color:var(--text-muted); font-size:0.9rem; margin-top:0.2rem;">
          Themes, keyboard guides, and personal typing goals.
        </p>
      </div>
    </div>

    <section class="card" style="margin-bottom:1.25rem;">
      <div class="card-title">Theme</div>
      <div class="theme-grid">
        ${themes.map((t) => `
          <button type="button" class="theme-card" data-theme-id="${escapeHtml(t.id)}"
            aria-pressed="${t.id === ctx.themeManager.activeThemeId}"
            style="background:${t.tokens.bg}; border-color:${t.id === ctx.themeManager.activeThemeId ? t.tokens.accent : t.tokens.border}; color:${t.tokens.text};">
            <div style="display:flex; justify-content:space-between; align-items:center; inline-size:100%;">
              <strong style="font-size:0.9rem;">${escapeHtml(t.name)}</strong>
              <span style="font-size:0.7rem; color:${t.tokens.text_muted};">${escapeHtml(t.color_scheme)}</span>
            </div>
            <div class="theme-swatches">
              <span class="theme-dot" style="background:${t.tokens.bg};"></span>
              <span class="theme-dot" style="background:${t.tokens.surface};"></span>
              <span class="theme-dot" style="background:${t.tokens.accent};"></span>
              <span class="theme-dot" style="background:${t.tokens.error};"></span>
              <span class="theme-dot" style="background:${t.tokens.text};"></span>
            </div>
          </button>
        `).join('')}
      </div>
    </section>

    <div class="dash-grid">
      <section class="card span-6">
        <div class="card-title">Typing Behavior</div>
        <div style="display:flex; flex-direction:column; gap:0.85rem;">
          <label style="display:flex; align-items:center; justify-content:space-between; gap:1rem; cursor:pointer;">
            <span>Show virtual keyboard in Playground</span>
            <input type="checkbox" id="pref-pg-kb" ${pgKb ? 'checked' : ''}>
          </label>
          <label style="display:flex; align-items:center; justify-content:space-between; gap:1rem; cursor:pointer;">
            <span>Show virtual keyboard in Lessons</span>
            <input type="checkbox" id="pref-lesson-kb" ${lessonKb ? 'checked' : ''}>
          </label>
          <label style="display:flex; align-items:center; justify-content:space-between; gap:1rem; cursor:pointer;">
            <span>Show 10-finger color guide</span>
            <input type="checkbox" id="pref-finger-guide" ${fingerGuide ? 'checked' : ''}>
          </label>
          <label style="display:flex; align-items:center; justify-content:space-between; gap:1rem; cursor:pointer;">
            <span>Key click sound</span>
            <input type="checkbox" id="pref-sound" ${ctx.audio.enabled ? 'checked' : ''}>
          </label>
        </div>

        <hr style="border:none; border-top:1px solid var(--border); margin:1.15rem 0;">

        <div class="card-title">History</div>
        <button type="button" class="btn btn-danger btn-sm" id="btn-reset-history">Clear Typing History</button>
      </section>

      <section class="card span-6">
        <div class="card-title">Profile &amp; Goals</div>
        <form id="settings-profile-form" style="display:flex; flex-direction:column; gap:0.8rem;">
          <div class="field">
            <label for="st-display-name">Display Name</label>
            <input id="st-display-name" class="input" type="text" value="${escapeHtml(user.display_name)}" required>
          </div>
          <div style="display:grid; grid-template-columns:1fr 1fr; gap:0.75rem;">
            <div class="field">
              <label for="st-daily">Daily Goal (min)</label>
              <input id="st-daily" class="input" type="number" min="5" max="240" value="${user.daily_goal_minutes}">
            </div>
            <div class="field">
              <label for="st-weekly">Weekly Goal (min)</label>
              <input id="st-weekly" class="input" type="number" min="15" max="1200" value="${user.weekly_goal_minutes}">
            </div>
          </div>
          <div style="display:grid; grid-template-columns:1fr 1fr; gap:0.75rem;">
            <div class="field">
              <label for="st-wpm">Target Speed (wpm)</label>
              <input id="st-wpm" class="input" type="number" min="15" max="250" value="${user.target_wpm}">
            </div>
            <div class="field">
              <label for="st-acc">Target Accuracy (%)</label>
              <input id="st-acc" class="input" type="number" min="70" max="100" step="0.5" value="${user.target_accuracy}">
            </div>
          </div>
          <div>
            <button type="submit" class="btn btn-primary btn-sm">Save Goals</button>
          </div>
        </form>
      </section>
    </div>
  `;

  container.querySelectorAll('[data-theme-id]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const themeId = btn.dataset.themeId;
      ctx.themeManager.apply(themeId);
      await api.patch(`/api/users/${ctx.userId}`, { theme: themeId });
      renderSettingsView(container, ctx);
    });
  });

  container.querySelector('#pref-pg-kb').addEventListener('change', (e) => {
    localStorage.setItem('typecode_playground_kb', e.target.checked ? 'on' : 'off');
  });
  container.querySelector('#pref-lesson-kb').addEventListener('change', (e) => {
    localStorage.setItem('typecode_lesson_kb', e.target.checked ? 'on' : 'off');
  });
  container.querySelector('#pref-finger-guide').addEventListener('change', (e) => {
    localStorage.setItem('typecode_hand_mode', e.target.checked ? 'both' : 'off');
  });
  container.querySelector('#pref-sound').addEventListener('change', (e) => {
    if (e.target.checked !== ctx.audio.enabled) ctx.audio.toggle();
  });

  container.querySelector('#settings-profile-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    await api.patch(`/api/users/${ctx.userId}`, {
      display_name: container.querySelector('#st-display-name').value.trim(),
      daily_goal_minutes: Number(container.querySelector('#st-daily').value),
      weekly_goal_minutes: Number(container.querySelector('#st-weekly').value),
      target_wpm: Number(container.querySelector('#st-wpm').value),
      target_accuracy: Number(container.querySelector('#st-acc').value),
    });
    await ctx.reloadUsers();
    ctx.toast('Goals saved');
  });

  container.querySelector('#btn-reset-history').addEventListener('click', async () => {
    const ok = await ctx.confirm('Clear learned typing patterns and older session history for this profile?');
    if (!ok) return;
    await api.post('/api/maintenance/flush', {
      user_id: ctx.userId,
      keep_recent_sessions: 0,
      reset_weakness_data: true,
      vacuum: true,
    });
    ctx.toast('History cleared');
  });
}
