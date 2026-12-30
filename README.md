# Emotion Protocol

A small, private, local-first web app for running the five-step loop — **Stop → Locate → Name → Allow → Act** — at three fixed times a day and any time an urge hits.

Built as a zero-build PWA: plain HTML, CSS, and JavaScript modules, with IndexedDB for storage and a service worker for offline use. No backend, no accounts, no analytics, no external fonts or CDNs. Your entries stay on your device.

## The loop

1. **Stop** — phone down, three slow breaths (30s).
2. **Locate** — body zones and sensation words, plus anything custom.
3. **Name** — one of six core emotions (Angry, Sad, Afraid, Ashamed, Lonely, Bored), optional narrowing, or describe the sensation. Rate 0–10.
4. **Allow** — 90-second timer with attention on the sensation, then rate again.
5. **Act** — one small step in the real world, never a screen. Optional trigger.

Each run saves one log line: `trigger | body | emotion | rating before → after | action`. Afterward you can pick from an editable replacement list (*move, hands, contact, real work*) and optionally sit for 10 minutes.

The Weekly page shows neutral patterns (no streaks or scores), an expressive-writing space (15-minute timer, autosaved draft, consecutive-day tracker), and a "say it aloud" weekly checkbox.

## Run locally

Requires only Python 3 (for a local static server; ES modules need HTTP, not `file://`):

```bash
cd emotion-protocol
python3 serve.py
```

Then open <http://localhost:4173>. (`serve.py` is a tiny wrapper around Python's built-in static server with a larger connection backlog so the parallel module requests load reliably. `python3 -m http.server 4173` also works.)

## Install on a phone

1. Deploy this folder to any static HTTPS host (for example Cloudflare Pages or Netlify, connected to this private GitHub repo).
2. Open the URL on your phone.
   - **iPhone (Safari):** Share → Add to Home Screen.
   - **Android (Chrome):** menu → Install app / Add to Home Screen.
3. For the three fixed-time nudges, open **Settings → Download calendar reminders (.ics)** and import the file into your calendar app.

## Backups

Data lives in IndexedDB in the browser you use. Clearing site data or losing the device loses it. **Settings → Export data (.json)** downloads a complete backup (entries, writing, settings); **Import backup** restores it. Importing replaces everything currently on the device.

## Project layout

```
index.html               app shell, bottom navigation
styles.css               all styling (light + dark, mobile-first)
app.js                   hash router and view lifecycle
serve.py                 optional local static server (Python stdlib only)
manifest.webmanifest     PWA manifest
sw.js                    service worker (offline cache)
icons/                   favicon + generated PNG app icons
js/
  content.js             word banks, prompts, replacement defaults
  util.js                escaping, dates, downloads, quiet chime
  timer.js               wall-clock countdown (background-tab safe)
  db.js                  tiny IndexedDB wrapper
  store.js               settings, entries, writing, export/import
  ui.js                  entry rows, labels, timer ring
  pwa.js                 service worker registration
  views/
    home.js              today view
    checkin.js           5-step loop + done screen
    history.js           log timeline + entry detail/edit
    weekly.js            weekly patterns, writing, say-it-aloud
    settings.js          times, .ics export, replacement list, backup
```

## Notes

- Timers are timestamp-based, so they stay accurate if the tab is backgrounded; a soft chime plays at the end when the browser allows it.
- Calendar reminders use floating local times (`DTSTART` without `Z`) so they follow the phone's timezone.
- This is a personal reflection tool, not therapy or a crisis service. If what surfaces is overwhelming or traumatic, stop and work through it with a therapist rather than alone.
