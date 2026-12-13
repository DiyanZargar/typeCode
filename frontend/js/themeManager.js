/** Loads modular theme files from /api/themes and binds CSS custom properties on :root. */

import { api } from './api.js';

const TOKEN_CSS_MAP = {
  bg: '--bg',
  bg_alt: '--bg-alt',
  surface: '--surface',
  surface_elevated: '--surface-elevated',
  border: '--border',
  text: '--text',
  text_muted: '--text-muted',
  text_sub: '--text-sub',
  accent: '--accent',
  accent_hover: '--accent-hover',
  accent_contrast: '--accent-contrast',
  caret: '--caret',
  error: '--error',
  error_bg: '--error-bg',
  warning: '--warning',
  success: '--success',
};

export class ThemeManager {
  constructor() {
    this.themes = [];
    this.activeThemeId = localStorage.getItem('keyforge_theme') || 'vira-forest';
  }

  async init() {
    const payload = await api.get('/api/themes');
    this.themes = payload.themes || [];
    const fallback = payload.default_theme || 'vira-forest';
    const initial = this.find(this.activeThemeId) ? this.activeThemeId : fallback;
    this.apply(initial);
    return this.themes;
  }

  find(themeId) {
    return this.themes.find((t) => t.id === themeId) || null;
  }

  apply(themeId) {
    const theme = this.find(themeId) || this.themes[0];
    if (!theme) return null;

    const root = document.documentElement;
    root.style.colorScheme = theme.color_scheme === 'light' ? 'light' : 'dark';
    for (const [tokenKey, cssVar] of Object.entries(TOKEN_CSS_MAP)) {
      if (theme.tokens[tokenKey]) {
        root.style.setProperty(cssVar, theme.tokens[tokenKey]);
      }
    }
    this.activeThemeId = theme.id;
    localStorage.setItem('keyforge_theme', theme.id);
    const pill = document.getElementById('sidebar-theme-pill');
    if (pill) {
      pill.textContent = `Theme: ${theme.name}`;
    }
    return theme;
  }
}
