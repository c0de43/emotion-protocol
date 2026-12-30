import { REPLACEMENT_CATEGORIES } from '../content.js';
import { getSettings, saveSettings } from '../store.js';
import { esc, uid, downloadFile, toast } from '../util.js';

function icsDateTime(hhmm, base = new Date()) {
  const [h, m] = String(hhmm || '08:00').split(':').map(Number);
  const d = new Date(
    base.getFullYear(),
    base.getMonth(),
    base.getDate(),
    Number.isFinite(h) ? h : 8,
    Number.isFinite(m) ? m : 0,
    0
  );
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}T${pad(d.getHours())}${pad(d.getMinutes())}00`;
}

function icsEscape(value) {
  return String(value).replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;');
}

function buildICS(reminders) {
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Emotion Protocol//Reminders//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
  ];
  const items = [
    ['morning', 'Morning check-in', '08:00'],
    ['midday', 'Midday check-in', '13:00'],
    ['evening', 'Evening check-in', '20:00'],
  ];
  items.forEach(([kind, label, fallback]) => {
    const start = icsDateTime(reminders?.[kind] || fallback);
    lines.push(
      'BEGIN:VEVENT',
      `UID:${kind}-${stamp}@emotion-protocol`,
      `DTSTAMP:${stamp}`,
      `DTSTART:${start}`,
      'DURATION:PT5M',
      'RRULE:FREQ=DAILY',
      `SUMMARY:${icsEscape(`Emotion Protocol — ${label}`)}`,
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      `DESCRIPTION:${icsEscape(label)}`,
      'TRIGGER:-PT0M',
      'END:VALARM',
      'END:VEVENT'
    );
  });
  lines.push('END:VCALENDAR');
  return `${lines.join('\r\n')}\r\n`;
}

export function renderSettings(container) {
  let settings = getSettings();

  function draw() {
    container.innerHTML = `
      <section class="view settings">
        <header class="page-head">
          <p class="eyebrow">Preferences</p>
          <h1 class="display">Settings</h1>
          <p class="lede">Small adjustments. Nothing here leaves your device.</p>
        </header>

        <section class="card">
          <h2 class="card-title">Check-in times</h2>
          <p class="step-copy">The three fixed times. The loop also runs at every urge, any time.</p>
          <div class="settings-grid">
            ${[['morning', 'Morning'], ['midday', 'Midday'], ['evening', 'Evening']].map(([kind, label]) => `
              <div class="time-field">
                <label for="time-${kind}">${label}</label>
                <input class="input input-time" id="time-${kind}" type="time" value="${esc(settings.reminders[kind] || '')}">
              </div>`).join('')}
          </div>
          <div class="button-row">
            <button class="btn btn-secondary btn-small" id="save-times-btn" type="button">Save times</button>
            <button class="btn btn-ghost btn-small" id="ics-btn" type="button">Download calendar reminders (.ics)</button>
          </div>
          <p class="step-hint">Calendar reminders are the reliable way to get nudges on a phone. Import the file once and the three alarms repeat daily.</p>
        </section>

        <section class="card">
          <h2 class="card-title">Replacement list</h2>
          <p class="step-copy">Two items each — what you'll do instead. Keep it real-world, never a screen.</p>
          ${REPLACEMENT_CATEGORIES.map((cat) => {
            const items = settings.replacementList[cat.id] || [];
            return `<div class="replace-edit-group">
              <p class="replace-cat">${esc(cat.label)} <span class="optional">${esc(cat.hint)}</span></p>
              ${items.map((item) => `<div class="replace-item">
                <span>${esc(item.label)}</span>
                <button class="remove-btn" type="button" data-remove-cat="${cat.id}" data-remove-id="${esc(item.id)}" aria-label="Remove ${esc(item.label)}">×</button>
              </div>`).join('')}
              <div class="add-row">
                <input class="input input-small" type="text" maxlength="80" placeholder="Add to ${esc(cat.label.toLowerCase())}…" data-add-cat="${cat.id}" aria-label="Add item to ${esc(cat.label)}" autocomplete="off">
                <button class="btn btn-ghost btn-small" type="button" data-add-btn="${cat.id}">Add</button>
              </div>
            </div>`;
          }).join('')}
        </section>

        <section class="card">
          <h2 class="card-title">About</h2>
          <p class="step-copy">Emotion Protocol walks you through the five-step loop — Stop, Locate, Name, Allow, Act — and ends with a screenshot-ready summary. It is a personal reflection tool.</p>
          <ul class="about-list">
            <li>No accounts, no analytics, no third-party requests.</li>
            <li>Check-ins and summaries are never saved. The only things kept on this device are your preferences: check-in times, replacement list, and custom words.</li>
            <li>Version 0.2.0</li>
          </ul>
        </section>
      </section>`;

    wire();
  }

  function wire() {
    container.querySelector('#save-times-btn').addEventListener('click', () => {
      ['morning', 'midday', 'evening'].forEach((kind) => {
        const value = container.querySelector(`#time-${kind}`).value;
        if (value) settings.reminders[kind] = value;
      });
      toast(saveSettings(settings) ? 'Times saved.' : 'Could not save times.');
    });

    container.querySelector('#ics-btn').addEventListener('click', () => {
      downloadFile('emotion-protocol-reminders.ics', buildICS(settings.reminders), 'text/calendar;charset=utf-8');
      toast('Calendar reminders downloaded.');
    });

    container.querySelectorAll('[data-remove-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const cat = btn.dataset.removeCat;
        const id = btn.dataset.removeId;
        settings.replacementList[cat] = (settings.replacementList[cat] || []).filter((item) => item.id !== id);
        if (saveSettings(settings)) {
          draw();
          toast('Removed.');
        } else {
          toast('Could not save.');
        }
      });
    });

    const addItem = (cat, input) => {
      const label = input.value.trim();
      if (!label) return;
      const list = settings.replacementList[cat] || [];
      if (list.some((item) => item.label.toLowerCase() === label.toLowerCase())) {
        toast('Already on the list.');
        input.value = '';
        return;
      }
      settings.replacementList[cat] = [...list, { id: uid(), label }];
      if (saveSettings(settings)) draw();
      else toast('Could not save.');
    };

    container.querySelectorAll('[data-add-cat]').forEach((input) => {
      const cat = input.dataset.addCat;
      const btn = container.querySelector(`[data-add-btn="${cat}"]`);
      btn.addEventListener('click', () => addItem(cat, input));
      input.addEventListener('keydown', (event) => {
        if (event.key === 'Enter') {
          event.preventDefault();
          addItem(cat, input);
        }
      });
    });
  }

  draw();
  return null;
}
