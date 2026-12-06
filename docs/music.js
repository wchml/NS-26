{
  const audio = document.querySelector('#background-audio');
  const toggle = document.querySelector('#sound-toggle');
  const preferenceKey = 'ns26-background-audio';

  function readPreference() {
    try {
      return JSON.parse(sessionStorage.getItem(preferenceKey)) || {};
    } catch {
      return {};
    }
  }

  let setting = readPreference();
  let enabled = setting.enabled !== false;
  let starting = false;

  function savePreference() {
    try {
      sessionStorage.setItem(preferenceKey, JSON.stringify({
        enabled,
        position: audio.currentTime
      }));
    } catch {
      // Playback remains available when session storage is disabled.
    }
  }

  function syncButton() {
    toggle.setAttribute('aria-pressed', String(enabled && !audio.paused));
  }

  function restorePosition() {
    if (Number.isFinite(setting.position) && setting.position >= 0
      && Number.isFinite(audio.duration) && setting.position < audio.duration) {
      audio.currentTime = setting.position;
    }
  }

  function startAudio() {
    if (!enabled || !audio.paused || starting) return;
    starting = true;
    audio.play().catch(() => {
      // A browser that blocks autoplay can start playback on the next tap.
    }).finally(() => {
      starting = false;
      syncButton();
    });
  }

  function startAfterGesture(event) {
    if (event.isTrusted && !toggle.contains(event.target)) startAudio();
  }

  audio.addEventListener('loadedmetadata', restorePosition);
  audio.addEventListener('play', syncButton);
  audio.addEventListener('pause', syncButton);
  document.addEventListener('click', startAfterGesture);
  document.addEventListener('touchend', startAfterGesture, { passive: true });
  toggle.addEventListener('click', () => {
    enabled = audio.paused;
    if (enabled) startAudio();
    else audio.pause();
    syncButton();
    savePreference();
  });
  window.addEventListener('pagehide', () => {
    savePreference();
    audio.pause();
  });
  window.addEventListener('pageshow', event => {
    if (!event.persisted) return;
    setting = readPreference();
    enabled = setting.enabled !== false;
    restorePosition();
    if (enabled) startAudio();
    syncButton();
  });

  toggle.hidden = false;
  if (audio.readyState >= 1) restorePosition();
  startAudio();
}
