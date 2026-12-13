/** Minimal sidebar-free SPA router for TypeCode (Home, Playground, Lessons, Settings). */

import { api } from './api.js';
import { AudioEngine } from './audioEngine.js';
import { ThemeManager } from './themeManager.js';
import { renderComplexitiesView } from './views/complexitiesView.js';
import { renderDashboardView } from './views/dashboardView.js';
import { renderGraphsView } from './views/graphsView.js';
import { renderLearnCodeView } from './views/learnCodeView.js';
import { renderLessonsView } from './views/lessonsView.js';
import { renderPracticeView } from './views/practiceView.js';
import { renderSettingsView } from './views/settingsView.js';

const VIEW_MAP = {
  dashboard: renderDashboardView,
  practice: renderPracticeView,
  lessons: renderLessonsView,
  learnCode: renderLearnCodeView,
  complexities: renderComplexitiesView,
  graphs: renderGraphsView,
  settings: renderSettingsView,
};

const TITLE_MAP = {
  dashboard: 'TypeCode',
  practice: 'Playground | TypeCode',
  lessons: 'Lessons | TypeCode',
  learnCode: 'Learn Code | TypeCode',
  complexities: 'Complexities | TypeCode',
  graphs: 'Graphs | TypeCode',
  settings: 'Settings | TypeCode',
};

function installDialogLightDismissFallback() {
  if ('closedBy' in HTMLDialogElement.prototype) return;
  const outside = (e, dialog) => {
    const r = dialog.getBoundingClientRect();
    return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
  };
  for (const dialog of document.querySelectorAll('dialog[closedby="any"]')) {
    let pressedOutside = false;
    dialog.addEventListener('pointerdown', (e) => {
      pressedOutside = outside(e, dialog);
    });
    dialog.addEventListener('pointerup', (e) => {
      if (pressedOutside && outside(e, dialog)) dialog.close();
    });
  }
}

class TypeCodeApp {
  constructor() {
    this.themeManager = new ThemeManager();
    this.audio = new AudioEngine();
    this.config = null;
    this.users = [];
    this.userId = Number(localStorage.getItem('typecode_user_id') || '1');
    this.currentView = 'dashboard';
    this.currentParams = {};
    this.historyStack = [];
    this.activeCleanup = null;
    this.customBackHandler = null;
  }

  setCurrentParams(params = {}) {
    this.currentParams = { ...params };
    this._syncHash(true);
  }

  _buildHash(viewName, params = {}) {
    if (viewName === 'practice') return '#playground';
    if (viewName === 'graphs') return '#graphs';
    if (viewName === 'settings') return '#settings';
    if (viewName === 'learnCode') {
      if (params.language && params.lessonId) {
        return `#learn-code/${encodeURIComponent(params.language)}/${encodeURIComponent(params.lessonId)}`;
      }
      if (params.language) return `#learn-code/${encodeURIComponent(params.language)}`;
      return '#learn-code';
    }
    if (viewName === 'complexities') {
      if (params.problemId && params.language) {
        return `#complexities/${encodeURIComponent(params.problemId)}/${encodeURIComponent(params.language)}`;
      }
      if (params.problemId) return `#complexities/${encodeURIComponent(params.problemId)}`;
      return '#complexities';
    }
    if (viewName === 'lessons') {
      if (params.lessonId) return `#lessons/${encodeURIComponent(params.lessonId)}`;
      if (params.stageId) return `#lessons/${encodeURIComponent(params.stageId)}`;
      return '#lessons';
    }
    return '#home';
  }

  _syncHash(replace = false) {
    const nextHash = this._buildHash(this.currentView, this.currentParams);
    if (window.location.hash !== nextHash) {
      if (replace) {
        window.history.replaceState(null, '', nextHash);
      } else {
        window.location.hash = nextHash;
      }
    }
  }

  _parseHash() {
    const raw = (window.location.hash || '').replace(/^#/, '');
    if (!raw || raw === 'home') return { view: 'dashboard', params: {} };
    if (raw === 'playground') return { view: 'practice', params: {} };
    if (raw === 'graphs') return { view: 'graphs', params: {} };
    if (raw === 'settings') return { view: 'settings', params: {} };
    if (raw === 'lessons') return { view: 'lessons', params: {} };
    if (raw.startsWith('lessons/')) {
      const target = decodeURIComponent(raw.slice('lessons/'.length));
      if (target.startsWith('lesson-')) return { view: 'lessons', params: { lessonId: target } };
      return { view: 'lessons', params: {} };
    }
    if (raw === 'learn-code') return { view: 'learnCode', params: {} };
    if (raw.startsWith('learn-code/')) {
      const parts = raw.slice('learn-code/'.length).split('/').filter(Boolean).map(decodeURIComponent);
      if (parts.length >= 2) return { view: 'learnCode', params: { language: parts[0], lessonId: parts[1] } };
      if (parts.length === 1) return { view: 'learnCode', params: { language: parts[0] } };
      return { view: 'learnCode', params: {} };
    }
    if (raw === 'complexities') return { view: 'complexities', params: {} };
    if (raw.startsWith('complexities/')) {
      const parts = raw.slice('complexities/'.length).split('/').filter(Boolean).map(decodeURIComponent);
      if (parts.length >= 2) return { view: 'complexities', params: { problemId: parts[0], language: parts[1] } };
      if (parts.length === 1) return { view: 'complexities', params: { problemId: parts[0] } };
      return { view: 'complexities', params: {} };
    }
    return { view: 'dashboard', params: {} };
  }

  setBackHandler(fn) {
    this.customBackHandler = typeof fn === 'function' ? fn : null;
  }

  toast(message) {
    const region = document.getElementById('toast-region');
    const el = document.createElement('div');
    el.className = 'toast';
    el.textContent = message;
    region.appendChild(el);
    window.setTimeout(() => el.remove(), 2600);
  }

  confirm(message) {
    return new Promise((resolve) => {
      const dialog = document.getElementById('confirm-dialog');
      document.getElementById('confirm-dialog-message').textContent = message;
      const onClose = () => {
        const confirmed = dialog.returnValue === 'confirm';
        dialog.returnValue = '';
        dialog.removeEventListener('close', onClose);
        resolve(confirmed);
      };
      dialog.addEventListener('close', onClose);
      dialog.showModal();
    });
  }

  async reloadUsers() {
    const data = await api.get('/api/users');
    this.users = data.users || [];
    if (!this.users.find((u) => u.id === this.userId) && this.users.length) {
      this.userId = this.users[0].id;
    }
    localStorage.setItem('typecode_user_id', String(this.userId));

    const select = document.getElementById('user-switcher');
    select.innerHTML = '';
    for (const u of this.users) {
      const opt = document.createElement('option');
      opt.value = String(u.id);
      opt.textContent = u.display_name;
      if (u.id === this.userId) opt.selected = true;
      select.appendChild(opt);
    }

    const active = this.users.find((u) => u.id === this.userId);
    if (active?.theme) {
      this.themeManager.apply(active.theme);
    }
  }

  async navigate(viewName, params = {}, { isBack = false } = {}) {
    if (!VIEW_MAP[viewName]) viewName = 'dashboard';
    if (!isBack && this.currentView !== viewName) {
      if (viewName === 'dashboard') {
        this.historyStack = [];
      } else {
        this.historyStack.push({ view: this.currentView, params: this.currentParams });
      }
    }
    if (typeof this.activeCleanup === 'function') {
      this.activeCleanup();
      this.activeCleanup = null;
    }
    this.customBackHandler = null;
    this.currentView = viewName;
    this.currentParams = { ...params };
    this._syncHash(isBack);
    document.title = TITLE_MAP[viewName] || 'TypeCode';

    const backBtn = document.getElementById('btn-top-back');
    backBtn.hidden = viewName === 'dashboard';

    const mainEl = document.getElementById('main-view');
    mainEl.innerHTML = `<div class="card"><p style="color:var(--text-muted);">Loading...</p></div>`;
    try {
      const cleanup = await VIEW_MAP[viewName](mainEl, this, params);
      if (typeof cleanup === 'function') this.activeCleanup = cleanup;
    } catch (err) {
      mainEl.innerHTML = `<div class="card"><p style="color:var(--error);">Failed to load: ${err.message}</p></div>`;
    }
  }

  goBack() {
    if (this.customBackHandler) {
      this.customBackHandler();
      return;
    }
    const prev = this.historyStack.pop();
    if (prev) {
      this.navigate(prev.view, prev.params, { isBack: true });
    } else {
      this.navigate('dashboard', {}, { isBack: true });
    }
  }

  async start() {
    installDialogLightDismissFallback();
    const unlockAudio = () => this.audio.unlock();
    window.addEventListener('pointerdown', unlockAudio, { once: true, passive: true });
    window.addEventListener('keydown', unlockAudio, { once: true, passive: true });
    await this.themeManager.init();
    this.config = await api.get('/api/practice/config');
    await this.reloadUsers();

    document.getElementById('btn-top-back').addEventListener('click', () => {
      this.goBack();
    });

    document.getElementById('btn-brand-home').addEventListener('click', () => {
      this.historyStack = [];
      this.navigate('dashboard');
    });

    document.getElementById('btn-open-settings').addEventListener('click', () => {
      if (this.currentView !== 'settings') {
        this.navigate('settings');
      }
    });

    document.getElementById('user-switcher').addEventListener('change', async (e) => {
      this.userId = Number(e.target.value);
      localStorage.setItem('typecode_user_id', String(this.userId));
      const active = this.users.find((u) => u.id === this.userId);
      if (active?.theme) this.themeManager.apply(active.theme);
      await this.navigate(this.currentView);
    });

    const newUserDialog = document.getElementById('new-user-dialog');
    const newUserForm = document.getElementById('new-user-form');
    document.getElementById('btn-new-user').addEventListener('click', () => {
      newUserForm.reset();
      newUserDialog.showModal();
    });
    document.getElementById('btn-cancel-new-user').addEventListener('click', () => {
      newUserDialog.close();
    });
    newUserForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        const res = await api.post('/api/users', {
          username: document.getElementById('new-username').value.trim(),
          display_name: document.getElementById('new-display-name').value.trim(),
          theme: this.themeManager.activeThemeId,
        });
        this.userId = res.user.id;
        await this.reloadUsers();
        newUserDialog.close();
        this.toast(`Profile ${res.user.display_name} created`);
        await this.navigate('dashboard');
      } catch (err) {
        this.toast(err.message);
      }
    });

    const initial = this._parseHash();
    await this.navigate(initial.view, initial.params, { isBack: true });
  }
}

const app = new TypeCodeApp();
app.start();
