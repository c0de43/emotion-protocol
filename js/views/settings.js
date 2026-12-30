import { REPLACEMENT_CATEGORIES, SAFETY_NOTE } from '../content.js';
import { getSettings, saveSettings, exportAll, importAll, eraseAll } from '../store.js';
import { esc, uid, nowISO, downloadFile, toast, fmtDateTime } from '../util.js';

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

export async function renderSettings(container) {
  let settings = await getSettings();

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
          <h2 class="card-title">Backup</h2>
          <p class="step-copy">Your log lives only in this browser. Export it regularly so you don't lose it.</p>
          <p class="backup-status" id="backup-status">${settings.lastExportAt ? `Last export: ${esc(fmtDateTime(settings.lastExportAt))}` : 'No backup exported yet.'}</p>
          <div class="button-row">
            <button class="btn btn-secondary btn-small" id="export-btn" type="button">Export data (.json)</button>
            <button class="btn btn-ghost btn-small" id="import-btn" type="button">Import backup</button>
            <input type="file" id="import-file" accept="application/json,.json" hidden>
          </div>
          <p class="step-hint">Importing replaces everything currently on this device.</p>
        </section>

        <section class="card danger-zone">
          <h2 class="card-title">Erase everything</h2>
          <p class="step-copy">Deletes every entry, writing session, and setting from this device. There is no undo.</p>
          <button class="btn btn-danger-ghost btn-small" id="erase-btn" type="button">Erase all data</button>
        </section>

        <section class="card">
          <h2 class="card-title">About</h2>
          <p class="step-copy">Emotion Protocol walks you through the five-step loop — Stop, Locate, Name, Allow, Act — and keeps one line per run. It is a personal reflection tool, not therapy or a crisis service.</p>
          <p class="safety-note">${esc(SAFETY_NOTE)}</p>
          <ul class="about-list">
            <li>No accounts, no analytics, no third-party requests.</li>
            <li>Entries are stored in this browser with IndexedDB. Clearing site data or losing the device loses them — export backups.</li>
            <li>Version 0.1.0</li>
          </ul>
        </section>
      </section>`;

    wire();
  }

  function wire() {
    // Check-in times
    container.querySelector('#save-times-btn').addEventListener('click', async () => {
      ['morning', 'midday', 'evening'].forEach((kind) => {
        const value = container.querySelector(`#time-${kind}`).value;
        if (value) settings.reminders[kind] = value;
      });
      try {
        await saveSettings(settings);
        toast('Times saved.');
      } catch {
        toast('Could not save times.');
      }
    });

    container.querySelector('#ics-btn').addEventListener('click', () => {
      downloadFile('emotion-protocol-reminders.ics', buildICS(settings.reminders), 'text/calendar;charset=utf-8');
      toast('Calendar reminders downloaded.');
    });

    // Replacement list: remove
    container.querySelectorAll('[data-remove-id]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const cat = btn.dataset.removeCat;
        const id = btn.dataset.removeId;
        settings.replacementList[cat] = (settings.replacementList[cat] || []).filter((item) => item.id !== id);
        try {
          await saveSettings(settings);
          draw();
          toast('Removed.');
        } catch {
          toast('Could not save.');
        }
      });
    });

    // Replacement list: add
    const addItem = async (cat, input) => {
      const label = input.value.trim();
      if (!label) return;
      const list = settings.replacementList[cat] || [];
      if (list.some((item) => item.label.toLowerCase() === label.toLowerCase())) {
        toast('Already on the list.');
        input.value = '';
        return;
      }
      settings.replacementList[cat] = [...list, { id: uid(), label }];
      try {
        await saveSettings(settings);
        draw();
      } catch {
        toast('Could not save.');
      }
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

    // Export
    container.querySelector('#export-btn').addEventListener('click', async () => {
      try {
        const data = await exportAll();
        settings.lastExportAt = nowISO();
        await saveSettings(settings);
        const stamp = new Date().toISOString().slice(0, 10);
        downloadFile(
          `emotion-protocol-backup-${stamp}.json`,
          JSON.stringify({ ...data, settings }, null, 2),
          'application/json'
        );
        const status = container.querySelector('#backup-status');
        if (status) status.textContent = `Last export: ${fmtDateTime(settings.lastExportAt)}`;
        toast('Backup downloaded.');
      } catch (err) {
        console.error(err);
        toast('Could not export.');
      }
    });

    // Import
    const fileInput = container.querySelector('#import-file');
    container.querySelector('#import-btn').addEventListener('click', () => fileInput.click());
    fileInput.addEventListener('change', async () => {
      const file = fileInput.files?.[0];
      if (!file) return;
      try {
        const text = await file.text();
        const data = JSON.parse(text);
        if (!confirm('Import this backup? It will replace everything currently on this device.')) {
          fileInput.value = '';
          return;
        }
        const result = await importAll(data);
        settings = await getSettings();
        draw();
        toast(`Backup imported: ${result.entries} entries, ${result.writing} writing sessions.`);
      } catch (err) {
        console.error(err);
        alert(`Could not import that file: ${err?.message || 'Unknown error'}`);
        fileInput.value = '';
      }
    });

    // Erase
    container.querySelector('#erase-btn').addEventListener('click', async () => {
      if (!confirm('Erase all entries, writing, and settings from this device? This cannot be undone.')) return;
      try {
        await eraseAll();
        try { localStorage.removeItem('ep_writing_draft'); } catch { /* ignore */ }
        settings = await getSettings();
        draw();
        toast('All data erased.');
      } catch (err) {
        console.error(err);
        toast('Could not erase data.');
      }
    });
  }

  draw();
  return null;
}
