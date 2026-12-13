/** Comprehensive Interactive Graphs: Overview + Individual Key/Substitution/Word-Pause Focus. */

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
  const h = 200;
  const padX = 28;
  const baseLine = 166;
  const chartH = 130;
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
  const h = 200;
  const padX = 30;
  const baseLine = 164;
  const chartH = 128;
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

function buildSingleKeyHistorySvg(keyChar, timeline, fallbackKeyStat) {
  const points = [];
  for (const s of timeline) {
    const snap = s.pattern_snapshot?.[keyChar];
    if (snap) {
      points.push({ acc: Number(snap.acc), lat: Number(snap.lat) });
    }
  }
  if (points.length === 0 && fallbackKeyStat) {
    points.push(
      { acc: Number(fallbackKeyStat.baseline_accuracy ?? fallbackKeyStat.ema_accuracy), lat: Number(fallbackKeyStat.baseline_latency_ms ?? fallbackKeyStat.ema_latency_ms) },
      { acc: Number(fallbackKeyStat.ema_accuracy), lat: Number(fallbackKeyStat.ema_latency_ms) }
    );
  }
  if (points.length === 1) {
    points.push(points[0]);
  }

  const w = 520;
  const h = 195;
  const padX = 36;
  const padY = 18;
  const innerW = w - padX * 2;
  const innerH = h - padY * 2;
  const maxLat = Math.max(400, ...points.map((p) => p.lat));

  const accCoords = points.map((p, i) => [
    padX + (i / Math.max(1, points.length - 1)) * innerW,
    padY + innerH - (Math.max(40, Math.min(100, p.acc)) - 40) / 60 * innerH,
  ]);
  const latCoords = points.map((p, i) => [
    padX + (i / Math.max(1, points.length - 1)) * innerW,
    padY + innerH - (Math.min(maxLat, p.lat) / maxLat) * innerH,
  ]);

  const accD = smoothPath(accCoords);
  const latD = smoothPath(latCoords);

  return `
    <svg class="graphs-trend-svg" viewBox="0 0 ${w} ${h}" role="img" aria-label="Single key accuracy and latency trend">
      <line x1="${padX}" y1="${padY}" x2="${w - padX}" y2="${padY}" stroke="var(--border)" stroke-opacity="0.4" stroke-dasharray="3 4"/>
      <line x1="${padX}" y1="${padY + innerH}" x2="${w - padX}" y2="${padY + innerH}" stroke="var(--border)" stroke-opacity="0.7"/>
      <text x="4" y="${padY + 4}" fill="var(--text-sub)" font-size="10" font-family="var(--font-mono)">100%</text>
      <text x="4" y="${padY + innerH + 4}" fill="var(--text-sub)" font-size="10" font-family="var(--font-mono)">40%</text>
      <text x="${w - padX + 4}" y="${padY + 4}" fill="var(--text-sub)" font-size="9" font-family="var(--font-mono)">${Math.round(maxLat)}ms</text>
      <text x="${w - padX + 4}" y="${padY + innerH + 4}" fill="var(--text-sub)" font-size="9" font-family="var(--font-mono)">0ms</text>
      <path d="${latD}" fill="none" stroke="var(--warning)" stroke-width="1.9" stroke-dasharray="4 4"/>
      <path d="${accD}" fill="none" stroke="var(--accent)" stroke-width="2.6" stroke-linecap="round"/>
      ${accCoords.map(([cx, cy]) => `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="3" fill="var(--accent)"/>`).join('')}
    </svg>
  `;
}

function buildSingleKeyBeforeNowSvg(stat) {
  const baseAcc = Number(stat.baseline_accuracy ?? stat.ema_accuracy);
  const curAcc = Number(stat.ema_accuracy);
  const baseLat = Number(stat.baseline_latency_ms ?? stat.ema_latency_ms);
  const curLat = Number(stat.ema_latency_ms);

  const w = 520;
  const h = 195;
  const baseLine = 160;
  const chartH = 120;
  const maxLat = Math.max(300, baseLat, curLat);

  const bAccH = Math.max(4, (baseAcc / 100) * chartH);
  const cAccH = Math.max(4, (curAcc / 100) * chartH);
  const bLatH = Math.max(4, (baseLat / maxLat) * chartH);
  const cLatH = Math.max(4, (curLat / maxLat) * chartH);

  return `
    <svg class="graphs-trend-svg" viewBox="0 0 ${w} ${h}" role="img" aria-label="Before vs now for selected key">
      <line x1="30" y1="${baseLine}" x2="490" y2="${baseLine}" stroke="var(--border)" stroke-opacity="0.75"/>
      <!-- Accuracy pair -->
      <rect x="95" y="${(baseLine - bAccH).toFixed(1)}" width="34" height="${bAccH.toFixed(1)}" rx="4" fill="var(--text-sub)"/>
      <rect x="137" y="${(baseLine - cAccH).toFixed(1)}" width="34" height="${cAccH.toFixed(1)}" rx="4" fill="var(--accent)"/>
      <text x="112" y="${(baseLine - bAccH - 6).toFixed(1)}" text-anchor="middle" fill="var(--text-muted)" font-size="10" font-family="var(--font-mono)">${Math.round(baseAcc)}%</text>
      <text x="154" y="${(baseLine - cAccH - 6).toFixed(1)}" text-anchor="middle" fill="var(--text)" font-size="10" font-family="var(--font-mono)">${Math.round(curAcc)}%</text>
      <text x="133" y="${baseLine + 18}" text-anchor="middle" fill="var(--text-muted)" font-size="11">Accuracy</text>

      <!-- Latency pair -->
      <rect x="315" y="${(baseLine - bLatH).toFixed(1)}" width="34" height="${bLatH.toFixed(1)}" rx="4" fill="var(--text-sub)"/>
      <rect x="357" y="${(baseLine - cLatH).toFixed(1)}" width="34" height="${cLatH.toFixed(1)}" rx="4" fill="var(--warning)"/>
      <text x="332" y="${(baseLine - bLatH - 6).toFixed(1)}" text-anchor="middle" fill="var(--text-muted)" font-size="10" font-family="var(--font-mono)">${Math.round(baseLat)}ms</text>
      <text x="374" y="${(baseLine - cLatH - 6).toFixed(1)}" text-anchor="middle" fill="var(--text)" font-size="10" font-family="var(--font-mono)">${Math.round(curLat)}ms</text>
      <text x="353" y="${baseLine + 18}" text-anchor="middle" fill="var(--text-muted)" font-size="11">Latency (lower = faster)</text>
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
  let selection = { type: 'all', id: 'all' }; // 'all' | 'key' | 'word'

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
    const keyItems = (weak_keys.length ? weak_keys : all_key_stats).slice(0, 12);
    const keyByChar = new Map(all_key_stats.map((k) => [k.key_char, k]));

    // Ensure current selection still exists
    if (selection.type === 'key' && !keyByChar.has(selection.id)) {
      selection = { type: 'all', id: 'all' };
    }
    if (selection.type === 'word' && !hesitated_words.find((w) => w.word === selection.id)) {
      selection = { type: 'all', id: 'all' };
    }

    const renderSidebarItems = () => {
      const keyButtons = keyItems.map((k) => {
        const conf = confusion_pairs.find((cp) => cp.expected_char === k.key_char);
        const tag = conf
          ? `${k.key_char}→${conf.typed_char} (${conf.error_count}×)`
          : `${Math.round(k.ema_accuracy)}% • ${k.hesitation_count || 0}p`;
        const isCurrent = selection.type === 'key' && selection.id === k.key_char;
        return `
          <button type="button" class="pattern-item" data-sel-type="key" data-sel-id="${escapeHtml(k.key_char)}" aria-current="${isCurrent}">
            <span><span class="badge-key">${escapeHtml(k.key_char === ' ' ? '⎵' : k.key_char)}</span></span>
            <span style="font-size:0.75rem; font-family:var(--font-mono);">${escapeHtml(tag)}</span>
          </button>
        `;
      }).join('');

      const wordButtons = (hesitated_words || []).map((w) => {
        const isCurrent = selection.type === 'word' && selection.id === w.word;
        return `
          <button type="button" class="pattern-item" data-sel-type="word" data-sel-id="${escapeHtml(w.word)}" aria-current="${isCurrent}">
            <span style="font-family:var(--font-mono);">"${escapeHtml(w.word)}"</span>
            <span style="font-size:0.75rem; font-family:var(--font-mono);">${w.pause_count}p • ${Math.round(w.ema_latency_ms)}ms</span>
          </button>
        `;
      }).join('');

      return `
        <aside class="card pattern-sidebar" aria-label="Identified patterns">
          <div class="card-title" style="margin-bottom:0.25rem;">Identified Patterns</div>
          <button type="button" class="pattern-item" data-sel-type="all" data-sel-id="all" aria-current="${selection.type === 'all'}">
            <span>All Weaknesses</span>
            <span class="pill">Overview</span>
          </button>

          ${keyItems.length ? `<div class="pattern-group-label">Keys &amp; Substitutions</div>${keyButtons}` : ''}
          ${hesitated_words?.length ? `<div class="pattern-group-label">Paused Words</div>${wordButtons}` : ''}
        </aside>
      `;
    };

    const renderMainContent = () => {
      if (selection.type === 'key') {
        const stat = keyByChar.get(selection.id);
        const keyConfs = confusion_pairs.filter((cp) => cp.expected_char === stat.key_char || cp.typed_char === stat.key_char);
        const keyBigrams = weak_bigrams.filter((bg) => bg.bigram.includes(stat.key_char));
        const accGain = Math.round(stat.ema_accuracy - (stat.baseline_accuracy ?? stat.ema_accuracy));
        const latGain = Math.round((stat.baseline_latency_ms ?? stat.ema_latency_ms) - stat.ema_latency_ms);

        return `
          <div class="card" style="margin-bottom:1.15rem; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:0.75rem;">
            <div>
              <div class="card-title" style="margin-bottom:0.2rem;">Focused Pattern Analysis</div>
              <h2 style="font-size:1.25rem;">
                Key <span class="badge-key">${escapeHtml(stat.key_char === ' ' ? 'Space' : stat.key_char)}</span>
                — ${Math.round(stat.ema_accuracy)}% Accuracy • ${Math.round(stat.ema_latency_ms)} ms • ${stat.hesitation_count || 0} Pauses
              </h2>
              <p style="font-size:0.84rem; color:var(--text-muted); margin-top:0.25rem;">
                ${keyConfs.length ? `Top recurring slip: expected '${escapeHtml(keyConfs[0].expected_char)}' → typed '${escapeHtml(keyConfs[0].typed_char)}' (${keyConfs[0].error_count}×). ` : ''}
                Change since baseline: ${formatDelta(accGain, '% acc')}, ${formatDelta(latGain, ' ms faster')}.
              </p>
            </div>
            <button type="button" class="btn btn-primary btn-sm" id="btn-practice-focused" data-focus="${escapeHtml(stat.key_char)}">
              Practice '${escapeHtml(stat.key_char)}'
            </button>
          </div>

          <div class="dash-grid" style="margin-bottom:1.15rem;">
            <section class="card span-6">
              <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:0.65rem;">
                <div class="card-title" style="margin-bottom:0;">Key Accuracy &amp; Latency Over Time</div>
                <div style="display:flex; gap:0.7rem; font-size:0.74rem; color:var(--text-muted);">
                  <span><span style="color:var(--accent);">━━</span> Acc %</span>
                  <span><span style="color:var(--warning);">╌╌</span> ms</span>
                </div>
              </div>
              ${buildSingleKeyHistorySvg(stat.key_char, timeline, stat)}
            </section>

            <section class="card span-6">
              <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:0.65rem;">
                <div class="card-title" style="margin-bottom:0;">Before vs Now (${escapeHtml(stat.key_char)})</div>
                <div style="display:flex; gap:0.7rem; font-size:0.74rem; color:var(--text-muted);">
                  <span><span style="color:var(--text-sub);">■</span> Baseline</span>
                  <span><span style="color:var(--accent);">■</span> Current</span>
                </div>
              </div>
              ${buildSingleKeyBeforeNowSvg(stat)}
            </section>
          </div>

          <div class="dash-grid">
            <section class="card span-6">
              <div class="card-title">Substitutions Involving '${escapeHtml(stat.key_char)}'</div>
              ${keyConfs.length ? `
                <table class="data-table">
                  <thead><tr><th scope="col">Expected</th><th scope="col">Typed</th><th scope="col">Count</th></tr></thead>
                  <tbody>
                    ${keyConfs.map((cp) => `
                      <tr>
                        <td><span class="badge-key">${escapeHtml(cp.expected_char)}</span></td>
                        <td><span class="badge-key" style="color:var(--error); border-color:var(--error);">${escapeHtml(cp.typed_char)}</span></td>
                        <td style="font-family:var(--font-mono);">${cp.error_count}×</td>
                      </tr>
                    `).join('')}
                  </tbody>
                </table>
              ` : `<p style="color:var(--text-muted); font-size:0.86rem;">No recurring substitutions for '${escapeHtml(stat.key_char)}'—flagged primarily by hesitation pauses or speed.</p>`}
            </section>

            <section class="card span-6">
              <div class="card-title">Slow Transitions Containing '${escapeHtml(stat.key_char)}'</div>
              ${keyBigrams.length ? `
                <table class="data-table">
                  <thead><tr><th scope="col">Bigram</th><th scope="col">Avg Latency</th><th scope="col">Errors</th></tr></thead>
                  <tbody>
                    ${keyBigrams.map((bg) => `
                      <tr>
                        <td style="font-family:var(--font-mono); font-weight:600;">${escapeHtml(bg.bigram)}</td>
                        <td style="font-family:var(--font-mono);">${Math.round(bg.ema_latency_ms)} ms</td>
                        <td style="font-family:var(--font-mono);">${bg.errors}</td>
                      </tr>
                    `).join('')}
                  </tbody>
                </table>
              ` : `<p style="color:var(--text-muted); font-size:0.86rem;">No slow bigrams isolated for '${escapeHtml(stat.key_char)}' yet.</p>`}
            </section>
          </div>
        `;
      }

      if (selection.type === 'word') {
        const w = hesitated_words.find((item) => item.word === selection.id);
        const letters = Array.from(new Set(w.word.split(''))).map((ch) => keyByChar.get(ch)).filter(Boolean);
        return `
          <div class="card" style="margin-bottom:1.15rem; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:0.75rem;">
            <div>
              <div class="card-title" style="margin-bottom:0.2rem;">Word Pause Pattern</div>
              <h2 style="font-size:1.25rem; font-family:var(--font-mono);">"${escapeHtml(w.word)}"</h2>
              <p style="font-size:0.84rem; color:var(--text-muted); margin-top:0.25rem;">
                ${w.pause_count} hesitation pauses • ${w.error_count} errors • ${Math.round(w.baseline_latency_ms)} ms → ${Math.round(w.ema_latency_ms)} ms per keystroke
              </p>
            </div>
            <button type="button" class="btn btn-primary btn-sm" id="btn-practice-focused" data-focus="${escapeHtml(w.word.split('').join(','))}">
              Practice These Keys
            </button>
          </div>

          <section class="card">
            <div class="card-title">Keys Inside "${escapeHtml(w.word)}" Causing Hesitation</div>
            ${buildWeakKeyImprovementSvg(letters)}
          </section>
        `;
      }

      // Default: Complete Overview across all weaknesses
      return `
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

        <div class="dash-grid" style="margin-bottom:1.15rem;">
          <section class="card span-6">
            <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:0.5rem; margin-bottom:0.65rem;">
              <div class="card-title" style="margin-bottom:0;">3. Weak-Key Improvement (Before vs Now)</div>
              <div style="display:flex; gap:0.75rem; font-size:0.74rem; color:var(--text-muted);">
                <span><span style="color:var(--text-sub);">■</span> Baseline</span>
                <span><span style="color:var(--accent);">■</span> Current</span>
              </div>
            </div>
            ${buildWeakKeyImprovementSvg(keyItems)}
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

        <div class="dash-grid">
          <section class="card span-6">
            <div class="card-title">Recurring Substitution Patterns</div>
            ${confusion_pairs.length ? `
              <table class="data-table">
                <thead><tr><th scope="col">Intended</th><th scope="col">Typed Instead</th><th scope="col">Count</th></tr></thead>
                <tbody>
                  ${confusion_pairs.slice(0, 8).map((cp) => `
                    <tr>
                      <td><span class="badge-key">${escapeHtml(cp.expected_char === ' ' ? 'Space' : cp.expected_char)}</span></td>
                      <td><span class="badge-key" style="border-color:var(--error); color:var(--error);">${escapeHtml(cp.typed_char === ' ' ? 'Space' : cp.typed_char)}</span></td>
                      <td style="font-family:var(--font-mono);">${cp.error_count}×</td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            ` : `<p style="color:var(--text-muted); font-size:0.86rem;">No recurring substitution patterns flagged yet.</p>`}
          </section>

          <section class="card span-6">
            <div class="card-title">Words With Hesitation Pauses</div>
            ${hesitated_words?.length ? `
              <table class="data-table">
                <thead><tr><th scope="col">Word</th><th scope="col">Pauses</th><th scope="col">Avg Latency</th></tr></thead>
                <tbody>
                  ${hesitated_words.slice(0, 8).map((w) => `
                    <tr>
                      <td style="font-family:var(--font-mono); font-weight:600;">${escapeHtml(w.word)}</td>
                      <td style="font-family:var(--font-mono);">${w.pause_count}</td>
                      <td style="font-family:var(--font-mono);">${Math.round(w.ema_latency_ms)} ms</td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            ` : `<p style="color:var(--text-muted); font-size:0.86rem;">No recurring word hesitation pauses detected yet.</p>`}
          </section>
        </div>
      `;
    };

    container.innerHTML = `
      <div class="dash-header">
        <div>
          <h1 style="font-size:1.55rem; font-weight:700;">Progress &amp; Pattern Graphs</h1>
          <p style="color:var(--text-muted); font-size:0.88rem; margin-top:0.2rem;">
            Select any detected key substitution or paused word on the left to isolate its progress, or view all weaknesses together.
          </p>
        </div>

        <div class="mt-group" role="group" aria-label="Timeframe filter">
          <button type="button" class="mt-opt" data-days="" aria-pressed="${selectedDays === null}">All</button>
          <button type="button" class="mt-opt" data-days="7" aria-pressed="${selectedDays === 7}">7d</button>
          <button type="button" class="mt-opt" data-days="20" aria-pressed="${selectedDays === 20}">20d</button>
          <button type="button" class="mt-opt" data-days="30" aria-pressed="${selectedDays === 30}">30d</button>
        </div>
      </div>

      <div class="graphs-workspace">
        ${renderSidebarItems()}
        <div>${renderMainContent()}</div>
      </div>
    `;

    container.querySelectorAll('[data-days]').forEach((btn) => {
      btn.addEventListener('click', () => {
        selectedDays = btn.dataset.days ? Number(btn.dataset.days) : null;
        ctx.setCurrentParams(selectedDays ? { days: selectedDays } : {});
        load();
      });
    });

    container.querySelectorAll('[data-sel-type]').forEach((btn) => {
      btn.addEventListener('click', () => {
        selection = { type: btn.dataset.selType, id: btn.dataset.selId };
        load();
      });
    });

    const practiceBtn = container.querySelector('#btn-practice-focused');
    if (practiceBtn) {
      practiceBtn.addEventListener('click', () => {
        const keys = practiceBtn.dataset.focus.split(',').filter(Boolean);
        ctx.navigate('practice', { mode: 'words', focusKeys: keys });
      });
    }
  }

  await load();
}
