import { getSettings } from '../store.js';
import { esc } from '../util.js';

function greeting() {
  const hour = new Date().getHours();
  if (hour < 5) return 'Still awake';
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

export function renderHome(container) {
  const settings = getSettings();
  const dateLine = new Date().toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' });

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

      <section class="home-note" aria-label="About saving">
        <p><strong>No logs are saved.</strong> Each loop ends with a summary to screenshot and keep wherever you like.</p>
        <p>The urge passing is not the success condition.</p>
      </section>
    </section>`;

  return null;
}
