// High-level data access for entries, writing sessions, settings, and backups.

import * as db from './db.js';
import { STARTER_REPLACEMENTS, REPLACEMENT_CATEGORIES } from './content.js';
import { uid, nowISO } from './util.js';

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
    lastExportAt: null,
  };
}

function mergeSettings(fallback, saved) {
  if (!saved || typeof saved !== 'object') return fallback;
  const replacementList = {};
  for (const cat of REPLACEMENT_CATEGORIES) {
    const items = saved.replacementList?.[cat.id];
    replacementList[cat.id] = Array.isArray(items)
      ? items
        .filter((it) => it && typeof it.label === 'string' && it.label.trim())
        .map((it) => ({
          id: typeof it.id === 'string' && it.id ? it.id : uid(),
          label: it.label.trim(),
        }))
      : fallback.replacementList[cat.id];
  }
  return {
    reminders: {
      ...fallback.reminders,
      ...(saved.reminders && typeof saved.reminders === 'object' ? saved.reminders : {}),
    },
    replacementList,
    customBody: Array.isArray(saved.customBody)
      ? [...new Set(saved.customBody.filter((x) => typeof x === 'string' && x.trim()).map((x) => x.trim()))]
      : [],
    customSensations: Array.isArray(saved.customSensations)
      ? [...new Set(saved.customSensations.filter((x) => typeof x === 'string' && x.trim()).map((x) => x.trim()))]
      : [],
    lastExportAt: typeof saved.lastExportAt === 'string' ? saved.lastExportAt : null,
  };
}

export async function getSettings() {
  const record = await db.get('meta', 'settings');
  return mergeSettings(defaultSettings(), record?.value);
}

export async function saveSettings(settings) {
  await db.put('meta', { key: 'settings', value: settings });
}

export async function getEntries() {
  const all = await db.getAll('entries');
  return all
    .filter((entry) => entry && typeof entry.id === 'string')
    .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
}

export function getEntry(id) {
  return db.get('entries', id);
}

export async function saveEntry(entry) {
  await db.put('entries', entry);
}

export async function deleteEntry(id) {
  await db.del('entries', id);
}

export async function getWritingSessions() {
  const all = await db.getAll('writing');
  return all
    .filter((session) => session && typeof session.id === 'string')
    .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
}

export async function saveWritingSession(session) {
  await db.put('writing', session);
}

export async function deleteWritingSession(id) {
  await db.del('writing', id);
}

export async function getWeeklyChecks() {
  const record = await db.get('meta', 'weeklyChecks');
  return record?.value && typeof record.value === 'object' ? record.value : {};
}

export async function setSaidAloud(key, value) {
  const checks = await getWeeklyChecks();
  checks[key] = { saidAloud: Boolean(value), updatedAt: nowISO() };
  await db.put('meta', { key: 'weeklyChecks', value: checks });
}

export async function exportAll() {
  const [entries, writing, settings, weeklyChecks] = await Promise.all([
    getEntries(),
    getWritingSessions(),
    getSettings(),
    getWeeklyChecks(),
  ]);
  return {
    app: 'emotion-protocol',
    version: 1,
    exportedAt: nowISO(),
    entries,
    writing,
    settings,
    weeklyChecks,
  };
}

export async function importAll(data) {
  if (!data || typeof data !== 'object' || data.app !== 'emotion-protocol' || !Array.isArray(data.entries)) {
    throw new Error('That file is not an Emotion Protocol backup.');
  }
  const entries = data.entries.filter((entry) => entry && typeof entry.id === 'string' && typeof entry.createdAt === 'string');
  const writing = Array.isArray(data.writing)
    ? data.writing
      .filter((session) => session && typeof session.id === 'string' && typeof session.text === 'string' && typeof session.dateKey === 'string')
      .map((session) => ({ ...session, createdAt: typeof session.createdAt === 'string' ? session.createdAt : nowISO() }))
    : [];
  const settings = mergeSettings(defaultSettings(), data.settings);
  const weeklyChecks = data.weeklyChecks && typeof data.weeklyChecks === 'object' && !Array.isArray(data.weeklyChecks)
    ? data.weeklyChecks
    : {};

  await db.clearAll();
  await db.bulkPut('entries', entries);
  await db.bulkPut('writing', writing);
  await db.put('meta', { key: 'settings', value: settings });
  await db.put('meta', { key: 'weeklyChecks', value: weeklyChecks });
  return { entries: entries.length, writing: writing.length };
}

export async function eraseAll() {
  await db.clearAll();
}
