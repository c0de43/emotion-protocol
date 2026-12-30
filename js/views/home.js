import { getEntries, getSettings } from '../store.js';
import { esc } from '../util.js';
import { entryRowHTML } from '../ui.js';

function greeting() {
  const hour = new Date().getHours();
  if (hour < 5) return 'Still awake';
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

export async function renderHome(container) {
  const [entries, settings] = await Promise.all([getEntries(), getSettings()]);
  const recent = entries.slice(0, 3);
  const today = new Date();
  const dateLine = today.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' });

  const tiles = [
    ['morning', 'Morning'],
    ['midday', 'Midday'],
    ['evening', 'Evening'],
  ];

  container.innerHTML = `
    <section class="view home">
      <header class="home-head">
        <p class="eyebrow">${esc(dateLine)}</p>
        <h1 class="display">${esc(greeting())}.</h1>
        <p class="lede">What are you noticing right now?</p>
      </header>

      <a class="urge-card" href="#/checkin/urge">
        <span class="urge-kicker">When it hits</span>
        <span class="urge-title">I have an urge</span>
        <span class="urge-sub">Begin the loop — Stop, Locate, Name, Allow, Act.</span>
        <span class="urge-arrow" aria-hidden="true">→</span>
      </a>

      <section class="fixed-checkins" aria-label="Fixed check-ins">
        <h2 class="section-label">Three fixed times</h2>
        <div class="checkin-grid">
          ${tiles.map(([kind, label]) => `
            <a class="checkin-tile" href="#/checkin/${kind}">
              <span class="tile-label">${label}</span>
              <span class="tile-time">${esc(settings.reminders[kind] || '')}</span>
              <span class="tile-go">Begin →</span>
            </a>`).join('')}
        </div>
      </section>

      <section class="recent" aria-label="Recent log entries">
        <div class="section-head">
          <h2 class="section-label">Recent</h2>
          ${entries.length ? '<a class="text-link" href="#/history">Full log →</a>' : ''}
        </div>
        ${recent.length
          ? `<ul class="entry-list">${recent.map(entryRowHTML).join('')}</ul>`
          : `<div class="empty-card"><p>Your log will appear here after your first loop. One line per run.</p><a class="btn btn-primary btn-small empty-action" href="#/checkin/urge">Start your first check-in</a></div>`}
      </section>

      <p class="quiet-note">The urge passing is not the success condition. The log is the evidence.</p>
    </section>`;

  return null;
}
