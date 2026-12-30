// A small countdown built on wall-clock time so it stays accurate when the
// tab is in the background.

export function createCountdown({ seconds, onTick, onDone }) {
  const totalMs = seconds * 1000;
  let remainingMs = totalMs;
  let deadline = 0;
  let handle = null;
  let running = false;
  let done = false;

  function emit() {
    onTick?.(Math.max(0, Math.ceil(remainingMs / 1000)), Math.max(0, remainingMs));
  }

  function finish() {
    running = false;
    if (handle !== null) clearInterval(handle);
    handle = null;
    done = true;
    remainingMs = 0;
    emit();
    onDone?.();
  }

  function tick() {
    if (!running) return;
    remainingMs = Math.max(0, deadline - Date.now());
    emit();
    if (remainingMs <= 0) finish();
  }

  return {
    start() {
      if (running || done) return;
      running = true;
      deadline = Date.now() + remainingMs;
      emit();
      handle = setInterval(tick, 200);
    },
    pause() {
      if (!running) return;
      running = false;
      remainingMs = Math.max(0, deadline - Date.now());
      if (handle !== null) clearInterval(handle);
      handle = null;
      emit();
    },
    stop() {
      running = false;
      if (handle !== null) clearInterval(handle);
      handle = null;
    },
    get remainingSeconds() {
      const ms = running ? Math.max(0, deadline - Date.now()) : remainingMs;
      return Math.ceil(ms / 1000);
    },
    get remainingMs() {
      return running ? Math.max(0, deadline - Date.now()) : remainingMs;
    },
    get elapsedSeconds() {
      const ms = running ? Math.max(0, deadline - Date.now()) : remainingMs;
      return Math.round((totalMs - ms) / 1000);
    },
    get isRunning() {
      return running;
    },
    get isDone() {
      return done;
    },
    get totalSeconds() {
      return seconds;
    },
  };
}
