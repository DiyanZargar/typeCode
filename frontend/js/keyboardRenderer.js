/** Minimal transparent QWERTY keyboard + anatomically contoured translucent SVG hands. */

const SVG_NS = 'http://www.w3.org/2000/svg';

// Resting fingertip coordinates in Left Hand SVG space (and mirrored X = 592 - x for Right Hand)
const FINGER_REST_TIPS = {
  'left-pinky': { x: 102, y: 108 },
  'left-ring': { x: 144, y: 78 },
  'left-middle': { x: 186, y: 62 },
  'left-index': { x: 228, y: 72 },
  'left-thumb': { x: 270, y: 148 },
  'right-thumb': { x: 322, y: 148 },
  'right-index': { x: 364, y: 72 },
  'right-middle': { x: 406, y: 62 },
  'right-ring': { x: 448, y: 78 },
  'right-pinky': { x: 490, y: 108 },
};

// Anatomically contoured Left Hand in 640x280 space (fingertips aligned over A=98, S=142, D=186, F=230, Space=268)
const LEFT_HAND_SILHOUETTE = `
  M 92 280
  C 89 248, 86 216, 86 186
  C 86 164, 88 134, 90 112
  C 91 100, 96 96, 102 96
  C 109 96, 113 102, 115 114
  C 118 130, 121 144, 124 148
  C 127 124, 129 98, 132 82
  C 134 72, 139 68, 145 68
  C 151 68, 155 74, 156 84
  C 158 106, 160 128, 163 134
  C 166 108, 169 78, 173 64
  C 175 54, 181 50, 187 50
  C 193 50, 197 56, 198 66
  C 200 94, 202 122, 205 130
  C 208 108, 212 86, 216 74
  C 219 64, 224 60, 230 61
  C 236 62, 240 68, 240 78
  C 239 108, 237 136, 237 154
  C 242 152, 248 144, 256 138
  C 265 131, 276 132, 281 139
  C 286 146, 282 159, 272 172
  C 262 186, 252 204, 246 226
  C 242 244, 240 264, 238 280
  Z
`;

// Subtle web-folds & knuckle contour lines for realism
const LEFT_HAND_CREASES = [
  'M 124 148 C 125 156, 126 162, 126 167',
  'M 163 134 C 164 144, 164 152, 164 158',
  'M 205 130 C 205 141, 204 150, 203 156',
  'M 237 154 C 236 166, 233 176, 229 184',
  // Subtle fingertip nail arcs
  'M 95 107 C 98 104, 105 104, 108 107',
  'M 137 79 C 141 76, 148 76, 151 79',
  'M 178 61 C 182 58, 190 58, 193 61',
  'M 221 71 C 225 68, 232 68, 235 72',
];

// Smooth individual finger highlight contours (drawn seamlessly on top when active)
const LEFT_FINGER_PATHS = {
  pinky: 'M 89 162 C 88 140, 89 120, 90 112 C 91 100, 96 96, 102 96 C 109 96, 113 102, 115 114 C 118 130, 121 144, 124 148 C 125 156, 124 166, 120 172 C 110 176, 96 174, 89 162 Z',
  ring: 'M 125 156 C 127 128, 129 98, 132 82 C 134 72, 139 68, 145 68 C 151 68, 155 74, 156 84 C 158 106, 160 128, 163 134 C 164 144, 162 154, 157 160 C 146 164, 132 163, 125 156 Z',
  middle: 'M 164 150 C 166 116, 169 78, 173 64 C 175 54, 181 50, 187 50 C 193 50, 197 56, 198 66 C 200 94, 202 122, 205 130 C 205 141, 203 150, 197 156 C 186 160, 171 158, 164 150 Z',
  index: 'M 205 154 C 208 118, 212 86, 216 74 C 219 64, 224 60, 230 61 C 236 62, 240 68, 240 78 C 239 108, 237 136, 237 154 C 236 163, 231 169, 224 171 C 214 172, 207 164, 205 154 Z',
  thumb: 'M 232 198 C 236 178, 244 152, 256 138 C 265 131, 276 132, 281 139 C 286 146, 282 159, 272 172 C 263 185, 255 198, 249 210 C 241 211, 234 206, 232 198 Z',
};

export class KeyboardRenderer {
  constructor(layoutConfig) {
    this.layout = layoutConfig;
    this.keyEls = new Map();
    this.codeToFinger = new Map();
    this.charLookup = new Map();
    this.fingerEls = new Map();
    this.handMode = 'both';
    this._svgEl = null;
    this._buildLookup();
  }

  _buildLookup() {
    for (const row of this.layout.rows || []) {
      for (const keyDef of row) {
        this.codeToFinger.set(keyDef.code, keyDef.finger);
        if (!keyDef.modifier) {
          if (keyDef.code === 'Space') {
            this.charLookup.set(' ', { keyDef, requiresShift: false });
          } else {
            this.charLookup.set(keyDef.label, { keyDef, requiresShift: false });
            if (keyDef.shiftLabel) {
              this.charLookup.set(keyDef.shiftLabel, { keyDef, requiresShift: true });
            }
          }
        } else if (keyDef.code === 'Enter') {
          this.charLookup.set('\n', { keyDef, requiresShift: false });
        } else if (keyDef.code === 'Tab') {
          this.charLookup.set('\t', { keyDef, requiresShift: false });
        }
      }
    }
  }

  _appendHand(svg, side, transform = '') {
    const g = document.createElementNS(SVG_NS, 'g');
    if (transform) g.setAttribute('transform', transform);

    const body = document.createElementNS(SVG_NS, 'path');
    body.setAttribute('d', LEFT_HAND_SILHOUETTE);
    body.setAttribute('class', 'hand-silhouette');
    g.appendChild(body);

    for (const d of LEFT_HAND_CREASES) {
      const crease = document.createElementNS(SVG_NS, 'path');
      crease.setAttribute('d', d);
      crease.setAttribute('class', 'hand-crease');
      g.appendChild(crease);
    }

    for (const [fingerName, d] of Object.entries(LEFT_FINGER_PATHS)) {
      const fp = document.createElementNS(SVG_NS, 'path');
      fp.setAttribute('d', d);
      fp.setAttribute('class', 'finger-highlight');
      this.fingerEls.set(`${side}-${fingerName}`, fp);
      g.appendChild(fp);
    }

    svg.appendChild(g);
  }

  _createHandsSvg(handMode) {
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('class', 'hands-overlay');
    svg.setAttribute('viewBox', '0 0 640 280');
    svg.setAttribute('aria-hidden', 'true');

    // Light translucent gradient that softly fades wrists out at the bottom
    const defs = document.createElementNS(SVG_NS, 'defs');
    const grad = document.createElementNS(SVG_NS, 'linearGradient');
    grad.setAttribute('id', 'typecode-hand-fade');
    grad.setAttribute('x1', '0');
    grad.setAttribute('y1', '0');
    grad.setAttribute('x2', '0');
    grad.setAttribute('y2', '1');

    const s1 = document.createElementNS(SVG_NS, 'stop');
    s1.setAttribute('offset', '0%');
    s1.setAttribute('stop-color', 'var(--text)');
    s1.setAttribute('stop-opacity', '0.14');

    const s2 = document.createElementNS(SVG_NS, 'stop');
    s2.setAttribute('offset', '76%');
    s2.setAttribute('stop-color', 'var(--text)');
    s2.setAttribute('stop-opacity', '0.11');

    const s3 = document.createElementNS(SVG_NS, 'stop');
    s3.setAttribute('offset', '100%');
    s3.setAttribute('stop-color', 'var(--text)');
    s3.setAttribute('stop-opacity', '0');

    grad.append(s1, s2, s3);
    defs.appendChild(grad);
    svg.appendChild(defs);

    this.fingerEls.clear();

    if (handMode === 'both' || handMode === 'left') {
      this._appendHand(svg, 'left');
    }
    if (handMode === 'both' || handMode === 'right') {
      // Mirror around x=296 (592 - x) so right index lands on J=362, middle on K=406, ring on L=450, pinky on ;=494
      this._appendHand(svg, 'right', 'translate(592, 0) scale(-1, 1)');
    }

    return svg;
  }

  render(container, { handMode = 'both', heatmapStats = null, selectedKey = null, onKeyClick = null } = {}) {
    container.innerHTML = '';
    this.keyEls.clear();
    this.handMode = handMode;

    const statByChar = new Map();
    if (heatmapStats) {
      for (const st of heatmapStats) statByChar.set(st.key_char, st);
    }

    const stage = document.createElement('div');
    stage.className = 'keyboard-stage';
    if (heatmapStats) stage.style.padding = '0.25rem 0';

    const wrap = document.createElement('div');
    wrap.className = 'keyboard-wrap';

    const grid = document.createElement('div');
    grid.className = 'keyboard-grid';

    for (const row of this.layout.rows || []) {
      const rowEl = document.createElement('div');
      rowEl.className = 'kb-row';

      for (const keyDef of row) {
        const keyEl = document.createElement(onKeyClick && !keyDef.modifier ? 'button' : 'div');
        if (keyEl.tagName === 'BUTTON') keyEl.type = 'button';
        keyEl.className = 'kb-key';
        keyEl.style.setProperty('--kw', String(keyDef.width || 1));
        if (keyDef.modifier) keyEl.classList.add('is-modifier');
        if (keyDef.bump) keyEl.classList.add('is-bump');

        if (heatmapStats && !keyDef.modifier) {
          const ch = keyDef.code === 'Space' ? ' ' : keyDef.label;
          const st = statByChar.get(ch);
          if (st && st.attempts > 0) {
            if (st.weakness_score >= 0.25 || st.ema_accuracy < 88) keyEl.classList.add('heat-bad');
            else if (st.weakness_score >= 0.12 || st.ema_accuracy < 94) keyEl.classList.add('heat-warn');
            else keyEl.classList.add('heat-good');
          }
          if (selectedKey === ch) keyEl.classList.add('heat-selected');
          if (onKeyClick) {
            keyEl.classList.add('is-clickable');
            keyEl.addEventListener('click', () => onKeyClick(ch, st || null));
          }
        }

        if (keyDef.shiftLabel && !/^[A-Z]$/.test(keyDef.shiftLabel)) {
          const shiftSpan = document.createElement('span');
          shiftSpan.className = 'kb-key-shift';
          shiftSpan.textContent = keyDef.shiftLabel;
          keyEl.appendChild(shiftSpan);
        }

        const mainSpan = document.createElement('span');
        mainSpan.className = 'kb-key-main';
        mainSpan.textContent = keyDef.label;
        keyEl.appendChild(mainSpan);

        this.keyEls.set(keyDef.code, keyEl);
        rowEl.appendChild(keyEl);
      }
      grid.appendChild(rowEl);
    }

    wrap.appendChild(grid);

    if (handMode && handMode !== 'off') {
      this._svgEl = this._createHandsSvg(handMode);
      wrap.appendChild(this._svgEl);
    } else {
      this._svgEl = null;
      this.fingerEls.clear();
    }

    stage.appendChild(wrap);
    container.appendChild(stage);
  }

  _resolveFingerId(finger) {
    if (finger === 'thumb') {
      return this.handMode === 'left' ? 'left-thumb' : 'right-thumb';
    }
    return finger;
  }

  _reachFingerToKey(fingerId, fingerEl, keyEl, isRightMirrored) {
    if (!this._svgEl || !fingerEl || !keyEl) return;
    const rest = FINGER_REST_TIPS[fingerId];
    const svgRect = this._svgEl.getBoundingClientRect();
    const keyRect = keyEl.getBoundingClientRect();
    if (!rest || svgRect.width <= 0 || svgRect.height <= 0) return;

    const targetX = ((keyRect.left + keyRect.width / 2 - svgRect.left) / svgRect.width) * 640;
    const targetY = ((keyRect.top + keyRect.height / 2 - svgRect.top) / svgRect.height) * 280;

    // Clamped natural finger reach in SVG units
    const rawDx = Math.max(-44, Math.min(44, targetX - rest.x));
    const rawDy = Math.max(-42, Math.min(42, targetY - rest.y));
    // Right-hand group is mirrored horizontally via scale(-1, 1), so negate local X
    const localDx = isRightMirrored ? -rawDx : rawDx;

    fingerEl.style.setProperty('--reach-x', `${localDx.toFixed(1)}px`);
    fingerEl.style.setProperty('--reach-y', `${rawDy.toFixed(1)}px`);
    fingerEl.style.transform = `translate(${localDx.toFixed(1)}px, ${rawDy.toFixed(1)}px)`;
  }

  highlightExpected(expectedChar) {
    for (const el of this.keyEls.values()) {
      el.classList.remove('is-next', 'is-shift-needed');
    }
    for (const el of this.fingerEls.values()) {
      el.classList.remove('is-active-finger');
      el.style.transform = '';
      el.style.removeProperty('--reach-x');
      el.style.removeProperty('--reach-y');
    }
    if (!expectedChar) return;

    const info = this.charLookup.get(expectedChar);
    if (!info) return;

    const targetEl = this.keyEls.get(info.keyDef.code);
    if (targetEl) targetEl.classList.add('is-next');

    const fingerId = this._resolveFingerId(info.keyDef.finger);
    const fingerEl = this.fingerEls.get(fingerId);
    if (fingerEl) {
      fingerEl.classList.add('is-active-finger');
      this._reachFingerToKey(fingerId, fingerEl, targetEl, fingerId.startsWith('right-'));
    }

    if (info.requiresShift) {
      const fingerMeta = this.layout.fingers?.[info.keyDef.finger];
      const isLeft = fingerMeta?.hand === 'left';
      const shiftCode = isLeft ? 'ShiftRight' : 'ShiftLeft';
      const shiftFingerId = isLeft ? 'right-pinky' : 'left-pinky';
      const shiftEl = this.keyEls.get(shiftCode);
      if (shiftEl) shiftEl.classList.add('is-shift-needed');
      const shiftFingerEl = this.fingerEls.get(shiftFingerId);
      if (shiftFingerEl) {
        shiftFingerEl.classList.add('is-active-finger');
        this._reachFingerToKey(shiftFingerId, shiftFingerEl, shiftEl, shiftFingerId.startsWith('right-'));
      }
    }
  }

  flashKey({ code, isCorrect }) {
    const el = this.keyEls.get(code);
    if (el) {
      const cls = isCorrect ? 'is-pressed' : 'is-error-flash';
      el.classList.add(cls);
      window.setTimeout(() => el.classList.remove(cls), 130);
    }

    const rawFinger = this.codeToFinger.get(code);
    if (rawFinger) {
      const fingerId = this._resolveFingerId(rawFinger);
      const fingerEl = this.fingerEls.get(fingerId);
      if (fingerEl) {
        fingerEl.classList.add('is-tapping');
        window.setTimeout(() => fingerEl.classList.remove('is-tapping'), 110);
      }
    }
  }
}
