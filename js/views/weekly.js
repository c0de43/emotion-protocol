import { CORE_EMOTIONS, SAFETY_NOTE } from '../content.js';
import {
  getEntries,
  getWritingSessions,
  saveWritingSession,
  deleteWritingSession,
  getWeeklyChecks,
  setSaidAloud,
} from '../store.js';
import {
  esc,
  uid,
  nowISO,
  dateKey,
  parseDay,
  addDays,
  startOfWeek,
  fmtDateShort,
  fmtDuration,
  toast,
  unlockAudio,
  chime,
} from '../util.js';
import { createCountdown } from '../timer.js';

const DRAFT_KEY = 'ep_writing_draft';

function readDraft() {
  try { return localStorage.getItem(DRAFT_KEY) || ''; } catch { return ''; }
}

function writeDraft(value) {
  try {
    if (value) localStorage.setItem(DRAFT_KEY, value);
    else localStorage.removeItem(DRAFT_KEY);
  } catch {
    // Draft autosave is optional.
  }
}

function countWords(text) {
  const trimmed = String(text || '').trim();
  return trimmed ? trimmed.split(/\s+/).length : 0;
}

function consecutiveRun(sessions, now) {
  const days = [...new Set(sessions.map((session) => session.dateKey))].sort();
  if (!days.length) return { run: 0, latest: null, active: false };
  const latest = days[days.length - 1];
  const todayKey = dateKey(now);
  const yesterdayKey = dateKey(addDays(now, -1));
  if (latest !== todayKey && latest !== yesterdayKey) return { run: 0, latest, active: false };
  let run = 1;
  for (let i = days.length - 1; i > 0; i -= 1) {
    const cur = parseDay(days[i]);
    const prev = parseDay(days[i - 1]);
    const diff = Math.round((cur.getTime() - prev.getTime()) / 86400000);
    if (diff === 1) run += 1;
    else break;
  }
  return { run, latest, active: latest === todayKey };
}

export async function renderWeekly(container) {
  let alive = true;
  let timer = null;
  let drawing = false;

  function stopTimer() {
    if (timer) {
      timer.stop();
      timer = null;
    }
  }

  function draw({ entries, sessions, checks, now = new Date() }) {
    stopTimer();

    const wkStart = startOfWeek(now);
    const wkEnd = addDays(wkStart, 6);
    const wkKey = dateKey(wkStart);
    const weekStartMs = wkStart.getTime();
    const weekEndMs = addDays(wkStart, 7).getTime();

    const weekEntries = entries.filter((entry) => {
      const t = new Date(entry.createdAt).getTime();
      return t >= weekStartMs && t < weekEndMs;
    });
    const rated = weekEntries.filter((entry) => typeof entry.ratingBefore === 'number' && typeof entry.ratingAfter === 'number');
    const avg = (values) => (values.length ? values.reduce((sum, n) => sum + n, 0) / values.length : null);
    const beforeAvg = avg(rated.map((entry) => entry.ratingBefore));
    const afterAvg = avg(rated.map((entry) => entry.ratingAfter));

    const counts = {};
    weekEntries.forEach((entry) => {
      const id = entry.emotion?.core;
      if (id) counts[id] = (counts[id] || 0) + 1;
    });
    const top = Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 3);
    const maxCount = top.length ? top[0][1] : 1;

    const { run, active } = consecutiveRun(sessions, now);
    const sortedSessions = [...sessions].sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));

    let streakText;
    if (run >= 4) streakText = 'Four days in a row — the full cycle. New topic whenever it runs dry.';
    else if (run > 0 && active) streakText = `${run} of 4 days in a row. Keep going — no editing, just keep the hand moving.`;
    else if (run > 0 && !active) streakText = `${run} day${run === 1 ? '' : 's'} in a row so far. Write today to continue the run.`;
    else if (sessions.length) streakText = 'A new run starts whenever you sit down with it. Four days in a row, 15 minutes each.';
    else streakText = 'Four days in a row, 15 minutes each. Starting tonight counts as day one.';

    const weekLabel = `${fmtDateShort(wkStart)} – ${fmtDateShort(wkEnd)}`;
    const isChecked = Boolean(checks[wkKey]?.saidAloud);
    const draft = readDraft();

    container.innerHTML = `
      <section class="view weekly">
        <header class="page-head">
          <p class="eyebrow">${esc(weekLabel)}</p>
          <h1 class="display">This week</h1>
          <p class="lede">Patterns, without a verdict.</p>
        </header>

        <section class="stat-grid" aria-label="Week summary">
          <div class="stat-card">
            <span class="stat-value">${weekEntries.length}</span>
            <span class="stat-label">run${weekEntries.length === 1 ? '' : 's'} logged this week</span>
          </div>
          <div class="stat-card">
            <span class="stat-value">${rated.length ? `${beforeAvg.toFixed(1)} → ${afterAvg.toFixed(1)}` : '—'}</span>
            <span class="stat-label">avg rating before → after${rated.length ? ` (${rated.length} rated)` : ''}</span>
          </div>
        </section>

        <section class="card">
          <h2 class="card-title">Most named</h2>
          ${top.length
            ? top.map(([id, count]) => {
              const found = CORE_EMOTIONS.find((item) => item.id === id);
              const pct = Math.round((count / maxCount) * 100);
              return `<div class="bar-row">
                <span class="bar-label">${esc(found?.label || id)}</span>
                <span class="bar-track"><span class="bar-fill" style="width:${pct}%"></span></span>
                <span class="bar-count">${count}</span>
              </div>`;
            }).join('')
            : '<p class="muted">No named emotions this week yet.</p>'}
          <p class="quiet-note left">A higher or unchanged number isn't a failure. The rating is just a check-in, not a score.</p>
        </section>

        <section class="card writing-card">
          <div class="section-head">
            <h2 class="card-title">Expressive writing</h2>
            <span class="pill">15 min</span>
          </div>
          <p class="step-copy">Write about what bothers you most and what you feel about it. No editing. New topic when it runs dry.</p>
          <div class="writing-streak" aria-label="${Math.min(run, 4)} of 4 consecutive days">
            ${[0, 1, 2, 3].map((i) => `<span class="streak-dot${i < Math.min(run, 4) ? ' is-on' : ''}">${i + 1}</span>`).join('')}
          </div>
          <p class="step-hint" id="streak-label">${esc(streakText)}</p>
          <textarea class="textarea writing-area" id="writing-text" rows="8" placeholder="Start anywhere. No one else will read this." aria-label="Expressive writing">${esc(draft)}</textarea>
          <div class="writing-controls">
            <span class="writing-timer" id="writing-timer">15:00</span>
            <button class="btn btn-secondary btn-small" id="writing-toggle" type="button">Start timer</button>
            <button class="btn btn-primary btn-small" id="writing-save" type="button">Save session</button>
          </div>
          ${sortedSessions.length ? `
            <details class="past-writing">
              <summary>Past sessions (${sortedSessions.length})</summary>
              <ul class="writing-list">
                ${sortedSessions.map((session) => `<li>
                  <div class="writing-row">
                    <details>
                      <summary>${esc(fmtDateShort(parseDay(session.dateKey)))} · ${countWords(session.text)} words${session.durationSeconds ? ` · ${Math.round(session.durationSeconds / 60)} min` : ''}</summary>
                      <p class="past-text">${esc(session.text)}</p>
                    </details>
                    <button class="text-btn danger" type="button" data-del-writing="${esc(session.id)}">Delete</button>
                  </div>
                </li>`).join('')}
              </ul>
            </details>` : ''}
          <p class="quiet-note left">${sessions.length} saved writing session${sessions.length === 1 ? '' : 's'} so far.</p>
        </section>

        <section class="card">
          <h2 class="card-title">Say it aloud</h2>
          <p class="step-copy">Once a week, tell one person you trust one thing you felt and what triggered it.</p>
          <label class="check-row">
            <input type="checkbox" id="said-aloud" ${isChecked ? 'checked' : ''}>
            <span>I said it aloud this week.</span>
          </label>
        </section>

        <p class="safety-note">${esc(SAFETY_NOTE)}</p>
      </section>`;

    // Writing timer and draft
    const textarea = container.querySelector('#writing-text');
    const timerLabel = container.querySelector('#writing-timer');
    const toggleBtn = container.querySelector('#writing-toggle');
    const saveBtn = container.querySelector('#writing-save');

    textarea.addEventListener('input', () => writeDraft(textarea.value));

    function setToggleLabel() {
      if (!timer) {
        toggleBtn.textContent = 'Start timer';
        return;
      }
      if (timer.isDone) {
        toggleBtn.textContent = 'Time’s up';
        toggleBtn.disabled = true;
        return;
      }
      toggleBtn.textContent = timer.isRunning ? 'Pause' : 'Resume';
    }

    toggleBtn.addEventListener('click', () => {
      unlockAudio();
      if (!timer) {
        const total = 900;
        timer = createCountdown({
          seconds: total,
          onTick(secondsLeft) {
            timerLabel.textContent = fmtDuration(secondsLeft);
          },
          onDone() {
            if (!alive) return;
            timerLabel.textContent = '0:00';
            setToggleLabel();
            toast('Fifteen minutes. Finish whenever you are ready.');
            chime();
          },
        });
        timer.start();
      } else if (timer.isRunning) {
        timer.pause();
      } else if (!timer.isDone) {
        timer.start();
      }
      setToggleLabel();
    });

    saveBtn.addEventListener('click', async () => {
      const text = textarea.value.trim();
      if (!text) {
        toast('Nothing to save yet.');
        return;
      }
      const durationSeconds = timer ? Math.round(timer.totalSeconds - timer.remainingSeconds) : 0;
      try {
        await saveWritingSession({
          id: uid(),
          dateKey: dateKey(new Date()),
          createdAt: nowISO(),
          durationSeconds: Math.max(0, durationSeconds),
          text,
        });
        writeDraft('');
        toast('Writing saved.');
        await loadAndDraw();
      } catch (err) {
        console.error(err);
        toast('Could not save that session.');
      }
    });

    container.querySelectorAll('[data-del-writing]').forEach((btn) => {
      btn.addEventListener('click', async (event) => {
        event.preventDefault();
        event.stopPropagation();
        if (!confirm('Delete this writing session? This cannot be undone.')) return;
        try {
          await deleteWritingSession(btn.dataset.delWriting);
          toast('Session deleted.');
          await loadAndDraw();
        } catch (err) {
          console.error(err);
          toast('Could not delete that session.');
        }
      });
    });

    container.querySelector('#said-aloud').addEventListener('change', async (event) => {
      const checked = event.target.checked;
      try {
        await setSaidAloud(wkKey, checked);
        toast(checked ? 'Marked for this week.' : 'Unmarked.');
      } catch (err) {
        console.error(err);
        event.target.checked = !checked;
        toast('Could not save that.');
      }
    });
  }

  async function loadAndDraw() {
    if (drawing) return;
    drawing = true;
    try {
      const [entries, sessions, checks] = await Promise.all([
        getEntries(),
        getWritingSessions(),
        getWeeklyChecks(),
      ]);
      if (!alive) return;
      draw({ entries, sessions, checks, now: new Date() });
    } finally {
      drawing = false;
    }
  }

  await loadAndDraw();

  return () => {
    alive = false;
    stopTimer();
  };
}
