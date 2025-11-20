/* ---------------------------
   Countdown Master - script.js
   ---------------------------
   Single script used by multiple pages.
*/

const SOUND_FILE = 'bell.mp3';   // put your sound file in same folder
const ICON_FILE = 'icon.png';    // notification icon

/* ---------------------------
   Shared helpers (history)
   --------------------------- */
function readHistory() {
  return JSON.parse(localStorage.getItem('countdowns') || '[]');
}
function writeHistory(list) {
  localStorage.setItem('countdowns', JSON.stringify(list));
}

/* Save a history entry */
function addHistory(eventName, isoDate) {
  const hist = readHistory();
  hist.unshift({ id: Date.now(), event: eventName, dateISO: isoDate, savedAt: new Date().toISOString() });
  // limit history length optionally (e.g., 100)
  if (hist.length > 200) hist.pop();
  writeHistory(hist);
}

/* Delete a history entry */
function deleteHistoryItem(id) {
  const hist = readHistory().filter(h => String(h.id) !== String(id));
  writeHistory(hist);
}

/* Clear all history */
function clearHistory() {
  writeHistory([]);
}

/* ---------------------------
   Service Worker registration
   --------------------------- */
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('service-worker.js').catch(() => {});
}

/* ---------------------------
   Page-specific behavior
   --------------------------- */
document.addEventListener('DOMContentLoaded', () => {
  // COMMON: allow service worker -> page messages for stopSound action
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.addEventListener('message', (ev) => {
      if (!ev?.data) return;
      if (ev.data.action === 'stopSound') {
        stopSound();
      }
    });
  }

  // Page: Create Event
  const createForm = document.getElementById('createForm');
  const saveOnlyBtn = document.getElementById('saveOnlyBtn');
  if (createForm) {
    createForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const name = document.getElementById('eventName').value.trim();
      const dateValue = document.getElementById('eventDate').value;
      if (!name || !dateValue) {
        alert('Please enter an event name and select a date/time.');
        return;
      }
      // Save latest event for countdown page
      localStorage.setItem('latestEventName', name);
      localStorage.setItem('latestEventDate', dateValue);
      addHistory(name, dateValue);
      // request notification permission so the browser can show later
      if ('Notification' in window && Notification.permission !== 'granted') {
        Notification.requestPermission().catch(()=>{});
      }
      // navigate to countdown page to start
      window.location.href = 'countdown.html';
    });

    saveOnlyBtn?.addEventListener('click', () => {
      const name = document.getElementById('eventName').value.trim();
      const dateValue = document.getElementById('eventDate').value;
      if (!name || !dateValue) {
        alert('Please enter an event name and select a date/time.');
        return;
      }
      localStorage.setItem('latestEventName', name);
      localStorage.setItem('latestEventDate', dateValue);
      addHistory(name, dateValue);
      if ('Notification' in window && Notification.permission !== 'granted') {
        Notification.requestPermission().catch(()=>{});
      }
      alert('Saved to history. You can view it in History or open Countdown.');
    });
  }

  /* ---------------------------
     Page: Countdown
     --------------------------- */
  if (window.location.pathname.includes('countdown.html')) {
    initCountdownPage();
  }

  /* ---------------------------
     Page: History
     --------------------------- */
  if (window.location.pathname.includes('history.html')) {
    renderHistory();
    document.getElementById('clearAll')?.addEventListener('click', () => {
      if (!confirm('Clear all saved countdown history?')) return;
      clearHistory();
      renderHistory();
    });
  }
});

/* ---------------------------
   Countdown page implementation
   --------------------------- */
let countdownInterval = null;
let targetTime = null;
let alarm = null;

function initCountdownPage() {
  const startBtn = document.getElementById('startFromSaved');
  const resetBtn = document.getElementById('resetBtn');
  const stopBtn = document.getElementById('stopSoundBtn');
  const titleEl = document.getElementById('eventTitle');
  const messageEl = document.getElementById('message');

  // prepare audio
  alarm = new Audio(SOUND_FILE);
  alarm.loop = true;
  alarm.preload = 'auto';
  alarm.volume = 0.85;

  stopBtn?.addEventListener('click', stopSound);
  resetBtn?.addEventListener('click', resetCountdown);
  startBtn?.addEventListener('click', () => {
    const name = localStorage.getItem('latestEventName');
    const date = localStorage.getItem('latestEventDate');
    if (!name || !date) {
      alert('No saved event found. Create one first.');
      return;
    }
    startCountdown(name, date);
  });

  // If latest event exists, show it on the page
  const latestName = localStorage.getItem('latestEventName');
  const latestDate = localStorage.getItem('latestEventDate');
  if (latestName && latestDate) {
    titleEl.textContent = latestName + ' — ' + new Date(latestDate).toLocaleString();
    // auto-start when user visits if event is in the future
    // (keeps user experience; change if you prefer manual start)
    startCountdown(latestName, latestDate);
  } else {
    titleEl.textContent = 'No event selected';
    messageEl.textContent = 'Create an event in Create Event first.';
  }
}

function startCountdown(name, isoDate) {
  const messageEl = document.getElementById('message');
  targetTime = new Date(isoDate).getTime();
  messageEl.textContent = '';
  clearInterval(countdownInterval);
  updateCountdown(); // immediate render
  countdownInterval = setInterval(updateCountdown, 1000);

  // request notification permission if not granted
  if ('Notification' in window && Notification.permission !== 'granted') {
    Notification.requestPermission().catch(()=>{});
  }
}

function updateCountdown() {
  if (!targetTime) return;
  const now = Date.now();
  const gap = targetTime - now;
  const daysEl = document.getElementById('days');
  const hoursEl = document.getElementById('hours');
  const minutesEl = document.getElementById('minutes');
  const secondsEl = document.getElementById('seconds');
  const messageEl = document.getElementById('message');

  if (gap <= 0) {
    clearInterval(countdownInterval);
    daysEl.textContent = '00';
    hoursEl.textContent = '00';
    minutesEl.textContent = '00';
    secondsEl.textContent = '00';
    messageEl.innerHTML = '🎉 Time is up!';
    // play sound + show notification
    playSound();
    showNotificationForLatest();
    return;
  }

  const second = 1000, minute = 60 * second, hour = 60 * minute, day = 24 * hour;
  const days = Math.floor(gap / day);
  const hours = Math.floor((gap % day) / hour);
  const minutes = Math.floor((gap % hour) / minute);
  const seconds = Math.floor((gap % minute) / second);

  daysEl.textContent = String(days).padStart(2, '0');
  hoursEl.textContent = String(hours).padStart(2, '0');
  minutesEl.textContent = String(minutes).padStart(2, '0');
  secondsEl.textContent = String(seconds).padStart(2, '0');
}

/* ---------------------------
   Sound control
   --------------------------- */
function playSound() {
  if (!alarm) alarm = new Audio(SOUND_FILE);
  alarm.loop = true;
  alarm.play().catch(() => {
    // autoplay may be blocked until user interacts — that's fine
  });
  const stopBtn = document.getElementById('stopSoundBtn');
  if (stopBtn) stopBtn.style.display = 'inline-block';
}

function stopSound() {
  if (alarm) {
    alarm.pause();
    alarm.currentTime = 0;
  }
  const stopBtn = document.getElementById('stopSoundBtn');
  if (stopBtn) stopBtn.style.display = 'none';
}

/* ---------------------------
   Reset
   --------------------------- */
function resetCountdown() {
  clearInterval(countdownInterval);
  targetTime = null;
  stopSound();
  ['days','hours','minutes','seconds'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.textContent = '00';
  });
  const messageEl = document.getElementById('message');
  if (messageEl) messageEl.textContent = '';
}

/* ---------------------------
   Notifications
   --------------------------- */
function showNotificationForLatest() {
  const name = localStorage.getItem('latestEventName') || 'Your event';
  if (!('Notification' in window)) return;

  const show = () => {
    // show via service worker when possible so clicks/actions work better
    if (navigator.serviceWorker && navigator.serviceWorker.ready) {
      navigator.serviceWorker.ready.then(reg => {
        reg.showNotification('⏰ Countdown Finished!', {
          body: `${name} has started — congratulations!`,
          icon: ICON_FILE,
          badge: ICON_FILE,
          tag: 'countdown-finished',
          requireInteraction: true,
          actions: [
            { action: 'stop', title: '🛑 Stop Sound' },
            { action: 'open', title: 'Open App' }
          ]
        });
      }).catch(() => {
        // fallback to simple Notification if SW fails
        try { new Notification('⏰ ' + name + ' has started!', { body: 'Open the app to see details.', icon: ICON_FILE }); } catch(e) {}
      });
    } else {
      try { new Notification('⏰ ' + name + ' has started!', { body: 'Open the app to see details.', icon: ICON_FILE }); } catch(e) {}
    }
  };

  if (Notification.permission === 'granted') {
    show();
  } else if (Notification.permission !== 'denied') {
    Notification.requestPermission().then(p => { if (p === 'granted') show(); });
  }
}

/* ---------------------------
   History page rendering
   --------------------------- */
function renderHistory() {
  const list = document.getElementById('historyList');
  if (!list) return;
  list.innerHTML = '';
  const hist = readHistory();
  if (!hist || hist.length === 0) {
    list.innerHTML = '<li class="history-item"><div class="history-meta"><b>No countdowns yet.</b><small>Create one from Create Event.</small></div></li>';
    return;
  }

  hist.forEach(item => {
    const li = document.createElement('li');
    li.className = 'history-item';
    li.innerHTML = `
      <div class="history-meta">
        <b>${escapeHtml(item.event)}</b>
        <small>${new Date(item.dateISO).toLocaleString()}</small>
      </div>
      <div class="history-actions">
        <button class="btn" data-action="use" data-id="${item.id}">Use</button>
        <button class="btn outline" data-action="delete" data-id="${item.id}">Delete</button>
      </div>
    `;
    list.appendChild(li);
  });

  list.querySelectorAll('button[data-action]').forEach(btn => {
    btn.addEventListener('click', (e) => {
      const action = btn.getAttribute('data-action');
      const id = btn.getAttribute('data-id');
      const histList = readHistory();
      const item = histList.find(h => String(h.id) === String(id));
      if (!item) return;
      if (action === 'use') {
        // set as latest and go to countdown
        localStorage.setItem('latestEventName', item.event);
        localStorage.setItem('latestEventDate', item.dateISO);
        window.location.href = 'countdown.html';
      } else if (action === 'delete') {
        if (!confirm('Delete this history item?')) return;
        deleteHistoryItem(id);
        renderHistory();
      }
    });
  });
}

/* ---------------------------
   Utilities
   --------------------------- */
function escapeHtml(text) {
  if (!text) return '';
  return text.replace(/[&<>"']/g, (m) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));
}


