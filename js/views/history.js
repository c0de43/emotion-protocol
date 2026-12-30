import { getEntries, getEntry, saveEntry, deleteEntry, getSettings } from '../store.js';
import { KIND_LABELS, REPLACEMENT_CATEGORIES } from '../content.js';
import { esc, cap, fmtTime, dateKey, dayHeading, toast } from '../util.js';
import { emotionText, ratingText, entryRowHTML } from '../ui.js';

export async function renderHistory(container) {
  const entries = await getEntries();
  const groups = [];
  for (const entry of entries) {
    const key = dateKey(new Date(entry.createdAt));
    let group = groups[groups.length - 1];
    if (!group || group.key !== key) {
      group = { key, items: [] };
      groups.push(group);
    }
    group.items.push(entry);
  }

  container.innerHTML = `
    <section class="view history">
      <header class="page-head">
        <p class="eyebrow">The log</p>
        <h1 class="display">One line per run.</h1>
        <p class="lede">The log is the only evidence you'll have that this is working.</p>
      </header>

      ${entries.length
        ? groups.map((group) => `
          <section class="log-group">
            <h2 class="log-day">${esc(dayHeading(group.key))}</h2>
            <ul class="entry-list">${group.items.map(entryRowHTML).join('')}</ul>
          </section>`).join('')
        : `<div class="empty-card">
            <p>Nothing logged yet. Your first line will appear here after a check-in.</p>
            <a class="btn btn-primary btn-small empty-action" href="#/checkin/urge">Start a check-in</a>
          </div>`}

      <p class="quiet-note">The urge passing is not the success condition. The log is the evidence.</p>
    </section>`;

  return null;
}

export async function renderEntry(container, id) {
  const [entry, settings] = await Promise.all([getEntry(id), getSettings()]);
  if (!entry) {
    container.innerHTML = `
      <section class="view">
        <a class="back-link" href="#/history">← Full log</a>
        <div class="empty-card"><p>That entry could not be found.</p></div>
      </section>`;
    return null;
  }

  let pickLabel = '';
  if (entry.replacementPick) {
    for (const cat of REPLACEMENT_CATEGORIES) {
      const found = settings.replacementList[cat.id]?.find((item) => item.id === entry.replacementPick);
      if (found) {
        pickLabel = `${cat.label}: ${found.label}`;
        break;
      }
    }
  }

  const bodyText = (entry.body || []).map(cap).join(' · ') || '—';
  const sensText = (entry.sensations || []).map(cap).join(' · ') || '—';
  const emotion = emotionText(entry);
  const dayKey = dateKey(new Date(entry.createdAt));

  container.innerHTML = `
    <section class="view entry-view">
      <a class="back-link" href="#/history">← Full log</a>
      <header class="page-head entry-head">
        <p class="eyebrow">${esc(dayHeading(dayKey))} · ${esc(fmtTime(entry.createdAt))} · ${esc(KIND_LABELS[entry.kind] || 'Check-in')}</p>
        <h1 class="display entry-title">${esc(emotion)}</h1>
        <p class="rating-big">${esc(ratingText(entry))}<span>before → after</span></p>
      </header>

      <dl class="summary detail-summary">
        <div><dt>Trigger</dt><dd>${esc(entry.trigger || '—')}</dd></div>
        <div><dt>Body</dt><dd>${esc(bodyText)}</dd></div>
        <div><dt>Sensations</dt><dd>${esc(sensText)}</dd></div>
        <div><dt>Emotion</dt><dd>${esc(emotion)}</dd></div>
        <div><dt>Description</dt><dd>${esc(entry.emotion?.description || '—')}</dd></div>
        <div><dt>Before → after</dt><dd>${esc(ratingText(entry))}</dd></div>
        <div><dt>Allow</dt><dd>${typeof entry.allowSeconds === 'number' && entry.allowSeconds > 0 ? `${esc(entry.allowSeconds)} seconds` : '—'}</dd></div>
        <div><dt>Action</dt><dd>${esc(entry.action || '—')}</dd></div>
        ${pickLabel ? `<div><dt>After pick</dt><dd>${esc(pickLabel)}</dd></div>` : ''}
      </dl>

      <section class="card edit-card">
        <h2 class="card-title">Edit the log line</h2>
        <div class="field">
          <label class="field-label" for="edit-trigger">Trigger</label>
          <input class="input" id="edit-trigger" type="text" maxlength="140" value="${esc(entry.trigger || '')}" autocomplete="off">
        </div>
        <div class="field">
          <label class="field-label" for="edit-action">Action</label>
          <textarea class="textarea" id="edit-action" rows="2" maxlength="300">${esc(entry.action || '')}</textarea>
        </div>
        <div class="edit-actions">
          <button class="btn btn-primary btn-small" id="save-entry-btn" type="button">Save changes</button>
          <button class="btn btn-danger-ghost btn-small" id="delete-entry-btn" type="button">Delete entry</button>
        </div>
      </section>
    </section>`;

  container.querySelector('#save-entry-btn').addEventListener('click', async () => {
    const trigger = container.querySelector('#edit-trigger').value.trim();
    const action = container.querySelector('#edit-action').value.trim();
    entry.trigger = trigger || null;
    entry.action = action || null;
    await saveEntry(entry);
    toast('Saved.');
    await renderEntry(container, id);
  });

  container.querySelector('#delete-entry-btn').addEventListener('click', async () => {
    if (!confirm('Delete this entry? This cannot be undone.')) return;
    await deleteEntry(id);
    toast('Entry deleted.');
    location.hash = '#/history';
  });

  return null;
}
