import { renderHome } from './js/views/home.js';
import { renderCheckin } from './js/views/checkin.js';
import { renderHistory, renderEntry } from './js/views/history.js';
import { renderWeekly } from './js/views/weekly.js';
import { renderSettings } from './js/views/settings.js';
import { esc } from './js/util.js';
import { registerServiceWorker } from './js/pwa.js';

const main = document.getElementById('main');
const tabbar = document.getElementById('tabbar');

let cleanup = null;
let navToken = 0;

function parseHash() {
  const raw = location.hash.replace(/^#\/?/, '');
  return raw.split('/').filter(Boolean).map((part) => {
    try {
      return decodeURIComponent(part);
    } catch {
      return part;
    }
  });
}

async function router() {
  const token = ++navToken;
  if (typeof cleanup === 'function') {
    try { cleanup(); } catch { /* ignore */ }
    cleanup = null;
  }

  const parts = parseHash();
  const root = parts[0] || 'home';
  let focused = false;
  let activeTab = root;
  let viewPromise;

  try {
    switch (root) {
      case 'home':
        viewPromise = renderHome(main);
        break;
      case 'checkin':
        focused = true;
        viewPromise = renderCheckin(main, parts[1] || 'urge');
        break;
      case 'history':
        activeTab = 'history';
        viewPromise = renderHistory(main);
        break;
      case 'entry':
        activeTab = 'history';
        viewPromise = renderEntry(main, parts[1] || '');
        break;
      case 'weekly':
        activeTab = 'weekly';
        viewPromise = renderWeekly(main);
        break;
      case 'settings':
        activeTab = 'settings';
        viewPromise = renderSettings(main);
        break;
      default:
        location.hash = '#/home';
        return;
    }

    const cleanupFn = await viewPromise;
    if (token !== navToken) {
      if (typeof cleanupFn === 'function') cleanupFn();
      return;
    }
    if (typeof cleanupFn === 'function') cleanup = cleanupFn;
  } catch (err) {
    console.error(err);
    main.innerHTML = `
      <section class="view">
        <h1 class="display">Something went wrong.</h1>
        <p class="lede">${esc(err?.message || 'The view could not be loaded.')}</p>
        <a class="btn btn-primary" href="#/home">Go home</a>
      </section>`;
  }

  document.body.classList.toggle('is-focused', focused);
  tabbar.hidden = focused;
  tabbar.querySelectorAll('a').forEach((link) => {
    const on = link.dataset.tab === activeTab;
    link.classList.toggle('is-active', on);
    if (on) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  });
  window.scrollTo(0, 0);
}

window.addEventListener('hashchange', router);

if (!location.hash) history.replaceState(null, '', '#/home');
router();
registerServiceWorker();
