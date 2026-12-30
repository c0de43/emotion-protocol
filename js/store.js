// Preferences only — stored in localStorage.
// Check-ins and summaries are never saved anywhere.

import { STARTER_REPLACEMENTS, REPLACEMENT_CATEGORIES } from './content.js';
import { uid } from './util.js';

const SETTINGS_KEY = 'ep_settings_v1';

export function defaultSettings() {
  const replacementList = {};
  for (const cat of REPLACEMENT_CATEGORIES) {
    replacementList[cat.id] = (STARTER_REPLACEMENTS[cat.id] || []).map((label) => ({ id: uid(), label }));
  }
  return {
    reminders: { morning: '08:00', midday: '13:00', evening: '20:00' },
    replacementList,
    customBody: [],
    customSensations: [],
  };
}

function cleanList(value, max = 40) {
  if (!Array.isArray(value)) return [];
  return [...new Set(
    value
      .filter((item) => typeof item === 'string' && item.trim())
      .map((item) => item.trim())
      .slice(0, max)
  )];
}

function normalize(saved) {
  const fallback = defaultSettings();
  if (!saved || typeof saved !== 'object') return fallback;

  const replacementList = {};
  for (const cat of REPLACEMENT_CATEGORIES) {
    const items = saved.replacementList?.[cat.id];
    replacementList[cat.id] = Array.isArray(items)
      ? items
        .filter((item) => item && typeof item.label === 'string' && item.label.trim())
        .map((item) => ({
          id: typeof item.id === 'string' && item.id ? item.id : uid(),
          label: item.label.trim(),
        }))
      : fallback.replacementList[cat.id];
  }

  return {
    reminders: {
      ...fallback.reminders,
      ...(saved.reminders && typeof saved.reminders === 'object' ? saved.reminders : {}),
    },
    replacementList,
    customBody: cleanList(saved.customBody),
    customSensations: cleanList(saved.customSensations),
  };
}

export function getSettings() {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    return normalize(raw ? JSON.parse(raw) : null);
  } catch {
    return defaultSettings();
  }
}

export function saveSettings(settings) {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    return true;
  } catch {
    return false;
  }
}
