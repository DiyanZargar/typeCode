/** Minimal Home Dashboard: Greeting, Lessons & Playground launchers, Time Rings, Speed & Accuracy. */

import { api } from '../api.js';
import { createProgressRing, createSpeedBars } from '../charts.js';
import { escapeHtml } from '../typingWidget.js';

export async function renderDashboardView(container, ctx) {
  const data = await api.get(`/api/users/${ctx.userId}/dashboard`);
  const { user, aggregates, weakness, lesson_summary } = data;

  const totalMins = Math.floor((aggregates.total_seconds || 0) / 60);
  const totalHrs = Math.floor(totalMins / 60);
  const remMins = totalMins % 60;
  const overallFormatted = totalHrs > 0 ? `${totalHrs}h ${remMins}m` : `${totalMins}m`;
  const nextLesson = lesson_summary?.next_lesson;

  container.innerHTML = `
    <div class="dash-header">
      <div>
        <h1 class="dash-greeting">Hello, ${escapeHtml(user.display_name)}.</h1>
        <p style="color:var(--text-muted); font-size:0.9rem; margin-top:0.2rem;">
          ${aggregates.session_count} sessions • Best ${Math.round(user.best_wpm)} wpm
        </p>
      </div>
      <div>
        <button type="button" class="btn btn-sm" id="home-open-graphs">Graphs</button>
      </div>
    </div>

    <!-- Primary Entry: Playground, Lessons & Learn Code -->
    <div class="mode-launcher-grid">
      <section class="launcher-card" aria-label="Playground">
        <div>
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:0.45rem;">
            <h2 style="font-size:1.2rem; font-weight:700;">Playground</h2>
            <span class="pill">Auto-Adaptive</span>
          </div>
          <p style="color:var(--text-muted); font-size:0.88rem;">
            Distraction-free typing area with time, words, quotes, and code modes that silently adapt to your typing patterns.
          </p>
        </div>
        <div style="display:flex; gap:0.6rem; flex-wrap:wrap;">
          <button type="button" class="btn btn-primary" id="home-open-playground">Open Playground</button>
        </div>
      </section>

      <section class="launcher-card" aria-label="Lessons">
        <div>
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:0.45rem;">
            <h2 style="font-size:1.2rem; font-weight:700;">Lessons</h2>
            <span class="pill pill-accent">${lesson_summary.completed} / ${lesson_summary.total}</span>
          </div>
          <p style="color:var(--text-muted); font-size:0.88rem;">
            Sequential 10-finger curriculum from index anchors (F &amp; J) through Tab, numbers, symbols, and full fluency.
          </p>
        </div>
        <div style="display:flex; gap:0.6rem; flex-wrap:wrap; align-items:center;">
          ${nextLesson ? `
            <button type="button" class="btn btn-primary" id="home-continue-lesson" data-lesson-id="${escapeHtml(nextLesson.id)}">
              ${lesson_summary.completed > 0 ? 'Continue' : 'Start'}
            </button>
          ` : ''}
        </div>
      </section>

      <section class="launcher-card" aria-label="Learn Code">
        <div>
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:0.45rem;">
            <h2 style="font-size:1.2rem; font-weight:700;">Learn Code</h2>
            <span class="pill">8 Languages</span>
          </div>
          <p style="color:var(--text-muted); font-size:0.88rem;">
            Concept-first Python, JS, TS, React, Java, SQL, Bash &amp; PostgreSQL tracks covering fundamentals and DSA.
          </p>
        </div>
        <div style="display:flex; gap:0.6rem; flex-wrap:wrap;">
          <button type="button" class="btn btn-primary" id="home-open-learn-code">Explore Courses</button>
        </div>
      </section>

      <section class="launcher-card" aria-label="Complexities">
        <div>
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:0.45rem;">
            <h2 style="font-size:1.2rem; font-weight:700;">Complexities</h2>
            <span class="pill pill-accent">DSA &amp; Big-O</span>
          </div>
          <p style="color:var(--text-muted); font-size:0.88rem;">
            LeetCode-style DSA problems with pseudocode, time/space intuition, and multi-language solutions to type.
          </p>
        </div>
        <div style="display:flex; gap:0.6rem; flex-wrap:wrap;">
          <button type="button" class="btn btn-primary" id="home-open-complexities">Solve DSA</button>
        </div>
      </section>
    </div>

    <div class="dash-grid">
      <!-- Time Spent Rings -->
      <section class="card span-7" aria-label="Time spent">
        <div class="card-title">Time Spent</div>
        <div style="display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:1.25rem;">
          <div class="rings-row" id="dash-rings"></div>
          <div style="min-inline-size: 135px;">
            <div style="font-size:1.7rem; font-weight:700; font-family:var(--font-mono);">${overallFormatted}</div>
            <div style="font-size:0.8rem; color:var(--text-muted);">Overall practice time</div>
          </div>
        </div>
      </section>

      <!-- Performance -->
      <section class="card span-5" aria-label="Performance">
        <div class="card-title">Performance</div>
        <div class="perf-metrics">
          <div class="metric-box">
            <div class="metric-label">Accuracy</div>
            <div class="metric-value" style="color:var(--accent);">${aggregates.avg_accuracy}%</div>
          </div>
          <div class="metric-box">
            <div class="metric-label">Keyboard Coverage</div>
            <div class="metric-value">${weakness.coverage_pct}%</div>
          </div>
          <div class="metric-box">
            <div class="metric-label">Average Speed</div>
            <div class="metric-value">${aggregates.avg_wpm} <span style="font-size:0.8rem; color:var(--text-muted);">wpm</span></div>
          </div>
          <div class="metric-box">
            <div class="metric-label">Key Mastery</div>
            <div class="metric-value">${weakness.mastery_pct}%</div>
          </div>
        </div>
      </section>

      <!-- Speed Bar Chart -->
      <section class="card span-12" aria-label="Speed">
        <div class="card-title">Speed</div>
        <div id="dash-speed-bars"></div>
      </section>
    </div>
  `;

  container.querySelector('#dash-rings').append(
    createProgressRing({
      labelTop: 'Today',
      seconds: aggregates.today.seconds,
      goalMinutes: user.daily_goal_minutes,
      subLabel: `Goal ${user.daily_goal_minutes}m`,
    }),
    createProgressRing({
      labelTop: 'This week',
      seconds: aggregates.this_week.seconds,
      goalMinutes: user.weekly_goal_minutes,
      subLabel: `Goal ${user.weekly_goal_minutes}m`,
    }),
    createProgressRing({
      labelTop: 'Last week',
      seconds: aggregates.last_week.seconds,
      goalMinutes: user.weekly_goal_minutes,
      subLabel: `Goal ${user.weekly_goal_minutes}m`,
    })
  );

  container.querySelector('#dash-speed-bars').appendChild(
    createSpeedBars([
      { label: 'This week', wpm: aggregates.this_week.avg_wpm },
      { label: 'Last week', wpm: aggregates.last_week.avg_wpm },
      { label: 'Last month', wpm: aggregates.last_month.avg_wpm },
    ])
  );

  container.querySelector('#home-open-playground').addEventListener('click', () => {
    ctx.navigate('practice');
  });
  container.querySelector('#home-open-learn-code').addEventListener('click', () => {
    ctx.navigate('learnCode');
  });
  container.querySelector('#home-open-complexities').addEventListener('click', () => {
    ctx.navigate('complexities');
  });
  container.querySelector('#home-open-graphs').addEventListener('click', () => {
    ctx.navigate('graphs');
  });
  const contBtn = container.querySelector('#home-continue-lesson');
  if (contBtn) {
    contBtn.addEventListener('click', () => {
      ctx.navigate('lessons', { lessonId: contBtn.dataset.lessonId });
    });
  }
}
