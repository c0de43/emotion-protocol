import {
  CORE_EMOTIONS,
  BODY_LOCATIONS,
  SENSATIONS,
  KIND_LABELS,
  REPLACEMENT_CATEGORIES,
  SAFETY_NOTE,
  STEPS,
} from '../content.js';
import { getSettings, saveSettings, saveEntry } from '../store.js';
import { esc, cap, uid, nowISO, fmtDuration, unlockAudio, chime, toast } from '../util.js';
import { createCountdown } from '../timer.js';
import { ringMarkup, updateRing, emotionText, ratingText } from '../ui.js';

const VALID_KINDS = ['urge', 'morning', 'midday', 'evening', 'adHoc'];

function chipsHTML(values, selected) {
  return values.map((value) => {
    const on = selected.includes(value);
    return `<button class="chip${on ? ' is-selected' : ''}" type="button" data-value="${esc(value)}" aria-pressed="${on}">${esc(cap(value))}</button>`;
  }).join('');
}

function wireToggleChips(chipContainer, selection) {
  if (!chipContainer) return;
  chipContainer.querySelectorAll('.chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      const value = chip.dataset.value;
      const index = selection.indexOf(value);
      if (index >= 0) selection.splice(index, 1);
      else selection.push(value);
      const on = selection.includes(value);
      chip.classList.toggle('is-selected', on);
      chip.setAttribute('aria-pressed', String(on));
    });
  });
}

export async function renderCheckin(container, rawKind = 'urge') {
  const kind = VALID_KINDS.includes(rawKind) ? rawKind : 'urge';
  const settings = await getSettings();

  const state = {
    step: 0,
    kind,
    body: [],
    sensations: [],
    core: null,
    detail: null,
    description: '',
    ratingBefore: 5,
    ratingAfter: null,
    allowSeconds: 0,
    action: '',
    trigger: '',
    entry: null,
  };

  let alive = true;
  let timer = null;
  let sitTimer = null;

  function clearTimer() {
    if (timer) {
      timer.stop();
      timer = null;
    }
  }

  function clearSitTimer() {
    if (sitTimer) {
      sitTimer.stop();
      sitTimer = null;
    }
  }

  function wireLeave() {
    const btn = container.querySelector('#leave-btn');
    if (!btn) return;
    btn.addEventListener('click', () => {
      const untouched = state.step === 0 && !state.core && !state.body.length && !state.sensations.length && !state.action && !state.trigger;
      if (untouched) {
        location.hash = '#/home';
        return;
      }
      if (confirm('Leave this check-in? This run will not be saved.')) location.hash = '#/home';
    });
  }

  function headerHTML() {
    return `<header class="flow-head">
      <div class="flow-top">
        <button class="text-btn" id="leave-btn" type="button">${state.step === 0 ? 'Cancel' : 'Leave'}</button>
        <span class="flow-kind">${esc(KIND_LABELS[kind])} check-in</span>
        <span class="flow-count">${state.step + 1} / ${STEPS.length}</span>
      </div>
      <div class="progress-track" role="progressbar" aria-valuemin="0" aria-valuemax="${STEPS.length}" aria-valuenow="${state.step + 1}" aria-label="Check-in progress">
        ${STEPS.map((_, i) => `<span class="progress-seg${i <= state.step ? ' is-on' : ''}"></span>`).join('')}
      </div>
      <p class="step-name">Step ${state.step + 1} · ${STEPS[state.step]}</p>
    </header>`;
  }

  function goStep(step) {
    clearTimer();
    if (step !== 5) clearSitTimer();
    state.step = step;
    renderStep();
    window.scrollTo(0, 0);
  }

  // ---------- Step 1: Stop ----------
  function renderStop() {
    container.innerHTML = `${headerHTML()}
      <section class="step-card step-stop">
        <h1 class="step-title">Put the phone down.</h1>
        <p class="step-copy">Set it out of reach. Take three slow breaths — let each exhale run longer than the inhale.</p>
        <div class="timer-wrap">${ringMarkup(30, 'seconds')}</div>
        <p class="step-hint center" id="stop-hint">Breathe in. Breathe out.</p>
        <div class="flow-nav">
          <span></span>
          <button class="btn btn-primary" id="next-btn" type="button" disabled>Continue</button>
        </div>
        <button class="text-btn center" id="skip-timer-btn" type="button">Skip the timer</button>
      </section>`;
    wireLeave();

    const nextBtn = container.querySelector('#next-btn');
    const skipBtn = container.querySelector('#skip-timer-btn');
    const hint = container.querySelector('#stop-hint');
    const total = 30;

    timer = createCountdown({
      seconds: total,
      onTick(secondsLeft) {
        updateRing(container, secondsLeft / total, secondsLeft);
      },
      onDone() {
        if (!alive) return;
        nextBtn.disabled = false;
        skipBtn.hidden = true;
        hint.textContent = 'Ready.';
        chime();
      },
    });
    timer.start();

    nextBtn.addEventListener('click', () => goStep(1));
    skipBtn.addEventListener('click', () => goStep(1));
  }

  // ---------- Step 2: Locate ----------
  function renderLocate() {
    let bodyList = [...new Set([...BODY_LOCATIONS, ...settings.customBody])];
    let sensList = [...new Set([...SENSATIONS, ...settings.customSensations])];

    container.innerHTML = `${headerHTML()}
      <section class="step-card">
        <h1 class="step-title">Where do you feel it?</h1>
        <p class="step-copy">Bring attention to the body. Tap anything that fits.</p>
        <fieldset class="chip-field">
          <legend class="field-label">Where in the body</legend>
          <div class="chips" id="body-chips">${chipsHTML(bodyList, state.body)}</div>
          <div class="add-row">
            <input class="input input-small" id="custom-body-input" type="text" placeholder="Somewhere else…" maxlength="30" autocomplete="off" aria-label="Add another body location">
            <button class="btn btn-ghost btn-small" id="add-body-btn" type="button">Add</button>
          </div>
        </fieldset>
        <fieldset class="chip-field locate-sensations">
          <legend class="field-label">What does it feel like</legend>
          <div class="chips" id="sens-chips">${chipsHTML(sensList, state.sensations)}</div>
          <div class="add-row">
            <input class="input input-small" id="custom-sens-input" type="text" placeholder="Another word…" maxlength="30" autocomplete="off" aria-label="Add another sensation word">
            <button class="btn btn-ghost btn-small" id="add-sens-btn" type="button">Add</button>
          </div>
        </fieldset>
        <p class="step-hint">Suggested pace: about 30 seconds. Skip anything that doesn't fit.</p>
      </section>
      <div class="flow-nav">
        <button class="btn btn-ghost" id="back-btn" type="button">Back</button>
        <button class="btn btn-primary" id="next-btn" type="button">Continue</button>
      </div>`;
    wireLeave();

    const bodyChips = container.querySelector('#body-chips');
    const sensChips = container.querySelector('#sens-chips');
    wireToggleChips(bodyChips, state.body);
    wireToggleChips(sensChips, state.sensations);

    function wireAdd(inputSelector, buttonSelector, chipsEl, listGetter, listSetter, selection, customKey, defaults) {
      const input = container.querySelector(inputSelector);
      const button = container.querySelector(buttonSelector);
      const add = () => {
        const raw = input.value.trim();
        if (!raw) return;
        const currentList = listGetter();
        const existing = currentList.find((item) => item.toLowerCase() === raw.toLowerCase());
        const stored = existing || raw;
        if (!existing) {
          listSetter([...currentList, stored]);
          if (!settings[customKey].includes(stored)) {
            settings[customKey] = [...new Set([...settings[customKey], stored])];
            saveSettings(settings).catch(() => {});
          }
          chipsEl.innerHTML = chipsHTML([...new Set([...defaults, ...(customKey === 'customBody' ? settings.customBody : settings.customSensations)])], selection);
          wireToggleChips(chipsEl, selection);
        }
        if (!selection.includes(stored)) selection.push(stored);
        chipsEl.querySelectorAll('.chip').forEach((chip) => {
          const on = selection.includes(chip.dataset.value);
          chip.classList.toggle('is-selected', on);
          chip.setAttribute('aria-pressed', String(on));
        });
        input.value = '';
      };
      button.addEventListener('click', add);
      input.addEventListener('keydown', (event) => {
        if (event.key === 'Enter') {
          event.preventDefault();
          add();
        }
      });
    }

    wireAdd(
      '#custom-body-input', '#add-body-btn', bodyChips,
      () => bodyList, (value) => { bodyList = value; },
      state.body, 'customBody', BODY_LOCATIONS
    );
    wireAdd(
      '#custom-sens-input', '#add-sens-btn', sensChips,
      () => sensList, (value) => { sensList = value; },
      state.sensations, 'customSensations', SENSATIONS
    );

    container.querySelector('#back-btn').addEventListener('click', () => goStep(0));
    container.querySelector('#next-btn').addEventListener('click', () => goStep(2));
  }

  // ---------- Step 3: Name ----------
  function renderName() {
    const coreObj = CORE_EMOTIONS.find((e) => e.id === state.core);

    container.innerHTML = `${headerHTML()}
      <section class="step-card">
        <h1 class="step-title">Name what you notice.</h1>
        <p class="step-copy">Say it softly to yourself: <em>“I'm noticing ___.”</em> Start with one of the six.</p>
        <div class="emotion-grid" id="core-grid">
          ${CORE_EMOTIONS.map((e) => `<button class="emotion-btn${state.core === e.id ? ' is-selected' : ''}" type="button" data-core="${e.id}" aria-pressed="${state.core === e.id}">${esc(e.label)}</button>`).join('')}
        </div>
        <div class="detail-wrap" id="detail-wrap"${coreObj ? '' : ' hidden'}>
          <p class="field-label">Narrow it <span class="optional">optional</span></p>
          <div class="chips" id="detail-chips">
            ${coreObj ? coreObj.details.map((detail) => `<button class="chip${state.detail === detail ? ' is-selected' : ''}" type="button" data-detail="${esc(detail)}" aria-pressed="${state.detail === detail}">${esc(cap(detail))}</button>`).join('') : ''}
          </div>
        </div>
        <div class="field">
          <label class="field-label" for="describe-input">No word fits? Describe the sensation</label>
          <textarea class="textarea" id="describe-input" rows="2" maxlength="300" placeholder="e.g., a tight, buzzing pressure behind my ribs">${esc(state.description)}</textarea>
        </div>
        <div class="rating-field">
          <label class="field-label" for="rating-before">How intense is it right now? <span class="optional">0–10</span></label>
          <div class="rating-row">
            <span class="rating-anchor">0</span>
            <input class="range" id="rating-before" type="range" min="0" max="10" step="1" value="${state.ratingBefore}">
            <span class="rating-anchor">10</span>
            <output class="rating-value" id="rating-before-out" for="rating-before">${state.ratingBefore}</output>
          </div>
          <div class="rating-scale"><span>barely there</span><span>overwhelming</span></div>
        </div>
        <p class="field-error" id="name-error" hidden>Choose a word, or describe the sensation.</p>
        <p class="step-hint">Suggested pace: about 1 minute.</p>
      </section>
      <div class="flow-nav">
        <button class="btn btn-ghost" id="back-btn" type="button">Back</button>
        <button class="btn btn-primary" id="next-btn" type="button">Continue</button>
      </div>`;
    wireLeave();

    const errorEl = container.querySelector('#name-error');

    container.querySelectorAll('[data-core]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.core;
        state.core = state.core === id ? null : id;
        state.detail = null;
        renderName();
      });
    });

    container.querySelectorAll('[data-detail]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const detail = btn.dataset.detail;
        state.detail = state.detail === detail ? null : detail;
        container.querySelectorAll('[data-detail]').forEach((chip) => {
          const on = chip.dataset.detail === state.detail;
          chip.classList.toggle('is-selected', on);
          chip.setAttribute('aria-pressed', String(on));
        });
      });
    });

    const descInput = container.querySelector('#describe-input');
    descInput.addEventListener('input', () => {
      state.description = descInput.value;
      errorEl.hidden = true;
    });

    const range = container.querySelector('#rating-before');
    const out = container.querySelector('#rating-before-out');
    range.addEventListener('input', () => {
      state.ratingBefore = Number(range.value);
      out.textContent = String(state.ratingBefore);
    });

    container.querySelector('#back-btn').addEventListener('click', () => goStep(1));
    container.querySelector('#next-btn').addEventListener('click', () => {
      if (!state.core && !state.description.trim()) {
        errorEl.hidden = false;
        return;
      }
      goStep(3);
    });
  }

  // ---------- Step 4: Allow ----------
  function renderAllow() {
    container.innerHTML = `${headerHTML()}
      <section class="step-card step-allow">
        <h1 class="step-title">Allow it to be here.</h1>
        <p class="step-copy">For 90 seconds, rest attention on the sensation. No fixing, no analyzing, no arguing. Stay with it even if the number doesn't drop.</p>
        <div class="timer-wrap">${ringMarkup(90, 'seconds')}</div>
        <p class="step-hint center" id="allow-hint">Let it be there.</p>
        <div id="after-rating" hidden>
          <div class="rating-field">
            <label class="field-label" for="rating-after">Rate it again</label>
            <div class="rating-row">
              <span class="rating-anchor">0</span>
              <input class="range" id="rating-after" type="range" min="0" max="10" step="1" value="${state.ratingBefore}">
              <span class="rating-anchor">10</span>
              <output class="rating-value" id="rating-after-out" for="rating-after">${state.ratingBefore}</output>
            </div>
            <div class="rating-scale"><span>barely there</span><span>overwhelming</span></div>
          </div>
        </div>
        <div class="flow-nav">
          <button class="btn btn-ghost" id="back-btn" type="button">Back</button>
          <button class="btn btn-primary" id="next-btn" type="button" disabled>Continue</button>
        </div>
        <button class="text-btn center" id="end-early-btn" type="button">End early</button>
        <p class="safety-note">${esc(SAFETY_NOTE)}</p>
      </section>`;
    wireLeave();
    unlockAudio();

    const nextBtn = container.querySelector('#next-btn');
    const hint = container.querySelector('#allow-hint');
    const endEarly = container.querySelector('#end-early-btn');
    const afterWrap = container.querySelector('#after-rating');
    const afterRange = container.querySelector('#rating-after');
    const afterOut = container.querySelector('#rating-after-out');
    const total = 90;

    state.ratingAfter = null;
    state.allowSeconds = 0;

    timer = createCountdown({
      seconds: total,
      onTick(secondsLeft) {
        updateRing(container, secondsLeft / total, secondsLeft);
      },
      onDone() {
        if (!alive) return;
        state.ratingAfter = state.ratingBefore;
        state.allowSeconds = total;
        afterWrap.hidden = false;
        nextBtn.disabled = false;
        endEarly.hidden = true;
        hint.textContent = "Time's up. Rate it again, then continue.";
        chime();
      },
    });
    timer.start();

    endEarly.addEventListener('click', () => {
      if (timer) state.allowSeconds = Math.min(total, Math.round(timer.elapsedSeconds));
      clearTimer();
      state.ratingAfter = null;
      goStep(4);
    });

    afterRange.addEventListener('input', () => {
      state.ratingAfter = Number(afterRange.value);
      afterOut.textContent = String(state.ratingAfter);
    });

    container.querySelector('#back-btn').addEventListener('click', () => goStep(2));
    nextBtn.addEventListener('click', () => {
      if (nextBtn.disabled) return;
      state.ratingAfter = Number(afterRange.value);
      state.allowSeconds = total;
      goStep(4);
    });
  }

  // ---------- Step 5: Act ----------
  function renderAct() {
    container.innerHTML = `${headerHTML()}
      <section class="step-card">
        <h1 class="step-title">What does this feeling need?</h1>
        <p class="step-copy">One small step in the real world: send the message, set the boundary, five minutes on the task, rest.</p>
        <p class="step-hint strong-hint">If the emotion pushes you to avoid something that is actually safe, do that thing in a small dose — opposite action. <strong>Never a screen as the step.</strong></p>
        <div class="field">
          <label class="field-label" for="action-input">One small step</label>
          <textarea class="textarea" id="action-input" rows="2" maxlength="300" placeholder="e.g., send the message, step outside, five minutes on the task">${esc(state.action)}</textarea>
        </div>
        <div class="field">
          <label class="field-label" for="trigger-input">What set this off? <span class="optional">optional</span></label>
          <input class="input" id="trigger-input" type="text" maxlength="140" placeholder="e.g., opened my laptop, a message from…" value="${esc(state.trigger)}" autocomplete="off">
        </div>
      </section>
      <div class="flow-nav">
        <span></span>
        <button class="btn btn-primary" id="next-btn" type="button">Log it &amp; finish</button>
      </div>`;
    wireLeave();

    const actionInput = container.querySelector('#action-input');
    const triggerInput = container.querySelector('#trigger-input');
    actionInput.addEventListener('input', () => { state.action = actionInput.value; });
    triggerInput.addEventListener('input', () => { state.trigger = triggerInput.value; });

    const nextBtn = container.querySelector('#next-btn');
    nextBtn.addEventListener('click', async () => {
      nextBtn.disabled = true;
      const entry = {
        id: uid(),
        createdAt: nowISO(),
        kind,
        trigger: triggerInput.value.trim() || null,
        body: [...state.body],
        sensations: [...state.sensations],
        emotion: {
          core: state.core,
          detail: state.core ? state.detail : null,
          description: state.description.trim() || null,
        },
        ratingBefore: state.ratingBefore,
        ratingAfter: state.ratingAfter,
        allowSeconds: state.allowSeconds,
        action: actionInput.value.trim() || null,
        replacementPick: null,
      };
      try {
        await saveEntry(entry);
        state.entry = entry;
        goStep(5);
      } catch (err) {
        console.error(err);
        nextBtn.disabled = false;
        alert('Could not save this entry. Please try again.');
      }
    });
  }

  // ---------- Done ----------
  function renderDone() {
    const entry = state.entry;
    const descriptionPart = entry.emotion.description && entry.emotion.core
      ? ` — “${esc(entry.emotion.description)}”`
      : '';
    const bodyLine = [...entry.body, ...entry.sensations].map(cap).join(' · ') || '—';

    container.innerHTML = `
      <section class="step-card done-card">
        <div class="done-mark" aria-hidden="true">✓</div>
        <h1 class="step-title">Logged.</h1>
        <p class="step-copy">The urge passing is not the success condition. The log is the evidence.</p>
        <dl class="summary">
          ${entry.trigger ? `<div><dt>Trigger</dt><dd>${esc(entry.trigger)}</dd></div>` : ''}
          <div><dt>Body</dt><dd>${esc(bodyLine)}</dd></div>
          <div><dt>Emotion</dt><dd>${esc(emotionText(entry))}${descriptionPart}</dd></div>
          <div><dt>Before → after</dt><dd>${esc(ratingText(entry))}</dd></div>
          ${entry.action ? `<div><dt>Action</dt><dd>${esc(entry.action)}</dd></div>` : ''}
        </dl>
      </section>

      <section class="step-card after-card">
        <h2 class="card-title">After the urge passes</h2>
        <ul class="plain-list">
          <li>Sit for 10 minutes. Don't reward yourself with content.</li>
          <li>Take the step you chose — then pick from your replacement list.</li>
          <li>If the feeling is still there, that's normal. It isn't the loop's job to remove it.</li>
        </ul>
        <button class="btn btn-secondary btn-small" id="sit-btn" type="button">Sit 10 minutes</button>
        <div class="sit-timer" id="sit-timer" hidden>${ringMarkup('10:00', 'minutes')}</div>
        <div class="replace-picker">
          <p class="field-label">Then pick from your replacement list</p>
          ${REPLACEMENT_CATEGORIES.map((cat) => {
            const items = settings.replacementList[cat.id] || [];
            return `<div class="replace-group">
              <p class="replace-cat">${esc(cat.label)} <span class="optional">${esc(cat.hint)}</span></p>
              ${items.length
                ? `<div class="chips">${items.map((item) => `<button class="chip${entry.replacementPick === item.id ? ' is-selected' : ''}" type="button" data-pick="${esc(item.id)}" aria-pressed="${entry.replacementPick === item.id}">${esc(item.label)}</button>`).join('')}</div>`
                : '<p class="step-hint">No items yet — add some in Settings.</p>'}
            </div>`;
          }).join('')}
        </div>
      </section>

      <div class="flow-nav done-nav">
        <a class="btn btn-ghost" href="#/entry/${encodeURIComponent(entry.id)}">View in log</a>
        <a class="btn btn-primary" href="#/home">Back home</a>
      </div>`;

    container.querySelectorAll('[data-pick]').forEach((chip) => {
      chip.addEventListener('click', async () => {
        const id = chip.dataset.pick;
        const next = entry.replacementPick === id ? null : id;
        entry.replacementPick = next;
        state.entry = entry;
        container.querySelectorAll('[data-pick]').forEach((other) => {
          const on = other.dataset.pick === next;
          other.classList.toggle('is-selected', on);
          other.setAttribute('aria-pressed', String(on));
        });
        try {
          await saveEntry(entry);
          toast(next ? 'Added to your log.' : 'Pick removed.');
        } catch {
          toast('Could not save that pick.');
        }
      });
    });

    const sitBtn = container.querySelector('#sit-btn');
    const sitWrap = container.querySelector('#sit-timer');
    sitBtn.addEventListener('click', () => {
      if (sitTimer) {
        if (sitTimer.isRunning) {
          sitTimer.pause();
          sitBtn.textContent = 'Resume sit';
        } else if (!sitTimer.isDone) {
          sitTimer.start();
          sitBtn.textContent = 'Pause';
        }
        return;
      }
      unlockAudio();
      sitBtn.textContent = 'Pause';
      sitWrap.hidden = false;
      const total = 600;
      sitTimer = createCountdown({
        seconds: total,
        onTick(secondsLeft) {
          updateRing(container, secondsLeft / total, fmtDuration(secondsLeft));
        },
        onDone() {
          if (!alive) return;
          sitBtn.hidden = true;
          toast('Ten minutes. Pick your next thing.');
          chime();
        },
      });
      sitTimer.start();
    });
  }

  function renderStep() {
    if (state.step === 5 && state.entry) {
      renderDone();
      return;
    }
    switch (state.step) {
      case 0: renderStop(); break;
      case 1: renderLocate(); break;
      case 2: renderName(); break;
      case 3: renderAllow(); break;
      case 4: renderAct(); break;
      default: renderStop();
    }
  }

  renderStep();

  return () => {
    alive = false;
    clearTimer();
    clearSitTimer();
  };
}
