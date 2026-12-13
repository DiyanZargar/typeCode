/** Reusable SVG progress rings and speed/accuracy chart helpers (zero external chart library). */

export function createProgressRing({ labelTop, seconds, goalMinutes, subLabel }) {
  const goalSec = Math.max(60, goalMinutes * 60);
  const ratio = Math.min(1, seconds / goalSec);
  const radius = 34;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference * (1 - ratio);

  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  const formatted = mins > 0 ? `${mins}m ${secs}s` : `${secs}s`;

  const wrapper = document.createElement('div');
  wrapper.className = 'ring-item';
  wrapper.innerHTML = `
    <span class="ring-label-top">${formatted}</span>
    <svg class="ring-svg" viewBox="0 0 86 86" role="img" aria-label="${labelTop}: ${formatted} of ${goalMinutes}m goal">
      <circle class="ring-track" cx="43" cy="43" r="${radius}"></circle>
      <circle class="ring-fill" cx="43" cy="43" r="${radius}"
        stroke-dasharray="${circumference}"
        stroke-dashoffset="${offset}"></circle>
    </svg>
    <span class="ring-label-val">${labelTop}</span>
    <span class="ring-label-top">${subLabel}</span>
  `;
  return wrapper;
}

export function createSpeedBars(items) {
  const maxWpm = Math.max(40, ...items.map((i) => i.wpm || 0));
  const container = document.createElement('div');
  container.className = 'speed-bars';

  for (const item of items) {
    const pct = Math.max(6, Math.round(((item.wpm || 0) / maxWpm) * 100));
    const col = document.createElement('div');
    col.className = 'speed-bar-col';

    const val = document.createElement('span');
    val.style.fontSize = '0.82rem';
    val.style.fontWeight = '700';
    val.style.fontFamily = 'var(--font-mono)';
    val.textContent = `${Math.round(item.wpm || 0)} wpm`;

    const bar = document.createElement('div');
    bar.className = 'speed-bar-fill';
    bar.style.blockSize = `${pct}%`;

    const lbl = document.createElement('span');
    lbl.style.fontSize = '0.76rem';
    lbl.style.color = 'var(--text-muted)';
    lbl.textContent = item.label;

    col.append(val, bar, lbl);
    container.appendChild(col);
  }
  return container;
}

export function renderTypingChars(container, chars, states, cursor) {
  const prevTop = container.scrollTop;
  const frag = document.createDocumentFragment();
  for (let i = 0; i < chars.length; i += 1) {
    const span = document.createElement('span');
    span.className = 'ch';
    const st = states[i];
    if (st === 'correct') span.classList.add('correct');
    else if (st === 'incorrect') span.classList.add('incorrect');
    if (i === cursor) span.classList.add('current');
    if (chars[i] === '\n') span.textContent = '↵\n';
    else if (chars[i] === '\t') span.textContent = '⇥  ';
    else span.textContent = chars[i];
    frag.appendChild(span);
  }
  container.replaceChildren(frag);
  container.scrollTop = prevTop;

  const activeEl = container.querySelector('.ch.current');
  if (!activeEl) return;

  const cs = window.getComputedStyle(container);
  const lineH = parseFloat(cs.lineHeight) || (parseFloat(cs.fontSize) * 1.82) || 44;
  const lineIndex = Math.round(activeEl.offsetTop / lineH);
  const maxTop = Math.max(0, container.scrollHeight - container.clientHeight);

  // Keep current line anchored on Line 2 (Monkeytype-style): completed lines glide upward smoothly
  const targetTop = cursor === 0
    ? 0
    : Math.min(maxTop, Math.max(0, Math.round((lineIndex - 1) * lineH)));

  if (cursor === 0) {
    if (container._scrollRaf) cancelAnimationFrame(container._scrollRaf);
    container._targetScrollTop = 0;
    container.scrollTop = 0;
    return;
  }

  if (container._targetScrollTop === targetTop) return;
  container._targetScrollTop = targetTop;
  if (container._scrollRaf) cancelAnimationFrame(container._scrollRaf);

  const startTop = container.scrollTop;
  const delta = targetTop - startTop;
  if (Math.abs(delta) < 2) {
    container.scrollTop = targetTop;
    return;
  }

  const startTime = performance.now();
  const duration = 135;
  const step = (now) => {
    const t = Math.min(1, (now - startTime) / duration);
    const eased = 1 - Math.pow(1 - t, 3);
    container.scrollTop = startTop + delta * eased;
    if (t < 1) {
      container._scrollRaf = requestAnimationFrame(step);
    } else {
      container._scrollRaf = 0;
    }
  };
  container._scrollRaf = requestAnimationFrame(step);
}
