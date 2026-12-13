/** Clear, Visual, Clutter-Free Graphs: Summary KPIs, Hoverable Progression Curves, Heatmap, and Focused Improvement. */

import { api } from '../api.js';
import { KeyboardRenderer } from '../keyboardRenderer.js';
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

function formatDelta(val, suffix = '') {
  const sign = val > 0 ? '+' : '';
  const color = val > 0 ? 'var(--success)' : val < 0 ? 'var(--error)' : 'var(--text-muted)';
  return `<span style="color:${color}; font-family:var(--font-mono); font-weight:600;">${sign}${val}${suffix}</span>`;
}

function buildSpeedAccuracyChart(timeline) {
  const w = 780;
  const h = 215;
  const padX = 42;
  const padY = 22;

  if (!timeline || timeline.length === 0) {
    return `<p style="color:var(--text-muted); padding:1.5rem 0;">Complete a typing round to see your speed and accuracy journey.</p>`;
  }

  const pts = timeline.length === 1 ? [timeline[0], timeline[0]] : timeline;
  const maxWpm = Math.max(60, Math.ceil(Math.max(...pts.map((p) => Number(p.wpm) || 0)) / 10) * 10);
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

  const dots = pts.map((p, i) => {
    const [cx, cy] = wpmCoords[i];
    const tip = `Test #${i + 1}: ${Math.round(p.wpm)} WPM • ${Number(p.accuracy).toFixed(1)}% Acc • ${p.error_chars} errs`;
    return `<circle class="graph-dot" cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="4.5" fill="var(--accent)" stroke="var(--surface)" stroke-width="1.5" data-tip="${escapeHtml(tip)}" style="cursor:pointer;"/>`;
  }).join('');

  return `
    <svg class="graphs-trend-svg" viewBox="0 0 ${w} ${h}" role="img" aria-label="Speed and Accuracy progression">
      <defs>
        <linearGradient id="tc-journey-grad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="var(--accent)" stop-opacity="0.22"/>
          <stop offset="100%" stop-color="var(--accent)" stop-opacity="0"/>
        </linearGradient>
      </defs>
      <line x1="${padX}" y1="${padY}" x2="${w - padX}" y2="${padY}" stroke="var(--border)" stroke-opacity="0.35" stroke-dasharray="3 4"/>
      <line x1="${padX}" y1="${padY + innerH * 0.5}" x2="${w - padX}" y2="${padY + innerH * 0.5}" stroke="var(--border)" stroke-opacity="0.35" stroke-dasharray="3 4"/>
      <line x1="${padX}" y1="${padY + innerH}" x2="${w - padX}" y2="${padY + innerH}" stroke="var(--border)" stroke-opacity="0.7"/>

      <text x="4" y="${padY + 4}" fill="var(--text-sub)" font-size="10" font-family="var(--font-mono)">${maxWpm} wpm</text>
      <text x="4" y="${padY + innerH * 0.5 + 4}" fill="var(--text-sub)" font-size="10" font-family="var(--font-mono)">${Math.round(maxWpm / 2)}</text>
      <text x="4" y="${padY + innerH + 4}" fill="var(--text-sub)" font-size="10" font-family="var(--font-mono)">0</text>

      <text x="${w - padX + 6}" y="${padY + 4}" fill="var(--text-sub)" font-size="10" font-family="var(--font-mono)">100%</text>
      <text x="${w - padX + 6}" y="${padY + innerH + 4}" fill="var(--text-sub)" font-size="10" font-family="var(--font-mono)">50%</text>

      <text x="${padX}" y="${h - 3}" fill="var(--text-sub)" font-size="10">Test #1</text>
      <text x="${w - padX}" y="${h - 3}" text-anchor="end" fill="var(--text-sub)" font-size="10">Latest (#${timeline.length})</text>

      <path d="${areaD}" fill="url(#tc-journey-grad)"/>
      <path d="${accD}" fill="none" stroke="var(--success)" stroke-width="2" stroke-dasharray="5 4" stroke-opacity="0.85"/>
      <path d="${wpmD}" fill="none" stroke="var(--accent)" stroke-width="2.8" stroke-linecap="round"/>
      ${dots}
    </svg>
  `;
}

function buildErrorDropChart(timeline) {
  const w = 520;
  const h = 185;
  const padX = 36;
  const padY = 18;
  if (!timeline || timeline.length === 0) {
    return `<p style="color:var(--text-muted); padding:1.25rem 0;">Complete typing rounds to track mistake reduction.</p>`;
  }

  const pts = timeline.length === 1 ? [timeline[0], timeline[0]] : timeline;
  const rates = pts.map((p) => {
    const tot = Math.max(1, Number(p.total_chars) || 1);
    const err = Math.max(0, Number(p.error_chars) || 0);
    return Math.min(35, Math.round((err / tot) * 1000) / 10);
  });
  const maxRate = Math.max(10, Math.ceil(Math.max(...rates) / 5) * 5);
  const innerW = w - padX * 2;
  const innerH = h - padY * 2;

  const coords = rates.map((r, i) => [
    padX + (i / Math.max(1, pts.length - 1)) * innerW,
    padY + innerH - (r / maxRate) * innerH,
  ]);
  const lineD = smoothPath(coords);
  const areaD = `${lineD} L ${(padX + innerW).toFixed(1)} ${(padY + innerH).toFixed(1)} L ${padX} ${(padY + innerH).toFixed(1)} Z`;

  return `
    <svg class="graphs-trend-svg" viewBox="0 0 ${w} ${h}" role="img" aria-label="Mistake rate over time">
      <defs>
        <linearGradient id="tc-err-grad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="var(--error)" stop-opacity="0.24"/>
          <stop offset="100%" stop-color="var(--error)" stop-opacity="0"/>
        </linearGradient>
      </defs>
      <line x1="${padX}" y1="${padY}" x2="${w - padX}" y2="${padY}" stroke="var(--border)" stroke-opacity="0.35" stroke-dasharray="3 4"/>
      <line x1="${padX}" y1="${padY + innerH}" x2="${w - padX}" y2="${padY + innerH}" stroke="var(--border)" stroke-opacity="0.7"/>
      <text x="4" y="${padY + 4}" fill="var(--text-sub)" font-size="10" font-family="var(--font-mono)">${maxRate}%</text>
      <text x="4" y="${padY + innerH + 4}" fill="var(--text-sub)" font-size="10" font-family="var(--font-mono)">0%</text>
      <path d="${areaD}" fill="url(#tc-err-grad)"/>
      <path d="${lineD}" fill="none" stroke="var(--error)" stroke-width="2.4" stroke-linecap="round"/>
      ${coords.map(([cx, cy], i) => `<circle class="graph-dot" cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="4" fill="var(--error)" stroke="var(--surface)" stroke-width="1.5" data-tip="Test #${i + 1}: ${rates[i]}% error rate" style="cursor:pointer;"/>`).join('')}
    </svg>
  `;
}

function buildKeyImprovementBars(keys) {
  if (!keys || keys.length === 0) {
    return `<p style="color:var(--text-muted); padding:1.25rem 0;">No weak keys flagged yet—keep typing to build your profile.</p>`;
  }
  const subset = keys.slice(0, 6);
  const w = 520;
  const h = 185;
  const padX = 28;
  const baseLine = 152;
  const chartH = 118;
  const colW = (w - padX * 2) / subset.length;

  const bars = subset.map((k, idx) => {
    const baseAcc = Math.max(0, Math.min(100, Number(k.baseline_accuracy ?? k.ema_accuracy)));
    const curAcc = Math.max(0, Math.min(100, Number(k.ema_accuracy)));
    const xCenter = padX + idx * colW + colW / 2;
    const barW = 16;
    const baseH = Math.max(4, (baseAcc / 100) * chartH);
    const curH = Math.max(4, (curAcc / 100) * chartH);
    const lbl = k.key_char === ' ' ? '⎵' : k.key_char;
    const tip = `Key '${lbl}': Baseline ${Math.round(baseAcc)}% → Now ${Math.round(curAcc)}% (${Math.round(k.ema_latency_ms)} ms)`;

    return `
      <g class="graph-dot" data-tip="${escapeHtml(tip)}" style="cursor:pointer;">
        <rect x="${(xCenter - barW - 2).toFixed(1)}" y="${(baseLine - baseH).toFixed(1)}" width="${barW}" height="${baseH.toFixed(1)}" rx="3" fill="var(--text-sub)" fill-opacity="0.7"/>
        <rect x="${(xCenter + 2).toFixed(1)}" y="${(baseLine - curH).toFixed(1)}" width="${barW}" height="${curH.toFixed(1)}" rx="3" fill="var(--accent)"/>
        <text x="${xCenter.toFixed(1)}" y="${baseLine + 16}" text-anchor="middle" fill="var(--text)" font-size="12" font-weight="700" font-family="var(--font-mono)">${escapeHtml(lbl)}</text>
        <text x="${xCenter.toFixed(1)}" y="${(baseLine - Math.max(baseH, curH) - 6).toFixed(1)}" text-anchor="middle" fill="var(--text-muted)" font-size="9" font-family="var(--font-mono)">${Math.round(curAcc)}%</text>
      </g>
    `;
  }).join('');

  return `
    <svg class="graphs-trend-svg" viewBox="0 0 ${w} ${h}" role="img" aria-label="Weak keys baseline vs current accuracy">
      <line x1="${padX}" y1="${baseLine - chartH}" x2="${w - padX}" y2="${baseLine - chartH}" stroke="var(--border)" stroke-opacity="0.35" stroke-dasharray="3 4"/>
      <line x1="${padX}" y1="${baseLine}" x2="${w - padX}" y2="${baseLine}" stroke="var(--border)" stroke-opacity="0.7"/>
      <text x="2" y="${baseLine - chartH + 4}" fill="var(--text-sub)" font-size="9" font-family="var(--font-mono)">100%</text>
      ${bars}
    </svg>
  `;
}

function buildSingleKeyHistorySvg(keyChar, timeline, stat) {
  const points = [];
  for (let i = 0; i < timeline.length; i += 1) {
    const snap = timeline[i].pattern_snapshot?.[keyChar];
    if (snap) points.push({ idx: i + 1, acc: Number(snap.acc), lat: Number(snap.lat) });
  }
  if (points.length === 0 && stat) {
    points.push(
      { idx: 1, acc: Number(stat.baseline_accuracy ?? stat.ema_accuracy), lat: Number(stat.baseline_latency_ms ?? stat.ema_latency_ms) },
      { idx: timeline.length || 2, acc: Number(stat.ema_accuracy), lat: Number(stat.ema_latency_ms) }
    );
  }
  if (points.length === 1) points.push({ ...points[0], idx: points[0].idx + 1 });

  const w = 520;
  const h = 185;
  const padX = 36;
  const padY = 18;
  const innerW = w - padX * 2;
  const innerH = h - padY * 2;
  const maxLat = Math.max(400, ...points.map((p) => p.lat));

  const accCoords = points.map((p, i) => [
    padX + (i / Math.max(1, points.length - 1)) * innerW,
    padY + innerH - ((Math.max(40, Math.min(100, p.acc)) - 40) / 60) * innerH,
  ]);
  const latCoords = points.map((p, i) => [
    padX + (i / Math.max(1, points.length - 1)) * innerW,
    padY + innerH - (Math.min(maxLat, p.lat) / maxLat) * innerH,
  ]);

  return `
    <svg class="graphs-trend-svg" viewBox="0 0 ${w} ${h}" role="img" aria-label="Single key accuracy and speed history">
      <line x1="${padX}" y1="${padY}" x2="${w - padX}" y2="${padY}" stroke="var(--border)" stroke-opacity="0.35" stroke-dasharray="3 4"/>
      <line x1="${padX}" y1="${padY + innerH}" x2="${w - padX}" y2="${padY + innerH}" stroke="var(--border)" stroke-opacity="0.7"/>
      <text x="4" y="${padY + 4}" fill="var(--text-sub)" font-size="10" font-family="var(--font-mono)">100%</text>
      <text x="4" y="${padY + innerH + 4}" fill="var(--text-sub)" font-size="10" font-family="var(--font-mono)">40%</text>
      <text x="${w - padX + 4}" y="${padY + 4}" fill="var(--text-sub)" font-size="9" font-family="var(--font-mono)">${Math.round(maxLat)}ms</text>
      <path d="${smoothPath(latCoords)}" fill="none" stroke="var(--warning)" stroke-width="1.9" stroke-dasharray="4 4"/>
      <path d="${smoothPath(accCoords)}" fill="none" stroke="var(--accent)" stroke-width="2.6" stroke-linecap="round"/>
      ${accCoords.map(([cx, cy], i) => `<circle class="graph-dot" cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="4" fill="var(--accent)" stroke="var(--surface)" stroke-width="1.5" data-tip="Test #${points[i].idx}: ${Math.round(points[i].acc)}% acc • ${Math.round(points[i].lat)} ms" style="cursor:pointer;"/>`).join('')}
    </svg>
  `;
}

export async function renderGraphsView(container, ctx, params = {}) {
  let selectedDays = params.days ?? null;
  let focusedKey = null; // null = All Weaknesses overview; string = specific key

  const tooltip = document.createElement('div');
  tooltip.className = 'graph-tooltip';
  tooltip.hidden = true;
  document.body.appendChild(tooltip);

  function bindTooltips() {
    container.querySelectorAll('[data-tip]').forEach((el) => {
      el.addEventListener('mouseenter', (e) => {
        tooltip.textContent = el.dataset.tip;
        tooltip.hidden = false;
        tooltip.style.left = `${e.clientX + 12}px`;
        tooltip.style.top = `${e.clientY - 28}px`;
      });
      el.addEventListener('mousemove', (e) => {
        tooltip.style.left = `${e.clientX + 12}px`;
        tooltip.style.top = `${e.clientY - 28}px`;
      });
      el.addEventListener('mouseleave', () => {
        tooltip.hidden = true;
      });
    });
  }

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
      weak_bigrams,
      hesitated_words,
    } = data;

    const sc = session_comparison;
    const prevW = time_comparison.previous_window;
    const recW = time_comparison.recent_window;
    const maxCmp = Math.max(40, sc.before.avg_wpm, sc.after.avg_wpm, prevW.avg_wpm, recW.avg_wpm);

    const latestWpm = timeline.length ? Math.round(timeline[timeline.length - 1].wpm) : 0;
    const latestAcc = timeline.length ? Number(timeline[timeline.length - 1].accuracy).toFixed(1) : '100.0';
    const topWeak = weak_keys[0] || null;
    const topConf = confusion_pairs[0] || null;

    const keyByChar = new Map(all_key_stats.map((k) => [k.key_char, k]));
    if (focusedKey && !keyByChar.has(focusedKey)) focusedKey = null;

    // All detected weak keys (or practiced keys) for the scalable dropdown selector
    const dropdownKeys = (weak_keys.length ? weak_keys : all_key_stats).slice(0, 40);
    const wordList = (hesitated_words || []).slice(0, 30);
    const wordByText = new Map(wordList.map((w) => [w.word, w]));

    const focusedStat = focusedKey && !focusedKey.startsWith('word:') ? keyByChar.get(focusedKey) : null;
    const focusedWordObj = focusedKey && focusedKey.startsWith('word:') ? wordByText.get(focusedKey.slice(5)) : null;

    const activeChar = focusedStat ? focusedStat.key_char : null;
    const focusedConfs = activeChar
      ? confusion_pairs.filter((cp) => cp.expected_char === activeChar || cp.typed_char === activeChar)
      : confusion_pairs.slice(0, 4);
    const focusedBigrams = activeChar
      ? weak_bigrams.filter((bg) => bg.bigram.includes(activeChar)).slice(0, 4)
      : [];
    const focusedWords = activeChar
      ? wordList.filter((w) => w.word.includes(activeChar.toLowerCase())).slice(0, 4)
      : wordList.slice(0, 4);

    container.innerHTML = `
      <div class="dash-header">
        <div>
          <h1 style="font-size:1.55rem; font-weight:700;">Your Progress</h1>
          <p style="color:var(--text-muted); font-size:0.88rem; margin-top:0.2rem;">
            How your speed, accuracy, and typing weaknesses are evolving over time.
          </p>
        </div>

        <div class="mt-group" role="group" aria-label="Timeframe filter">
          <button type="button" class="mt-opt" data-days="" aria-pressed="${selectedDays === null}">All</button>
          <button type="button" class="mt-opt" data-days="7" aria-pressed="${selectedDays === 7}">7d</button>
          <button type="button" class="mt-opt" data-days="20" aria-pressed="${selectedDays === 20}">20d</button>
          <button type="button" class="mt-opt" data-days="30" aria-pressed="${selectedDays === 30}">30d</button>
        </div>
      </div>

      <!-- 3 Clear Headline Takeaways -->
      <div class="graphs-kpi-strip">
        <div class="card kpi-card">
          <span class="card-title" style="margin-bottom:0.15rem;">Latest Speed</span>
          <span class="kpi-big" style="color:var(--accent);">${latestWpm} <span style="font-size:0.9rem;">wpm</span></span>
          <span class="kpi-note">${sc.window_size > 0 ? `${formatDelta(sc.wpm_delta, ' wpm')} vs your early tests` : 'Complete 2+ tests to compare'}</span>
        </div>
        <div class="card kpi-card">
          <span class="card-title" style="margin-bottom:0.15rem;">Latest Accuracy</span>
          <span class="kpi-big">${latestAcc}%</span>
          <span class="kpi-note">${sc.window_size > 0 ? `${formatDelta(sc.accuracy_delta, '%')} vs your early tests` : 'Accuracy tracked per key'}</span>
        </div>
        <div class="card kpi-card">
          <span class="card-title" style="margin-bottom:0.15rem;">Top Pattern Detected</span>
          <span class="kpi-big" style="font-size:1.25rem; line-height:1.35;">
            ${topConf ? `'${escapeHtml(topConf.expected_char)}' → '${escapeHtml(topConf.typed_char)}' (${topConf.error_count}×)`
              : topWeak ? `Key '${escapeHtml(topWeak.key_char)}' (${Math.round(topWeak.ema_latency_ms)} ms)`
              : 'Steady & balanced'}
          </span>
          <span class="kpi-note">${topWeak ? `Playground automatically targets this for you` : 'No recurring error patterns yet'}</span>
        </div>
      </div>

      <!-- Graph 1: Speed & Accuracy Journey -->
      <section class="card" style="margin-bottom:1.15rem;">
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:0.5rem; margin-bottom:0.5rem;">
          <div>
            <div class="card-title" style="margin-bottom:0.1rem;">Speed &amp; Accuracy Over Time</div>
            <p style="font-size:0.8rem; color:var(--text-muted);">Hover any dot to inspect that round. Solid line = WPM, dashed green = Accuracy %.</p>
          </div>
          <span class="pill">${timeline.length} tests</span>
        </div>
        ${buildSpeedAccuracyChart(timeline)}
      </section>

      <!-- Row 2: Mistake Reduction + Before vs After -->
      <div class="dash-grid" style="margin-bottom:1.15rem;">
        <section class="card span-6">
          <div class="card-title" style="margin-bottom:0.15rem;">Mistakes Dropping Over Time</div>
          <p style="font-size:0.8rem; color:var(--text-muted); margin-bottom:0.65rem;">Percentage of mistyped characters per round (lower is better).</p>
          ${buildErrorDropChart(timeline)}
        </section>

        <section class="card span-6">
          <div class="card-title" style="margin-bottom:0.15rem;">Before vs After Comparison</div>
          <p style="font-size:0.8rem; color:var(--text-muted); margin-bottom:0.85rem;">How your early tests compare with your latest tests and recent days.</p>

          <div class="cmp-bars">
            ${sc.window_size > 0 ? `
              <div class="cmp-row">
                <span class="cmp-lbl">First ${sc.window_size} tests</span>
                <div class="cmp-track"><div class="cmp-fill muted" style="inline-size:${Math.round((sc.before.avg_wpm / maxCmp) * 100)}%;"></div></div>
                <span class="cmp-val">${sc.before.avg_wpm} wpm • ${sc.before.avg_accuracy}%</span>
              </div>
              <div class="cmp-row">
                <span class="cmp-lbl">Latest ${sc.window_size} tests</span>
                <div class="cmp-track"><div class="cmp-fill" style="inline-size:${Math.round((sc.after.avg_wpm / maxCmp) * 100)}%;"></div></div>
                <span class="cmp-val">${sc.after.avg_wpm} wpm • ${sc.after.avg_accuracy}%</span>
              </div>
            ` : ''}
            <div class="cmp-row">
              <span class="cmp-lbl">8–30d ago (${prevW.count})</span>
              <div class="cmp-track"><div class="cmp-fill muted" style="inline-size:${Math.max(4, Math.round((prevW.avg_wpm / maxCmp) * 100))}%;"></div></div>
              <span class="cmp-val">${prevW.avg_wpm} wpm • ${prevW.avg_accuracy}%</span>
            </div>
            <div class="cmp-row">
              <span class="cmp-lbl">Last 7d (${recW.count})</span>
              <div class="cmp-track"><div class="cmp-fill" style="inline-size:${Math.max(4, Math.round((recW.avg_wpm / maxCmp) * 100))}%;"></div></div>
              <span class="cmp-val">${recW.avg_wpm} wpm • ${recW.avg_accuracy}%</span>
            </div>
          </div>
        </section>
      </div>

      <!-- Section 3: Visual Keyboard Heatmap + Scalable Weakness Dropdown (Zero UI Bloat!) -->
      <section class="card">
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:0.75rem; margin-bottom:1rem;">
          <div>
            <div class="card-title" style="margin-bottom:0.15rem;">Weakness Map &amp; Improvement</div>
            <p style="font-size:0.82rem; color:var(--text-muted);">
              Choose any weakness from the dropdown or click a key on the keyboard to inspect its progress.
            </p>
          </div>

          <div style="display:flex; align-items:center; gap:0.5rem; flex-wrap:wrap;">
            <label for="weakness-focus-select" class="visually-hidden">Filter weakness graph</label>
            <select id="weakness-focus-select" class="select" style="inline-size:auto; min-inline-size:210px; padding:0.4rem 0.7rem; font-size:0.85rem;">
              <option value="" ${focusedKey === null ? 'selected' : ''}>All Weaknesses (Overview)</option>
              ${dropdownKeys.length ? `
                <optgroup label="Keys &amp; Substitutions">
                  ${dropdownKeys.map((k) => {
                    const conf = confusion_pairs.find((cp) => cp.expected_char === k.key_char);
                    const lbl = conf
                      ? `Key '${k.key_char}' → '${conf.typed_char}' (${conf.error_count}×)`
                      : `Key '${k.key_char === ' ' ? 'Space' : k.key_char}' (${Math.round(k.ema_accuracy)}% • ${Math.round(k.ema_latency_ms)}ms)`;
                    return `<option value="${escapeHtml(k.key_char)}" ${focusedKey === k.key_char ? 'selected' : ''}>${escapeHtml(lbl)}</option>`;
                  }).join('')}
                </optgroup>
              ` : ''}
              ${wordList.length ? `
                <optgroup label="Words with Pauses">
                  ${wordList.map((w) => {
                    const val = `word:${w.word}`;
                    return `<option value="${escapeHtml(val)}" ${focusedKey === val ? 'selected' : ''}>Word "${escapeHtml(w.word)}" (${w.pause_count} pauses • ${Math.round(w.ema_latency_ms)}ms)</option>`;
                  }).join('')}
                </optgroup>
              ` : ''}
            </select>

            ${focusedStat ? `<button type="button" class="btn btn-primary btn-sm" id="btn-practice-key" data-key="${escapeHtml(focusedStat.key_char)}">Practice '${escapeHtml(focusedStat.key_char)}'</button>` : ''}
            ${focusedWordObj ? `<button type="button" class="btn btn-primary btn-sm" id="btn-practice-key" data-key="${escapeHtml(focusedWordObj.word.split('').join(','))}">Practice Word</button>` : ''}
          </div>
        </div>

        <div class="dash-grid" style="align-items:center;">
          <div class="span-6" id="graphs-heatmap-mount"></div>

          <div class="span-6">
            ${focusedStat ? `
              <div style="margin-bottom:0.5rem;">
                <strong>Key '${escapeHtml(focusedStat.key_char === ' ' ? 'Space' : focusedStat.key_char)}' Improvement</strong>
                <span style="font-size:0.82rem; color:var(--text-muted); margin-left:0.5rem;">
                  ${Math.round(focusedStat.baseline_accuracy ?? focusedStat.ema_accuracy)}% → ${Math.round(focusedStat.ema_accuracy)}% acc •
                  ${Math.round(focusedStat.baseline_latency_ms ?? focusedStat.ema_latency_ms)} → ${Math.round(focusedStat.ema_latency_ms)} ms •
                  ${focusedStat.hesitation_count || 0} pauses
                </span>
              </div>
              ${buildSingleKeyHistorySvg(focusedStat.key_char, timeline, focusedStat)}
            ` : focusedWordObj ? `
              <div style="margin-bottom:0.5rem;">
                <strong>Word "${escapeHtml(focusedWordObj.word)}" Key Breakdown</strong>
                <span style="font-size:0.82rem; color:var(--text-muted); margin-left:0.5rem;">
                  ${focusedWordObj.pause_count} pauses • ${Math.round(focusedWordObj.baseline_latency_ms)} → ${Math.round(focusedWordObj.ema_latency_ms)} ms
                </span>
              </div>
              ${buildKeyImprovementBars(Array.from(new Set(focusedWordObj.word.split(''))).map((ch) => keyByChar.get(ch)).filter(Boolean))}
            ` : `
              <div style="margin-bottom:0.5rem;">
                <strong>Baseline vs Current Accuracy on Top Weak Keys</strong>
                <span style="font-size:0.82rem; color:var(--text-muted); margin-left:0.5rem;">Gray = start • Highlighted = now</span>
              </div>
              ${buildKeyImprovementBars(dropdownKeys)}
            `}
          </div>
        </div>

        <!-- Compact Takeaways Strip (Top Substitutions + Paused Words as Clean Chips) -->
        <div style="display:flex; flex-wrap:wrap; gap:1.25rem; margin-top:1rem; padding-top:0.85rem; border-top:1px solid var(--border); font-size:0.82rem;">
          <div style="display:flex; align-items:center; gap:0.45rem; flex-wrap:wrap;">
            <span style="color:var(--text-muted);">Substitutions:</span>
            ${focusedConfs.length
              ? focusedConfs.map((cp) => `<span class="pill pill-error">'${escapeHtml(cp.expected_char)}' → '${escapeHtml(cp.typed_char)}' (${cp.error_count}×)</span>`).join('')
              : `<span style="color:var(--text-sub);">None flagged</span>`}
          </div>

          <div style="display:flex; align-items:center; gap:0.45rem; flex-wrap:wrap;">
            <span style="color:var(--text-muted);">Words with pauses:</span>
            ${focusedWords.length
              ? focusedWords.map((w) => `<span class="pill">"${escapeHtml(w.word)}" (${Math.round(w.ema_latency_ms)}ms)</span>`).join('')
              : `<span style="color:var(--text-sub);">None flagged</span>`}
          </div>

          ${focusedBigrams.length ? `
            <div style="display:flex; align-items:center; gap:0.45rem; flex-wrap:wrap;">
              <span style="color:var(--text-muted);">Slow pairs:</span>
              ${focusedBigrams.map((bg) => `<span class="pill">${escapeHtml(bg.bigram)} (${Math.round(bg.ema_latency_ms)}ms)</span>`).join('')}
            </div>
          ` : ''}
        </div>
      </section>
    `;

    // Render interactive mini keyboard heatmap reusing KeyboardRenderer
    const kb = new KeyboardRenderer(ctx.config.keyboard_layout);
    kb.render(container.querySelector('#graphs-heatmap-mount'), {
      handMode: 'off',
      heatmapStats: all_key_stats,
      selectedKey: activeChar,
      onKeyClick: (ch, st) => {
        if (!st) {
          ctx.toast(`No typing data yet for '${ch === ' ' ? 'Space' : ch}'`);
          return;
        }
        focusedKey = focusedKey === ch ? null : ch;
        load();
      },
    });

    container.querySelectorAll('[data-days]').forEach((btn) => {
      btn.addEventListener('click', () => {
        selectedDays = btn.dataset.days ? Number(btn.dataset.days) : null;
        ctx.setCurrentParams(selectedDays ? { days: selectedDays } : {});
        load();
      });
    });

    container.querySelector('#weakness-focus-select').addEventListener('change', (e) => {
      focusedKey = e.target.value || null;
      load();
    });

    const practiceBtn = container.querySelector('#btn-practice-key');
    if (practiceBtn) {
      practiceBtn.addEventListener('click', () => {
        const keys = practiceBtn.dataset.key.split(',').filter(Boolean);
        ctx.navigate('practice', { mode: 'words', focusKeys: keys });
      });
    }

    bindTooltips();
  }

  await load();

  return () => {
    tooltip.remove();
  };
}
