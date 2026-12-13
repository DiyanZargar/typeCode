/** Progress Graphs: WPM & Accuracy over time, Before vs After comparisons, and Learned Typing Patterns. */

import { api } from '../api.js';
import { escapeHtml } from '../typingWidget.js';

function buildDualTrendSvg(timeline) {
  const w = 780;
  const h = 210;
  const padX = 36;
  const padY = 20;

  if (!timeline || timeline.length === 0) {
    return `<p style="color:var(--text-muted); padding:2rem 0;">Complete a few typing rounds to plot your speed and accuracy progression over time.</p>`;
  }

  const pts = timeline.length === 1 ? [timeline[0], timeline[0]] : timeline;
  const maxWpm = Math.max(50, ...pts.map((p) => Number(p.wpm) || 0));
  const innerW = w - padX * 2;
  const innerH = h - padY * 2;

  const toWpmXY = (val, idx) => {
    const x = padX + (idx / Math.max(1, pts.length - 1)) * innerW;
    const y = padY + innerH - (Math.min(maxWpm, val) / maxWpm) * innerH;
    return [x, y];
  };

  const toAccXY = (val, idx) => {
    const clamped = Math.max(50, Math.min(100, val));
    const x = padX + (idx / Math.max(1, pts.length - 1)) * innerW;
    const y = padY + innerH - ((clamped - 50) / 50) * innerH;
    return [x, y];
  };

  const smoothPath = (coords) => {
    let d = `M ${coords[0][0].toFixed(1)} ${coords[0][1].toFixed(1)}`;
    for (let i = 1; i < coords.length; i += 1) {
      const [x0, y0] = coords[i - 1];
      const [x1, y1] = coords[i];
      const cx = ((x0 + x1) / 2).toFixed(1);
      d += ` C ${cx} ${y0.toFixed(1)}, ${cx} ${y1.toFixed(1)}, ${x1.toFixed(1)} ${y1.toFixed(1)}`;
    }
    return d;
  };

  const wpmCoords = pts.map((p, i) => toWpmXY(Number(p.wpm) || 0, i));
  const accCoords = pts.map((p, i) => toAccXY(Number(p.accuracy) || 0, i));
  const wpmD = smoothPath(wpmCoords);
  const accD = smoothPath(accCoords);
  const areaD = `${wpmD} L ${(padX + innerW).toFixed(1)} ${(padY + innerH).toFixed(1)} L ${padX} ${(padY + innerH).toFixed(1)} Z`;

  return `
    <svg class="graphs-trend-svg" viewBox="0 0 ${w} ${h}" role="img" aria-label="WPM and Accuracy progression over time">
      <defs>
        <linearGradient id="tc-graph-area" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="var(--accent)" stop-opacity="0.22"/>
          <stop offset="100%" stop-color="var(--accent)" stop-opacity="0"/>
        </linearGradient>
      </defs>
      <line x1="${padX}" y1="${padY}" x2="${w - padX}" y2="${padY}" stroke="var(--border)" stroke-opacity="0.4" stroke-dasharray="3 4"/>
      <line x1="${padX}" y1="${padY + innerH * 0.5}" x2="${w - padX}" y2="${padY + innerH * 0.5}" stroke="var(--border)" stroke-opacity="0.4" stroke-dasharray="3 4"/>
      <line x1="${padX}" y1="${padY + innerH}" x2="${w - padX}" y2="${padY + innerH}" stroke="var(--border)" stroke-opacity="0.7"/>

      <text x="4" y="${padY + 4}" fill="var(--text-sub)" font-size="11" font-family="var(--font-mono)">${Math.round(maxWpm)}</text>
      <text x="4" y="${padY + innerH * 0.5 + 4}" fill="var(--text-sub)" font-size="11" font-family="var(--font-mono)">${Math.round(maxWpm / 2)}</text>
      <text x="4" y="${padY + innerH + 4}" fill="var(--text-sub)" font-size="11" font-family="var(--font-mono)">0</text>

      <text x="${w - padX + 6}" y="${padY + 4}" fill="var(--text-sub)" font-size="10" font-family="var(--font-mono)">100%</text>
      <text x="${w - padX + 6}" y="${padY + innerH + 4}" fill="var(--text-sub)" font-size="10" font-family="var(--font-mono)">50%</text>

      <path d="${areaD}" fill="url(#tc-graph-area)"/>
      <path d="${accD}" fill="none" stroke="var(--success)" stroke-width="1.8" stroke-dasharray="5 4" stroke-opacity="0.85"/>
      <path d="${wpmD}" fill="none" stroke="var(--accent)" stroke-width="2.6" stroke-linecap="round"/>

      ${wpmCoords.map(([cx, cy]) => `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="2.8" fill="var(--accent)"/>`).join('')}
    </svg>
  `;
}

function formatDelta(val, suffix = '') {
  const sign = val > 0 ? '+' : '';
  const color = val > 0 ? 'var(--success)' : val < 0 ? 'var(--error)' : 'var(--text-muted)';
  return `<span style="color:${color}; font-family:var(--font-mono); font-weight:600;">${sign}${val}${suffix}</span>`;
}

export async function renderGraphsView(container, ctx, params = {}) {
  let selectedDays = params.days ?? null;

  async function load() {
    const query = selectedDays ? `?days=${selectedDays}` : '';
    const data = await api.get(`/api/users/${ctx.userId}/analytics${query}`);
    const {
      timeline,
      session_comparison,
      time_comparison,
      weak_keys,
      all_key_stats,
      confusion_pairs,
    } = data;

    const sc = session_comparison;
    const prevW = time_comparison.previous_window;
    const recW = time_comparison.recent_window;
    const maxCmpWpm = Math.max(40, sc.before.avg_wpm, sc.after.avg_wpm, prevW.avg_wpm, recW.avg_wpm);

    // Keys with enough history to display Before -> Now improvement
    const trackedKeys = (weak_keys.length ? weak_keys : all_key_stats).slice(0, 8);

    container.innerHTML = `
      <div class="dash-header">
        <div>
          <h1 style="font-size:1.55rem; font-weight:700;">Progress &amp; Pattern Graphs</h1>
          <p style="color:var(--text-muted); font-size:0.88rem; margin-top:0.2rem;">
            Track your speed, accuracy, before-vs-after gains, and learned typing patterns over time.
          </p>
        </div>

        <div class="mt-group" role="group" aria-label="Timeframe filter">
          <button type="button" class="mt-opt" data-days="" aria-pressed="${selectedDays === null}">All</button>
          <button type="button" class="mt-opt" data-days="7" aria-pressed="${selectedDays === 7}">7d</button>
          <button type="button" class="mt-opt" data-days="20" aria-pressed="${selectedDays === 20}">20d</button>
          <button type="button" class="mt-opt" data-days="30" aria-pressed="${selectedDays === 30}">30d</button>
        </div>
      </div>

      <!-- Main Progression Chart -->
      <section class="card" style="margin-bottom:1.15rem;">
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:0.5rem; margin-bottom:0.75rem;">
          <div class="card-title" style="margin-bottom:0;">Speed &amp; Accuracy Over Time (${timeline.length} tests)</div>
          <div style="display:flex; gap:1rem; font-size:0.78rem; color:var(--text-muted);">
            <span><span style="color:var(--accent);">━━</span> WPM</span>
            <span><span style="color:var(--success);">╌╌</span> Accuracy %</span>
          </div>
        </div>
        ${buildDualTrendSvg(timeline)}
      </section>

      <!-- Before vs After Comparisons -->
      <div class="dash-grid" style="margin-bottom:1.15rem;">
        <section class="card span-6">
          <div class="card-title">Before vs After (${sc.window_size > 0 ? `First ${sc.window_size} vs Latest ${sc.window_size} Tests` : 'Session Comparison'})</div>
          ${sc.window_size > 0 ? `
            <div class="cmp-bars">
              <div class="cmp-row">
                <span class="cmp-lbl">Early (${sc.before.count})</span>
                <div class="cmp-track"><div class="cmp-fill muted" style="inline-size:${Math.round((sc.before.avg_wpm / maxCmpWpm) * 100)}%;"></div></div>
                <span class="cmp-val">${sc.before.avg_wpm} wpm • ${sc.before.avg_accuracy}%</span>
              </div>
              <div class="cmp-row">
                <span class="cmp-lbl">Recent (${sc.after.count})</span>
                <div class="cmp-track"><div class="cmp-fill" style="inline-size:${Math.round((sc.after.avg_wpm / maxCmpWpm) * 100)}%;"></div></div>
                <span class="cmp-val">${sc.after.avg_wpm} wpm • ${sc.after.avg_accuracy}%</span>
              </div>
            </div>
            <div style="display:flex; gap:1.5rem; margin-top:0.9rem; font-size:0.88rem;">
              <span>Speed change: ${formatDelta(sc.wpm_delta, ' wpm')}</span>
              <span>Accuracy change: ${formatDelta(sc.accuracy_delta, '%')}</span>
            </div>
          ` : `<p style="color:var(--text-muted); font-size:0.88rem;">Complete at least 2 sessions to compare early vs recent performance.</p>`}
        </section>

        <section class="card span-6">
          <div class="card-title">Over Time (8–30 Days Ago vs Last 7 Days)</div>
          <div class="cmp-bars">
            <div class="cmp-row">
              <span class="cmp-lbl">8–30d ago (${prevW.count})</span>
              <div class="cmp-track"><div class="cmp-fill muted" style="inline-size:${Math.max(4, Math.round((prevW.avg_wpm / maxCmpWpm) * 100))}%;"></div></div>
              <span class="cmp-val">${prevW.avg_wpm} wpm • ${prevW.avg_accuracy}%</span>
            </div>
            <div class="cmp-row">
              <span class="cmp-lbl">Last 7d (${recW.count})</span>
              <div class="cmp-track"><div class="cmp-fill" style="inline-size:${Math.max(4, Math.round((recW.avg_wpm / maxCmpWpm) * 100))}%;"></div></div>
              <span class="cmp-val">${recW.avg_wpm} wpm • ${recW.avg_accuracy}%</span>
            </div>
          </div>
          <div style="display:flex; gap:1.5rem; margin-top:0.9rem; font-size:0.88rem; color:var(--text-muted);">
            ${prevW.count > 0 && recW.count > 0
              ? `<span>Speed gain: ${formatDelta(Math.round((recW.avg_wpm - prevW.avg_wpm) * 10) / 10, ' wpm')}</span>
                 <span>Accuracy gain: ${formatDelta(Math.round((recW.avg_accuracy - prevW.avg_accuracy) * 10) / 10, '%')}</span>`
              : `<span>Keep practicing across days to compare multi-week gains.</span>`
            }
          </div>
        </section>
      </div>

      <!-- Learned Typing Patterns & Key Improvement -->
      <div class="dash-grid">
        <section class="card span-6">
          <div class="card-title">Weak-Key Improvement (Baseline → Current)</div>
          ${trackedKeys.length ? `
            <table class="data-table">
              <thead>
                <tr>
                  <th scope="col">Key</th>
                  <th scope="col">Accuracy</th>
                  <th scope="col">Latency</th>
                  <th scope="col">Pauses</th>
                </tr>
              </thead>
              <tbody>
                ${trackedKeys.map((k) => {
                  const baseAcc = Math.round(Number(k.baseline_accuracy ?? k.ema_accuracy));
                  const curAcc = Math.round(Number(k.ema_accuracy));
                  const accDiff = curAcc - baseAcc;
                  const baseLat = Math.round(Number(k.baseline_latency_ms ?? k.ema_latency_ms));
                  const curLat = Math.round(Number(k.ema_latency_ms));
                  return `
                    <tr>
                      <td><span class="badge-key">${escapeHtml(k.key_char === ' ' ? 'Space' : k.key_char)}</span></td>
                      <td style="font-family:var(--font-mono);">${baseAcc}% → <strong>${curAcc}%</strong> ${accDiff !== 0 ? formatDelta(accDiff, '%') : ''}</td>
                      <td style="font-family:var(--font-mono);">${baseLat} → ${curLat} ms</td>
                      <td style="font-family:var(--font-mono); color:var(--text-muted);">${k.hesitation_count || 0}</td>
                    </tr>
                  `;
                }).join('')}
              </tbody>
            </table>
          ` : `<p style="color:var(--text-muted); font-size:0.88rem;">Type a few rounds so the system can map your key patterns.</p>`}
        </section>

        <section class="card span-6">
          <div class="card-title">Recurring Substitution Patterns</div>
          ${confusion_pairs.length ? `
            <table class="data-table">
              <thead>
                <tr>
                  <th scope="col">Intended</th>
                  <th scope="col">Typed Instead</th>
                  <th scope="col">Occurrences</th>
                </tr>
              </thead>
              <tbody>
                ${confusion_pairs.slice(0, 10).map((cp) => `
                  <tr>
                    <td><span class="badge-key">${escapeHtml(cp.expected_char === ' ' ? 'Space' : cp.expected_char)}</span></td>
                    <td><span class="badge-key" style="border-color:var(--error); color:var(--error);">${escapeHtml(cp.typed_char === ' ' ? 'Space' : cp.typed_char)}</span></td>
                    <td style="font-family:var(--font-mono);">${cp.error_count}×</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          ` : `<p style="color:var(--text-muted); font-size:0.88rem;">No recurring substitution patterns flagged yet (one-off slips are filtered out automatically).</p>`}
        </section>
      </div>
    `;

    container.querySelectorAll('[data-days]').forEach((btn) => {
      btn.addEventListener('click', () => {
        selectedDays = btn.dataset.days ? Number(btn.dataset.days) : null;
        ctx.setCurrentParams(selectedDays ? { days: selectedDays } : {});
        load();
      });
    });
  }

  await load();
}
