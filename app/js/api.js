/* Live NSE India API & Real-time Stream Client (KaiOS 2.5+ compatible) */
(function (global) {
  'use strict';

  var STORAGE_PROXY_KEY = 'nse_kaios_proxy_url';

  function getDefaultProxyUrl() {
    if (
      global.location &&
      global.location.protocol &&
      global.location.protocol.indexOf('http') === 0
    ) {
      return global.location.origin + '/api';
    }
    return 'http://localhost:3000/api';
  }

  function getProxyUrl() {
    try {
      return global.localStorage.getItem(STORAGE_PROXY_KEY) || getDefaultProxyUrl();
    } catch (e) {
      return getDefaultProxyUrl();
    }
  }

  function setProxyUrl(url) {
    try {
      global.localStorage.setItem(STORAGE_PROXY_KEY, url);
    } catch (e) {}
  }

  function emitDebug(type, payload) {
    if (global.parent && global.parent !== global && global.parent.postMessage) {
      try {
        global.parent.postMessage(
          {
            channel: 'NSE_KAIOS_DEBUG',
            type: type,
            payload: payload,
            ts: new Date().toISOString()
          },
          '*'
        );
      } catch (e) {}
    }
  }

  function requestJson(path, callback) {
    var base = getProxyUrl().replace(/\/+$/, '');
    var url = base + path;

    var xhr;
    try {
      xhr = new XMLHttpRequest({ mozSystem: true });
    } catch (e) {
      xhr = new XMLHttpRequest();
    }

    var started = Date.now();
    xhr.open('GET', url, true);
    xhr.timeout = 10000;

    xhr.onreadystatechange = function () {
      if (xhr.readyState !== 4) return;
      var elapsed = Date.now() - started;
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          var data = JSON.parse(xhr.responseText);
          emitDebug('network', {
            url: url,
            status: xhr.status,
            ms: elapsed,
            source: 'live'
          });
          callback(null, data);
        } catch (parseErr) {
          emitDebug('error', { url: url, message: 'Invalid JSON response' });
          callback(parseErr, null);
        }
      } else {
        var msg = 'HTTP ' + xhr.status;
        try {
          var errJson = JSON.parse(xhr.responseText);
          if (errJson && errJson.error) msg = errJson.error;
        } catch (e) {}
        emitDebug('error', { url: url, status: xhr.status, message: msg, ms: elapsed });
        callback(new Error(msg), null);
      }
    };

    xhr.ontimeout = function () {
      emitDebug('error', { url: url, message: 'Request timed out' });
      callback(new Error('Request timed out'), null);
    };

    xhr.onerror = function () {
      emitDebug('error', { url: url, message: 'Network error (check proxy)' });
      callback(new Error('Network error (check proxy)'), null);
    };

    xhr.send();
  }

  var activeStream = null;
  function connectIndicesStream(onTick, onStateChange) {
    disconnectIndicesStream();
    if (typeof global.EventSource !== 'function') {
      if (onStateChange) onStateChange(false);
      return;
    }

    var base = getProxyUrl().replace(/\/+$/, '');
    try {
      var es = new global.EventSource(base + '/stream/indices');
      activeStream = es;

      es.addEventListener('connected', function () {
        if (onStateChange) onStateChange(true);
      });

      es.addEventListener('tick', function (ev) {
        try {
          var tick = JSON.parse(ev.data);
          if (onTick) onTick(tick);
        } catch (e) {}
      });

      es.onerror = function () {
        if (onStateChange) onStateChange(false);
      };
    } catch (e) {
      if (onStateChange) onStateChange(false);
    }
  }

  function disconnectIndicesStream() {
    if (activeStream) {
      try {
        activeStream.close();
      } catch (e) {}
      activeStream = null;
    }
  }

  global.NseApi = {
    getProxyUrl: getProxyUrl,
    setProxyUrl: setProxyUrl,
    emitDebug: emitDebug,
    getStatus: function (cb) {
      requestJson('/status', cb);
    },
    getIndices: function (cb) {
      requestJson('/indices', cb);
    },
    getNifty50: function (cb) {
      requestJson('/nifty50', cb);
    },
    getQuote: function (symbol, series, cb) {
      if (typeof series === 'function') {
        cb = series;
        series = 'EQ';
      }
      requestJson(
        '/quote?symbol=' +
          encodeURIComponent(symbol) +
          '&series=' +
          encodeURIComponent(series || 'EQ'),
        cb
      );
    },
    search: function (query, cb) {
      requestJson('/search?q=' + encodeURIComponent(query || ''), cb);
    },
    connectIndicesStream: connectIndicesStream,
    disconnectIndicesStream: disconnectIndicesStream
  };
})(window);
