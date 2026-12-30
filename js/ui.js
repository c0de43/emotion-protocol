// Small shared UI pieces: entry rows, labels, and the timer ring markup.

import { CORE_EMOTIONS, KIND_LABELS } from './content.js';
import { esc, cap, fmtTime } from './util.js';

export function emotionText(entry) {
  const core = entry?.emotion?.core;
  const found = CORE_EMOTIONS.find((e) => e.id === core);
  if (found) {
    return cap(found.label) + (entry.emotion.detail ? ` · ${cap(entry.emotion.detail)}` : '');
  }
  const desc = String(entry?.emotion?.description || '').trim();
  if (desc) return desc.length > 46 ? `${desc.slice(0, 46).trimEnd()}…` : desc;
  return 'Not named';
}

export function ratingText(entry) {
  const before = typeof entry?.ratingBefore === 'number' ? entry.ratingBefore : '—';
  const after = typeof entry?.ratingAfter === 'number' ? entry.ratingAfter : '—';
  return `${before} → ${after}`;
}

export function entryRowHTML(entry) {
  const source = String(entry.trigger || entry.action || '').trim();
  const snippet = source ? (source.length > 32 ? `${source.slice(0, 32).trimEnd()}…` : source) : '';
  const kind = KIND_LABELS[entry.kind] || 'Check-in';
  return `<li>
    <a class="entry-row" href="#/entry/${encodeURIComponent(entry.id)}">
      <span class="entry-main">
        <span class="entry-emotion">${esc(emotionText(entry))}</span>
        <span class="entry-meta">${esc(fmtTime(entry.createdAt))} · ${esc(kind)}${snippet ? ` · ${esc(snippet)}` : ''}</span>
      </span>
      <span class="rating-pill" aria-label="Rating before to after">${esc(ratingText(entry))}</span>
    </a>
  </li>`;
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
