import {
  CORE_EMOTIONS,
  BODY_LOCATIONS,
  SENSATIONS,
  KIND_LABELS,
  REPLACEMENT_CATEGORIES,
  STEPS,
} from '../content.js';
import { getSettings, saveSettings } from '../store.js';
import { esc, cap, nowISO, fmtDuration, fmtDateTime, unlockAudio, chime, toast } from '../util.js';
import { createCountdown } from '../timer.js';
import { ringMarkup, updateRing, emotionDisplay } from '../ui.js';

const VALID_KINDS = ['urge', 'morning', 'midday', 'evening'];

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

function ratingButtonsHTML(selected) {
  return `<div class="rating-grid" role="group" aria-label="Intensity from 1 to 10">
    ${[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
    `<button class="rating-btn${selected === n ? ' is-selected' : ''}" type="button" data-rating="${n}" aria-pressed="${selected === n}">${n}</button>`
  )).join('')}
  </div>`;
}

function paintRating(scope, selected) {
  scope.querySelectorAll('.rating-btn').forEach((btn) => {
    const on = Number(btn.dataset.rating) === selected;
    btn.classList.toggle('is-selected', on);
    btn.setAttribute('aria-pressed', String(on));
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
    details: [],
    description: '',
    ratingBefore: null,
    ratingAfter: null,
    allowSeconds: 0,
    action: '',
    trigger: '',
    summary: null,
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
      const untouched = state.step === 0
        && !state.core
        && !state.body.length
        && !state.sensations.length
        && !state.description.trim()
        && state.ratingBefore == null
        && !state.action
        && !state.trigger;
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

  function resetRun() {
    clearTimer();
    clearSitTimer();
    state.step = 0;
    state.body = [];
    state.sensations = [];
    state.core = null;
    state.details = [];
    state.description = '';
    state.ratingBefore = null;
    state.ratingAfter = null;
    state.allowSeconds = 0;
    state.action = '';
    state.trigger = '';
    state.summary = null;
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
            if (!saveSettings(settings)) toast('Saved for this run only.');
          }
          chipsEl.innerHTML = chipsHTML([...new Set([...defaults, ...settings[customKey]])], selection);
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
    const nextDisabled = state.ratingBefore == null;

    container.innerHTML = `${headerHTML()}
      <section class="step-card">
        <h1 class="step-title">Name what you notice.</h1>
        <p class="step-copy">Say it softly to yourself: <em>“I'm noticing ___.”</em> Start with one of the six.</p>
        <div class="emotion-grid" id="core-grid">
          ${CORE_EMOTIONS.map((e) => `<button class="emotion-btn${state.core === e.id ? ' is-selected' : ''}" type="button" data-core="${e.id}" aria-pressed="${state.core === e.id}">${esc(e.label)}</button>`).join('')}
        </div>
        <div class="detail-wrap" id="detail-wrap"${coreObj ? '' : ' hidden'}>
          <p class="field-label">Narrow it <span class="optional">choose any</span></p>
          <div class="chips" id="detail-chips">
            ${coreObj ? coreObj.details.map((detail) => `<button class="chip${state.details.includes(detail) ? ' is-selected' : ''}" type="button" data-detail="${esc(detail)}" aria-pressed="${state.details.includes(detail)}">${esc(cap(detail))}</button>`).join('') : ''}
          </div>
        </div>
        <div class="field">
          <label class="field-label" for="describe-input">No word fits? Describe the sensation</label>
          <textarea class="textarea" id="describe-input" rows="2" maxlength="300" placeholder="e.g., a tight, buzzing pressure behind my ribs">${esc(state.description)}</textarea>
        </div>
        <div class="rating-field">
          <p class="field-label" id="rating-before-label">How intense is it right now? <span class="optional">1–10</span></p>
          ${ratingButtonsHTML(state.ratingBefore)}
          <div class="rating-scale"><span>barely there</span><span>overwhelming</span></div>
        </div>
        <p class="field-error" id="name-error" role="alert" hidden></p>
        <p class="step-hint">Suggested pace: about 1 minute.</p>
      </section>
      <div class="flow-nav">
        <button class="btn btn-ghost" id="back-btn" type="button">Back</button>
        <button class="btn btn-primary" id="next-btn" type="button"${nextDisabled ? ' disabled' : ''}>Continue</button>
      </div>`;
    wireLeave();

    const errorEl = container.querySelector('#name-error');
    const nextBtn = container.querySelector('#next-btn');

    container.querySelectorAll('[data-core]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.core;
        state.core = state.core === id ? null : id;
        state.details = [];
        renderName();
      });
    });

    container.querySelectorAll('[data-detail]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const detail = btn.dataset.detail;
        const index = state.details.indexOf(detail);
        if (index >= 0) state.details.splice(index, 1);
        else state.details.push(detail);
        const on = state.details.includes(detail);
        btn.classList.toggle('is-selected', on);
        btn.setAttribute('aria-pressed', String(on));
      });
    });

    const descInput = container.querySelector('#describe-input');
    descInput.addEventListener('input', () => {
      state.description = descInput.value;
      if (!errorEl.hidden) errorEl.hidden = true;
    });

    container.querySelectorAll('.rating-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.ratingBefore = Number(btn.dataset.rating);
        paintRating(container, state.ratingBefore);
        nextBtn.disabled = false;
        errorEl.hidden = true;
      });
    });

    container.querySelector('#back-btn').addEventListener('click', () => goStep(1));
    nextBtn.addEventListener('click', () => {
      if (nextBtn.disabled) return;
      if (!state.core && !state.description.trim()) {
        errorEl.textContent = 'Choose a word, or describe the sensation.';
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
            <p class="field-label">Rate it again <span class="optional">1–10</span></p>
            ${ratingButtonsHTML(null)}
            <div class="rating-scale"><span>barely there</span><span>overwhelming</span></div>
          </div>
        </div>
        <div class="flow-nav">
          <button class="btn btn-ghost" id="back-btn" type="button">Back</button>
          <button class="btn btn-primary" id="next-btn" type="button" disabled>Continue</button>
        </div>
        <button class="text-btn center" id="end-early-btn" type="button">End early</button>
      </section>`;
    wireLeave();
    unlockAudio();

    const nextBtn = container.querySelector('#next-btn');
    const hint = container.querySelector('#allow-hint');
    const endEarly = container.querySelector('#end-early-btn');
    const afterWrap = container.querySelector('#after-rating');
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
        state.allowSeconds = total;
        state.ratingAfter = null;
        afterWrap.hidden = false;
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
      afterWrap.hidden = false;
      endEarly.hidden = true;
      hint.textContent = 'Timer ended early. Rate it again, then continue.';
    });

    afterWrap.querySelectorAll('.rating-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.ratingAfter = Number(btn.dataset.rating);
        paintRating(afterWrap, state.ratingAfter);
        nextBtn.disabled = false;
      });
    });

    container.querySelector('#back-btn').addEventListener('click', () => goStep(2));
    nextBtn.addEventListener('click', () => {
      if (nextBtn.disabled || state.ratingAfter == null) return;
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
        <button class="btn btn-primary" id="next-btn" type="button">Show summary</button>
      </div>`;
    wireLeave();

    const actionInput = container.querySelector('#action-input');
    const triggerInput = container.querySelector('#trigger-input');
    actionInput.addEventListener('input', () => { state.action = actionInput.value; });
    triggerInput.addEventListener('input', () => { state.trigger = triggerInput.value; });

    container.querySelector('#next-btn').addEventListener('click', () => {
      state.summary = {
        completedAt: nowISO(),
        kind,
        trigger: triggerInput.value.trim() || null,
        body: [...state.body],
        sensations: [...state.sensations],
        emotion: {
          core: state.core,
          details: [...state.details],
          description: state.description.trim() || null,
        },
        ratingBefore: state.ratingBefore,
        ratingAfter: state.ratingAfter,
        action: actionInput.value.trim() || null,
      };
      goStep(5);
    });
  }

  // ---------- Summary (never saved) ----------
  function renderSummary() {
    const summary = state.summary;
    const emotion = emotionDisplay(summary.emotion);
    const bodyText = summary.body.map(cap).join(' · ') || '—';
    const sensationsText = summary.sensations.map(cap).join(' · ') || '—';
    const before = typeof summary.ratingBefore === 'number' ? summary.ratingBefore : '—';
    const after = typeof summary.ratingAfter === 'number' ? summary.ratingAfter : '—';
    const kindLabel = KIND_LABELS[summary.kind] || 'Check-in';

    container.innerHTML = `
      <article class="summary-card" id="summary-card" aria-label="Check-in summary">
        <header class="summary-top">
          <span class="summary-brand">
            <svg viewBox="0 0 32 32" aria-hidden="true" fill="none">
              <circle cx="16" cy="16" r="11.5" stroke="currentColor" stroke-width="1.9"/>
              <circle cx="16" cy="16" r="4.4" fill="currentColor"/>
            </svg>
            Emotion Protocol
          </span>
          <span class="summary-kind">${esc(kindLabel)}</span>
        </header>
        <p class="summary-date">${esc(fmtDateTime(summary.completedAt))}</p>
        <div class="summary-hero">
          <h1 class="summary-emotion">${esc(emotion.title)}</h1>
          ${emotion.details.length ? `<p class="summary-details">${esc(emotion.details.join(' · '))}</p>` : ''}
        </div>
        <div class="summary-ratings" aria-label="Intensity before ${esc(before)}, after ${esc(after)}">
          <span class="summary-rating"><strong>${esc(before)}</strong><small>before</small></span>
          <span class="summary-arrow" aria-hidden="true">→</span>
          <span class="summary-rating is-after"><strong>${esc(after)}</strong><small>after</small></span>
        </div>
        <dl class="summary-rows">
          <div><dt>Trigger</dt><dd>${esc(summary.trigger || '—')}</dd></div>
          <div><dt>Body</dt><dd>${esc(bodyText)}</dd></div>
          <div><dt>Sensations</dt><dd>${esc(sensationsText)}</dd></div>
          ${emotion.description ? `<div><dt>Description</dt><dd>${esc(emotion.description)}</dd></div>` : ''}
          <div><dt>Action</dt><dd>${esc(summary.action || '—')}</dd></div>
        </dl>
        <p class="summary-foot">The urge passing is not the success condition.</p>
      </article>

      <p class="summary-warning" role="note">This summary isn't saved — screenshot it now.</p>

      <div class="flow-nav done-nav">
        <a class="btn btn-ghost" href="#/home">Back home</a>
        <button class="btn btn-primary" id="another-btn" type="button">Start another</button>
      </div>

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
                ? `<div class="chips">${items.map((item) => `<button class="chip" type="button" data-pick="${esc(item.id)}" aria-pressed="false">${esc(item.label)}</button>`).join('')}</div>`
                : '<p class="step-hint">No items yet — add some in Settings.</p>'}
            </div>`;
          }).join('')}
        </div>
      </section>`;

    container.querySelector('#another-btn').addEventListener('click', resetRun);

    // Ephemeral pick — purely visual for the moment, never stored.
    let pickedId = null;
    container.querySelectorAll('[data-pick]').forEach((chip) => {
      chip.addEventListener('click', () => {
        pickedId = pickedId === chip.dataset.pick ? null : chip.dataset.pick;
        container.querySelectorAll('[data-pick]').forEach((other) => {
          const on = other.dataset.pick === pickedId;
          other.classList.toggle('is-selected', on);
          other.setAttribute('aria-pressed', String(on));
        });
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
    if (state.step === 5 && state.summary) {
      renderSummary();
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
