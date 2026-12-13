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
  container.innerHTML = '';
  container.appendChild(frag);
  const activeEl = container.querySelector('.ch.current');
  if (activeEl) {
    activeEl.scrollIntoView({ block: 'nearest' });
  }
}
