/** Multiple Progress Graphs: Speed/Accuracy Trend, Weakness Error-Rate Trend, Weak-Key Before->Now Graph, and Period Comparisons. */

import { api } from '../api.js';
import { escapeHtml } from '../typingWidget.js';

function smoothPath(coords) {
  if (coords.length < 2) return '';
  let d = `M ${coords[0][0].toFixed(1)} ${coords[0][1].toFixed(1)}`;
  for (let i = 1; i < coords.length; i += 1) {
    const [x0, y0] = coords[i - 1];
    const [x1, y1] = coords[i];
    const cx = ((x0 + x1) / 2).toFixed(1);
    d += ` C ${cx} ${y0.toFixed(1)}, ${cx} ${y1.toFixed(1)}, ${x1.toFixed(1)} ${y1.toFixed(1)}`;
  }
  return d;
}

function buildDualTrendSvg(timeline) {
  const w = 520;
  const h = 190;
  const padX = 34;
  const padY = 18;

  if (!timeline || timeline.length === 0) {
    return `<p style="color:var(--text-muted); padding:1.5rem 0;">Complete typing rounds to plot speed and accuracy.</p>`;
  }

  const pts = timeline.length === 1 ? [timeline[0], timeline[0]] : timeline;
  const maxWpm = Math.max(50, ...pts.map((p) => Number(p.wpm) || 0));
  const innerW = w - padX * 2;
  const innerH = h - padY * 2;

  const wpmCoords = pts.map((p, i) => [
    padX + (i / Math.max(1, pts.length - 1)) * innerW,
    padY + innerH - (Math.min(maxWpm, Number(p.wpm) || 0) / maxWpm) * innerH,
  ]);
  const accCoords = pts.map((p, i) => {
    const acc = Math.max(50, Math.min(100, Number(p.accuracy) || 0));
    return [
      padX + (i / Math.max(1, pts.length - 1)) * innerW,
      padY + innerH - ((acc - 50) / 50) * innerH,
    ];
  });

  const wpmD = smoothPath(wpmCoords);
  const accD = smoothPath(accCoords);
  const areaD = `${wpmD} L ${(padX + innerW).toFixed(1)} ${(padY + innerH).toFixed(1)} L ${padX} ${(padY + innerH).toFixed(1)} Z`;

  return `
    <svg class="graphs-trend-svg" viewBox="0 0 ${w} ${h}" role="img" aria-label="Speed and accuracy over time">
      <defs>
        <linearGradient id="tc-graph-area" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="var(--accent)" stop-opacity="0.22"/>
          <stop offset="100%" stop-color="var(--accent)" stop-opacity="0"/>
        </linearGradient>
      </defs>
      <line x1="${padX}" y1="${padY}" x2="${w - padX}" y2="${padY}" stroke="var(--border)" stroke-opacity="0.4" stroke-dasharray="3 4"/>
      <line x1="${padX}" y1="${padY + innerH * 0.5}" x2="${w - padX}" y2="${padY + innerH * 0.5}" stroke="var(--border)" stroke-opacity="0.4" stroke-dasharray="3 4"/>
      <line x1="${padX}" y1="${padY + innerH}" x2="${w - padX}" y2="${padY + innerH}" stroke="var(--border)" stroke-opacity="0.7"/>
      <text x="4" y="${padY + 4}" fill="var(--text-sub)" font-size="10" font-family="var(--font-mono)">${Math.round(maxWpm)}</text>
      <text x="4" y="${padY + innerH + 4}" fill="var(--text-sub)" font-size="10" font-family="var(--font-mono)">0</text>
      <text x="${w - padX + 5}" y="${padY + 4}" fill="var(--text-sub)" font-size="10" font-family="var(--font-mono)">100%</text>
      <text x="${w - padX + 5}" y="${padY + innerH + 4}" fill="var(--text-sub)" font-size="10" font-family="var(--font-mono)">50%</text>
      <path d="${areaD}" fill="url(#tc-graph-area)"/>
      <path d="${accD}" fill="none" stroke="var(--success)" stroke-width="1.8" stroke-dasharray="5 4" stroke-opacity="0.85"/>
      <path d="${wpmD}" fill="none" stroke="var(--accent)" stroke-width="2.5" stroke-linecap="round"/>
      ${wpmCoords.map(([cx, cy]) => `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="2.6" fill="var(--accent)"/>`).join('')}
    </svg>
  `;
}

function buildErrorTrendSvg(timeline) {
  const w = 520;
  const h = 190;
  const padX = 34;
  const padY = 18;

  if (!timeline || timeline.length === 0) {
    return `<p style="color:var(--text-muted); padding:1.5rem 0;">Complete typing rounds to plot error-rate improvement.</p>`;
  }

  const pts = timeline.length === 1 ? [timeline[0], timeline[0]] : timeline;
  const errRates = pts.map((p) => {
    const total = Math.max(1, Number(p.total_chars) || 1);
    const errs = Math.max(0, Number(p.error_chars) || 0);
    return Math.min(40, Math.round((errs / total) * 1000) / 10);
  });
  const maxErr = Math.max(10, ...errRates);
  const innerW = w - padX * 2;
  const innerH = h - padY * 2;

  const coords = errRates.map((rate, i) => [
    padX + (i / Math.max(1, pts.length - 1)) * innerW,
    padY + innerH - (rate / maxErr) * innerH,
  ]);
  const lineD = smoothPath(coords);
  const areaD = `${lineD} L ${(padX + innerW).toFixed(1)} ${(padY + innerH).toFixed(1)} L ${padX} ${(padY + innerH).toFixed(1)} Z`;

  return `
    <svg class="graphs-trend-svg" viewBox="0 0 ${w} ${h}" role="img" aria-label="Weakness error rate over time">
      <defs>
        <linearGradient id="tc-err-area" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="var(--error)" stop-opacity="0.25"/>
          <stop offset="100%" stop-color="var(--error)" stop-opacity="0"/>
        </linearGradient>
      </defs>
      <line x1="${padX}" y1="${padY}" x2="${w - padX}" y2="${padY}" stroke="var(--border)" stroke-opacity="0.4" stroke-dasharray="3 4"/>
      <line x1="${padX}" y1="${padY + innerH * 0.5}" x2="${w - padX}" y2="${padY + innerH * 0.5}" stroke="var(--border)" stroke-opacity="0.4" stroke-dasharray="3 4"/>
      <line x1="${padX}" y1="${padY + innerH}" x2="${w - padX}" y2="${padY + innerH}" stroke="var(--border)" stroke-opacity="0.7"/>
      <text x="4" y="${padY + 4}" fill="var(--text-sub)" font-size="10" font-family="var(--font-mono)">${Math.round(maxErr)}%</text>
      <text x="4" y="${padY + innerH + 4}" fill="var(--text-sub)" font-size="10" font-family="var(--font-mono)">0%</text>
      <path d="${areaD}" fill="url(#tc-err-area)"/>
      <path d="${lineD}" fill="none" stroke="var(--error)" stroke-width="2.4" stroke-linecap="round"/>
      ${coords.map(([cx, cy]) => `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="2.6" fill="var(--error)"/>`).join('')}
    </svg>
  `;
}

function buildWeakKeyImprovementSvg(keys) {
  if (!keys || keys.length === 0) {
    return `<p style="color:var(--text-muted); padding:1.5rem 0;">No weak-key patterns recorded yet. Keep typing in Playground or Lessons.</p>`;
  }

  const subset = keys.slice(0, 8);
  const w = 520;
  const h = 210;
  const padX = 28;
  const baseLine = 174;
  const chartH = 138;
  const colW = (w - padX * 2) / subset.length;

  const bars = subset.map((k, idx) => {
    const baseAcc = Math.max(0, Math.min(100, Number(k.baseline_accuracy ?? k.ema_accuracy)));
    const curAcc = Math.max(0, Math.min(100, Number(k.ema_accuracy)));
    const xCenter = padX + idx * colW + colW / 2;
    const barW = Math.min(16, colW * 0.28);

    const baseH = Math.max(4, (baseAcc / 100) * chartH);
    const curH = Math.max(4, (curAcc / 100) * chartH);
    const label = k.key_char === ' ' ? '⎵' : k.key_char;

    return `
      <g>
        <rect x="${(xCenter - barW - 2).toFixed(1)}" y="${(baseLine - baseH).toFixed(1)}" width="${barW}" height="${baseH.toFixed(1)}" rx="3" fill="var(--text-sub)" fill-opacity="0.7"/>
        <rect x="${(xCenter + 2).toFixed(1)}" y="${(baseLine - curH).toFixed(1)}" width="${barW}" height="${curH.toFixed(1)}" rx="3" fill="${curAcc >= baseAcc ? 'var(--accent)' : 'var(--warning)'}"/>
        <text x="${xCenter.toFixed(1)}" y="${baseLine + 16}" text-anchor="middle" fill="var(--text)" font-size="12" font-weight="600" font-family="var(--font-mono)">${escapeHtml(label)}</text>
        <text x="${xCenter.toFixed(1)}" y="${(baseLine - Math.max(baseH, curH) - 6).toFixed(1)}" text-anchor="middle" fill="var(--text-muted)" font-size="9" font-family="var(--font-mono)">${Math.round(curAcc)}%</text>
      </g>
    `;
  }).join('');

  return `
    <svg class="graphs-trend-svg" viewBox="0 0 ${w} ${h}" role="img" aria-label="Weak key baseline versus current accuracy">
      <line x1="${padX}" y1="${baseLine - chartH}" x2="${w - padX}" y2="${baseLine - chartH}" stroke="var(--border)" stroke-opacity="0.4" stroke-dasharray="3 4"/>
      <line x1="${padX}" y1="${baseLine - chartH * 0.5}" x2="${w - padX}" y2="${baseLine - chartH * 0.5}" stroke="var(--border)" stroke-opacity="0.4" stroke-dasharray="3 4"/>
      <line x1="${padX}" y1="${baseLine}" x2="${w - padX}" y2="${baseLine}" stroke="var(--border)" stroke-opacity="0.75"/>
      <text x="2" y="${baseLine - chartH + 4}" fill="var(--text-sub)" font-size="9" font-family="var(--font-mono)">100%</text>
      <text x="2" y="${baseLine - chartH * 0.5 + 4}" fill="var(--text-sub)" font-size="9" font-family="var(--font-mono)">50%</text>
      ${bars}
    </svg>
  `;
}

function buildComparisonBarsSvg(sc, tc) {
  const groups = [
    { label: `First ${sc.window_size || 0}`, wpm: sc.before.avg_wpm, acc: sc.before.avg_accuracy, muted: true },
    { label: `Latest ${sc.window_size || 0}`, wpm: sc.after.avg_wpm, acc: sc.after.avg_accuracy, muted: false },
    { label: '8-30d Ago', wpm: tc.previous_window.avg_wpm, acc: tc.previous_window.avg_accuracy, muted: true },
    { label: 'Last 7d', wpm: tc.recent_window.avg_wpm, acc: tc.recent_window.avg_accuracy, muted: false },
  ];

  const w = 520;
  const h = 210;
  const padX = 30;
  const baseLine = 172;
  const chartH = 134;
  const maxWpm = Math.max(50, ...groups.map((g) => g.wpm || 0));
  const colW = (w - padX * 2) / groups.length;

  const bars = groups.map((g, idx) => {
    const xCenter = padX + idx * colW + colW / 2;
    const barW = 22;
    const wpmH = Math.max(4, ((g.wpm || 0) / maxWpm) * chartH);
    const accH = Math.max(4, ((g.acc || 0) / 100) * chartH);
    return `
      <g>
        <rect x="${(xCenter - barW - 3).toFixed(1)}" y="${(baseLine - wpmH).toFixed(1)}" width="${barW}" height="${wpmH.toFixed(1)}" rx="4" fill="${g.muted ? 'var(--text-sub)' : 'var(--accent)'}"/>
        <rect x="${(xCenter + 3).toFixed(1)}" y="${(baseLine - accH).toFixed(1)}" width="${barW}" height="${accH.toFixed(1)}" rx="4" fill="${g.muted ? 'var(--border)' : 'var(--success)'}" fill-opacity="0.85"/>
        <text x="${xCenter.toFixed(1)}" y="${baseLine + 16}" text-anchor="middle" fill="var(--text-muted)" font-size="11">${escapeHtml(g.label)}</text>
        <text x="${(xCenter - barW / 2 - 3).toFixed(1)}" y="${(baseLine - wpmH - 5).toFixed(1)}" text-anchor="middle" fill="var(--text)" font-size="9" font-family="var(--font-mono)">${Math.round(g.wpm)}</text>
        <text x="${(xCenter + barW / 2 + 3).toFixed(1)}" y="${(baseLine - accH - 5).toFixed(1)}" text-anchor="middle" fill="var(--text-muted)" font-size="9" font-family="var(--font-mono)">${Math.round(g.acc)}%</text>
      </g>
    `;
  }).join('');

  return `
    <svg class="graphs-trend-svg" viewBox="0 0 ${w} ${h}" role="img" aria-label="Before vs after comparison graph">
      <line x1="${padX}" y1="${baseLine}" x2="${w - padX}" y2="${baseLine}" stroke="var(--border)" stroke-opacity="0.75"/>
      ${bars}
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
    const trackedKeys = (weak_keys.length ? weak_keys : all_key_stats).slice(0, 8);

    container.innerHTML = `
      <div class="dash-header">
        <div>
          <h1 style="font-size:1.55rem; font-weight:700;">Progress &amp; Weakness Graphs</h1>
          <p style="color:var(--text-muted); font-size:0.88rem; margin-top:0.2rem;">
            Speed, accuracy, error reduction, weak-key improvement, and before-vs-after comparisons.
          </p>
        </div>

        <div class="mt-group" role="group" aria-label="Timeframe filter">
          <button type="button" class="mt-opt" data-days="" aria-pressed="${selectedDays === null}">All</button>
          <button type="button" class="mt-opt" data-days="7" aria-pressed="${selectedDays === 7}">7d</button>
          <button type="button" class="mt-opt" data-days="20" aria-pressed="${selectedDays === 20}">20d</button>
          <button type="button" class="mt-opt" data-days="30" aria-pressed="${selectedDays === 30}">30d</button>
        </div>
      </div>

      <!-- Row 1: Two Time-Series Graphs -->
      <div class="dash-grid" style="margin-bottom:1.15rem;">
        <section class="card span-6">
          <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:0.5rem; margin-bottom:0.65rem;">
            <div class="card-title" style="margin-bottom:0;">1. Speed &amp; Accuracy (${timeline.length} tests)</div>
            <div style="display:flex; gap:0.75rem; font-size:0.74rem; color:var(--text-muted);">
              <span><span style="color:var(--accent);">━━</span> WPM</span>
              <span><span style="color:var(--success);">╌╌</span> Acc %</span>
            </div>
          </div>
          ${buildDualTrendSvg(timeline)}
        </section>

        <section class="card span-6">
          <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:0.5rem; margin-bottom:0.65rem;">
            <div class="card-title" style="margin-bottom:0;">2. Mistake Rate Trend Over Time</div>
            <div style="font-size:0.74rem; color:var(--text-muted);">
              <span style="color:var(--error);">━━</span> Error % per test
            </div>
          </div>
          ${buildErrorTrendSvg(timeline)}
        </section>
      </div>

      <!-- Row 2: Weak-Key Improvement Graph & Before-vs-After Comparison Graph -->
      <div class="dash-grid" style="margin-bottom:1.15rem;">
        <section class="card span-6">
          <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:0.5rem; margin-bottom:0.65rem;">
            <div class="card-title" style="margin-bottom:0;">3. Weak-Key Improvement (Before vs Now)</div>
            <div style="display:flex; gap:0.75rem; font-size:0.74rem; color:var(--text-muted);">
              <span><span style="color:var(--text-sub);">■</span> Baseline</span>
              <span><span style="color:var(--accent);">■</span> Current</span>
            </div>
          </div>
          ${buildWeakKeyImprovementSvg(trackedKeys)}
        </section>

        <section class="card span-6">
          <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:0.5rem; margin-bottom:0.65rem;">
            <div class="card-title" style="margin-bottom:0;">4. Before vs After Comparison</div>
            <div style="display:flex; gap:0.75rem; font-size:0.74rem; color:var(--text-muted);">
              <span><span style="color:var(--accent);">■</span> WPM</span>
              <span><span style="color:var(--success);">■</span> Acc %</span>
            </div>
          </div>
          ${buildComparisonBarsSvg(sc, time_comparison)}
          ${sc.window_size > 0 ? `
            <div style="display:flex; gap:1.25rem; margin-top:0.5rem; font-size:0.82rem; color:var(--text-muted);">
              <span>Session gain: ${formatDelta(sc.wpm_delta, ' wpm')}, ${formatDelta(sc.accuracy_delta, '%')}</span>
            </div>
          ` : ''}
        </section>
      </div>

      <!-- Row 3: Learned Substitutions & Hesitation Details -->
      <div class="dash-grid">
        <section class="card span-6">
          <div class="card-title">Weak-Key Metrics &amp; Pauses</div>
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
                  <th scope="col">Count</th>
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
          ` : `<p style="color:var(--text-muted); font-size:0.88rem;">No recurring substitution patterns flagged yet.</p>`}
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
