const preferences = [
  ['effects','Sound effects','#ffce67','<path d="M3 9h4l6-5v16l-6-5H3z"/><path fill="none" d="M16 8q4 4 0 8M19 5q6 7 0 14"/>'],
  ['music','Music','#b394ff','<path d="M8 6l12-3v4L8 10zM8 8v10M20 6v9"/><ellipse cx="5.5" cy="18" rx="3" ry="2.5"/><ellipse cx="17.5" cy="15" rx="3" ry="2.5"/>'],
  ['shake','Screen shake','#6de4c7','<rect x="7" y="4" width="10" height="16" rx="2" fill="none"/><path fill="none" d="M3 7l-2 3 2 4-2 3M21 7l2 3-2 4 2 3M11 17h2"/>'],
  ['arrows','Arrow buttons','#ffda83','<path fill="none" d="M2 12h20M12 2v20M8 6l4-4 4 4M8 18l4 4 4-4M6 8l-4 4 4 4M18 8l4 4-4 4"/>'],
  ['haptics','Haptics','#ff9393','<path fill="none" d="M2 12h5l3-8 4 16 3-8h5"/>'],
  ['fullscreen','Fullscreen','#87c8ff','<path fill="none" d="M4 10V4h6M14 4h6v6M20 14v6h-6M10 20H4v-6"/>']
];

function syncPreferences() {
  for (const [key] of preferences) {
    const button = $('pref-'+key);
    if (!button) continue;
    const full = key==='fullscreen';
    const on = full ? !!document.fullscreenElement : meta[key]!==false;
    button.disabled = (full && !on && (!document.fullscreenEnabled || !$('game').requestFullscreen)) || (key==='haptics' && !navigator.vibrate);
    button.setAttribute('aria-checked',String(on));
    button.querySelector('span').textContent = button.disabled ? 'Unavailable' : on?'On':'Off';
  }
}
document.addEventListener('fullscreenchange',syncPreferences);

async function toggleFullscreen() {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await $('game').requestFullscreen();
  } catch {
    if ($('prefError')) $('prefError').textContent = 'Fullscreen is blocked in this view.';
  }
  syncPreferences();
}

function settingsMenu() {
  const paused = !inMenu;
  openHall(paused?'Paused':'Settings',`
    <div class="preferences">
      ${paused?`<div class="runSummary">Floor ${floor}<span>${score.toLocaleString()} points</span></div>
        <button id="continueGame" class="hallAction">Resume</button>`:''}
      <div class="prefList">
        ${preferences.map(([key,label,color,icon])=>`
          <button id="pref-${key}" role="switch" aria-label="${label}">
            <svg viewBox="0 0 24 24" aria-hidden="true" stroke="${color}" fill="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${icon}</svg>
            ${label}<span></span>
          </button>`).join('')}
      </div>
      <div role="status" id="prefError"></div>
      ${paused?`<div class="runLinks">
        <button id="backToLobby">Main menu</button>
        <button id="replaceRun">New run</button>
      </div>`:''}
      <button id="openTools">Playtest Tools <span>›</span></button>
    </div>`);
  $('hall').querySelector('.balances').hidden = true;
  for (const [key] of preferences) {
    $('pref-'+key).onclick = key==='fullscreen' ? toggleFullscreen : () => {
      meta[key] = meta[key]===false;
      save();
      if (key==='arrows') updateExpedition();
      if (key==='haptics') vibrate(20);
      syncPreferences();
    };
  }
  syncPreferences();
  $('openTools').onclick = () => testTools.open();
  if (!paused) return;
  $('continueGame').onclick = closeModal;
  $('backToLobby').onclick = showMenu;
  $('replaceRun').onclick = () => {
    openHall('Start over?',`
      <p>Your score and blessings will reset. You keep your gold, gems and equipment.</p>
      <div class="runLinks">
        <button id="cancelRun">Cancel</button>
        <button id="confirmRun">New run</button>
      </div>`);
    $('cancelRun').onclick = settingsMenu;
    $('confirmRun').onclick = newRun;
    $('hallClose').onclick = settingsMenu;
    $('hall').onkeydown = e => {
      if (e.key==='Escape') settingsMenu();
    };
  };
}

function confirmGameReset(back) {
  openHall('Reset game?', `
    <p>This permanently erases your ${testMode ? 'playtest' : 'regular'} profile on this device, including your current run, progress, currency, upgrades, outfits and settings.</p>
    <p>Your ${testMode ? 'regular' : 'playtest'} profile will stay unchanged.</p>
    <div class="runLinks">
      <button id="cancelReset">Cancel</button>
      <button id="confirmReset">Erase save</button>
    </div>
    <p id="resetError" role="alert"></p>`);
  $('hall').querySelector('.balances').hidden = true;
  $('cancelReset').onclick = $('hallClose').onclick = back;
  $('hall').onkeydown = e => {
    if (e.key === 'Escape') back();
  };
  $('confirmReset').onclick = () => {
    try {
      localStorage.removeItem(wardrobeKey);
      localStorage.removeItem(SAVE);
    } catch {
      $('resetError').textContent = 'Could not clear the save. Check browser storage permissions and try again.';
      return;
    }
    location.reload();
  };
}
