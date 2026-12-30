# Emotion Protocol

A small web app for running the five-step loop — **Stop → Locate → Name → Allow → Act** — at three fixed times a day and any time an urge hits.

Each loop ends with a **screenshot-ready summary**: trigger, body, sensations, emotion, intensity before → after, and the action you chose. **Check-ins and summaries are never saved** — the screenshot is your record.

Built as a zero-build PWA: plain HTML, CSS, and JavaScript modules, with a service worker for offline use. No backend, no accounts, no analytics, no external fonts or CDNs.

**Live:** <https://c0de43.github.io/emotion-protocol/>

## The loop

1. **Stop** — phone down, three slow breaths (30s timer, skippable).
2. **Locate** — body zones and sensation words, plus anything custom.
3. **Name** — one of six core emotions (Angry, Sad, Afraid, Ashamed, Lonely, Bored), optionally narrowing to any number of specific words, or describing the sensation. Intensity rated on a 1–10 button grid (two rows of five; no default).
4. **Allow** — 90-second timer with attention on the sensation, then rate again on the same 1–10 grid. Ending early still asks for the second rating.
5. **Act** — one small step in the real world, never a screen. Optional trigger.

After **Show summary**, the summary card is designed to be captured in one screenshot. Below it are the "after the urge passes" reminders, an optional 10-minute sit timer, and your editable replacement list (*move, hands, contact, real work*) — the list pick is ephemeral and never stored.

## What is stored

Only preferences, in `localStorage`:

- check-in times (for the `.ics` calendar reminders)
- replacement-list items
- custom body-location and sensation words

No check-in entries, ratings, triggers, actions, or summaries are written to storage. Clearing site data resets preferences.

## Run locally

Requires only Python 3 (for a local static server; ES modules need HTTP, not `file://`):

```bash
cd emotion-protocol
python3 serve.py
```

Then open <http://localhost:4173>. (`serve.py` is a tiny wrapper around Python's built-in static server with a larger connection backlog so the parallel module requests load reliably. `python3 -m http.server 4173` also works.)

## Install on a phone

1. Open <https://c0de43.github.io/emotion-protocol/> on your phone.
   - **iPhone (Safari):** Share → Add to Home Screen.
   - **Android (Chrome):** menu → Install app / Add to Home Screen.
2. For the three fixed-time nudges, open **Settings → Download calendar reminders (.ics)** and import the file into your calendar app.

## Hosting

The site is served by GitHub Pages from the `gh-pages` branch, which mirrors the static files on `main`. `.nojekyll` keeps the output purely static. All paths are relative, so it also works from any static host or subpath. After pushing changes to `main`, update the published copy with `git push origin main:gh-pages`.

## Project layout

```
index.html               app shell, Today + Settings tabs
styles.css               all styling (light + dark, mobile-first)
app.js                   hash router and view lifecycle
serve.py                 optional local static server (Python stdlib only)
manifest.webmanifest     PWA manifest
sw.js                    service worker (offline cache)
icons/                   favicon + generated PNG app icons
js/
  content.js             word banks, core emotions, replacement defaults
  util.js                escaping, formatting, downloads, quiet chime
  timer.js               wall-clock countdown (background-tab safe)
  store.js               preferences in localStorage only
  ui.js                  emotion labels, timer ring
  pwa.js                 service worker registration
  views/
    home.js              Today view
    checkin.js           5-step loop + screenshot summary
    settings.js          times, .ics export, replacement list
```

## Notes

- Timers are timestamp-based, so they stay accurate if the tab is backgrounded; a soft chime plays at the end when the browser allows it.
- Calendar reminders use floating local times (`DTSTART` without `Z`) so they follow the phone's timezone.
- Invalid old hash routes (e.g. `#/history`) fall back to Today.
