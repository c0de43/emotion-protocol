// Small shared UI helpers: emotion labels and the timer ring markup.

import { CORE_EMOTIONS } from './content.js';
import { esc, cap } from './util.js';

export function emotionDisplay(emotion) {
  const coreObj = CORE_EMOTIONS.find((entry) => entry.id === emotion?.core);
  return {
    title: coreObj ? cap(coreObj.label) : 'Unnamed',
    details: Array.isArray(emotion?.details)
      ? emotion.details.filter((detail) => typeof detail === 'string').map(cap)
      : [],
    description: String(emotion?.description || '').trim(),
  };
}

const RING_RADIUS = 54;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

export function ringMarkup(display, unit = 'seconds') {
  return `<div class="timer-ring" role="timer">
    <svg viewBox="0 0 128 128" aria-hidden="true">
      <circle class="ring-track" cx="64" cy="64" r="${RING_RADIUS}"></circle>
      <circle class="ring-progress" cx="64" cy="64" r="${RING_RADIUS}" stroke-dasharray="${RING_CIRCUMFERENCE.toFixed(2)}" stroke-dashoffset="0"></circle>
    </svg>
    <div class="timer-center">
      <span class="timer-value">${esc(display)}</span>
      <span class="timer-unit">${esc(unit)}</span>
    </div>
  </div>`;
}

export function updateRing(root, fraction, display) {
  const ring = root.querySelector('.timer-ring');
  if (!ring) return;
  const progress = ring.querySelector('.ring-progress');
  const clamped = Math.max(0, Math.min(1, fraction));
  progress.style.strokeDashoffset = String(RING_CIRCUMFERENCE * (1 - clamped));
  if (display !== undefined && display !== null) {
    const value = ring.querySelector('.timer-value');
    if (value) value.textContent = String(display);
  }
}
