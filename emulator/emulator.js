(function () {
  'use strict';

  var appFrame = document.getElementById('app-frame');
  var chassis = document.getElementById('jiophone-chassis');
  var deviceMode = document.getElementById('device-mode');
  var deviceScale = document.getElementById('device-scale');
  var debugLog = document.getElementById('debug-log');
  var logCount = document.getElementById('log-count');
  var eventCounter = 0;

  function addLog(type, message) {
    eventCounter += 1;
    logCount.textContent = eventCounter + ' events';

    var row = document.createElement('div');
    row.className = 'log-entry';

    var now = new Date();
    var ts = now.toTimeString().slice(0, 8);
    row.innerHTML =
      '<span class="log-ts">' + ts + '</span>' +
      '<span class="log-type type-' + type + '">' + type + '</span>' +
      '<span class="log-msg">' + escapeHtml(message) + '</span>';

    debugLog.insertBefore(row, debugLog.firstChild);
    if (debugLog.children.length > 150) {
      debugLog.removeChild(debugLog.lastChild);
    }
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  function sendKeyToApp(key) {
    if (!appFrame.contentWindow) return;
    appFrame.contentWindow.postMessage(
      { channel: 'NSE_KAIOS_SIM_KEY', key: key },
      '*'
    );
  }

  // Clickable physical keypad buttons
  var keys = document.querySelectorAll('[data-key]');
  for (var i = 0; i < keys.length; i++) {
    keys[i].addEventListener('click', function () {
      var key = this.getAttribute('data-key');
      sendKeyToApp(key);
    });
  }

  // Forward keyboard events from outer page into the KaiOS app iframe
  document.addEventListener('keydown', function (e) {
    if (e.target && (e.target.tagName === 'SELECT' || e.target.tagName === 'INPUT')) {
      return;
    }
    var passthrough = [
      'ArrowUp',
      'ArrowDown',
      'ArrowLeft',
      'ArrowRight',
      'Enter',
      'F1',
      'F2',
      'Escape',
      'Backspace',
      '1',
      '2',
      '3',
      '4',
      '*',
      '#'
    ];
    if (passthrough.indexOf(e.key) !== -1) {
      e.preventDefault();
      sendKeyToApp(e.key);
    }
  });

  // Listen to debug events from the KaiOS app
  window.addEventListener('message', function (event) {
    if (!event.data || event.data.channel !== 'NSE_KAIOS_DEBUG') return;
    var p = event.data.payload || {};
    if (event.data.type === 'network') {
      addLog(
        'network',
        p.status + ' ' + p.url + ' (' + p.ms + 'ms, source=' + p.source + ')'
      );
    } else if (event.data.type === 'key') {
      addLog('key', 'Pressed "' + p.key + '"');
    } else if (event.data.type === 'error') {
      addLog('error', (p.url ? p.url + ' -> ' : '') + (p.message || 'HTTP ' + p.status));
    }
  });

  deviceMode.addEventListener('change', function () {
    if (this.value === '320x240') {
      chassis.classList.add('landscape');
    } else {
      chassis.classList.remove('landscape');
    }
    addLog('system', 'Switched device viewport to ' + this.value);
  });

  function applyScale() {
    chassis.style.transform = 'scale(' + deviceScale.value + ')';
  }
  deviceScale.addEventListener('change', applyScale);
  applyScale();

  document.getElementById('btn-reload').addEventListener('click', function () {
    appFrame.contentWindow.location.reload();
    addLog('system', 'Reloaded KaiOS app');
  });

  document.getElementById('btn-clear-storage').addEventListener('click', function () {
    try {
      appFrame.contentWindow.localStorage.clear();
      appFrame.contentWindow.location.reload();
      addLog('system', 'Cleared localStorage and reloaded');
    } catch (e) {
      addLog('error', 'Failed to clear localStorage: ' + e.message);
    }
  });

  document.getElementById('btn-clear-logs').addEventListener('click', function () {
    debugLog.innerHTML = '';
    eventCounter = 0;
    logCount.textContent = '0 events';
  });

  addLog('system', 'JioPhone Emulator & Debugger ready');
})();
