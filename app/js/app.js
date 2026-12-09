/* NSE India KaiOS App Controller (Live API + WebSocket SSE Stream + Stylish UI) */
(function (global, doc) {
  'use strict';

  var TABS = ['indices', 'movers', 'watchlist', 'search'];
  var WATCHLIST_KEY = 'nse_kaios_watchlist';

  var state = {
    activeTab: 0,
    focusIndex: 0,
    moversFilter: 'gainers', // 'gainers' | 'losers'
    searchQuery: '',
    indices: [],
    topGainers: [],
    topLosers: [],
    stocks: [],
    searchResults: [],
    watchlist: loadWatchlist(),
    marketStatus: '--',
    wsConnected: false,
    loading: false,
    errorMsg: '',
    detailItem: null,
    optionsOpen: false,
    optionsIndex: 0
  };

  var el = {
    marketBadge: doc.getElementById('market-status-badge'),
    wsBadge: doc.getElementById('ws-badge'),
    tabs: doc.querySelectorAll('.tab'),
    tabContent: doc.getElementById('tab-content'),
    detailView: doc.getElementById('detail-view'),
    optionsMenu: doc.getElementById('options-menu'),
    optionsList: doc.getElementById('options-list'),
    toast: doc.getElementById('toast'),
    softLeft: doc.getElementById('softkey-left'),
    softCenter: doc.getElementById('softkey-center'),
    softRight: doc.getElementById('softkey-right')
  };

  function loadWatchlist() {
    try {
      var raw = global.localStorage.getItem(WATCHLIST_KEY);
      if (raw) {
        var parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch (e) {}
    return ['RELIANCE', 'TCS', 'HDFCBANK'];
  }

  function saveWatchlist() {
    try {
      global.localStorage.setItem(WATCHLIST_KEY, JSON.stringify(state.watchlist));
    } catch (e) {}
  }

  function isInWatchlist(symbol) {
    return state.watchlist.indexOf(symbol) !== -1;
  }

  function toggleWatchlist(symbol) {
    if (!symbol) return;
    var idx = state.watchlist.indexOf(symbol);
    if (idx >= 0) {
      state.watchlist.splice(idx, 1);
      showToast('Removed ' + symbol);
    } else {
      state.watchlist.unshift(symbol);
      showToast('Added ' + symbol + ' to Watchlist');
    }
    saveWatchlist();
    render();
  }

  var toastTimer = null;
  function showToast(msg) {
    el.toast.textContent = msg;
    el.toast.classList.remove('hidden');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      el.toast.classList.add('hidden');
    }, 2200);
  }

  function fmtNum(val) {
    var num = Number(val);
    if (isNaN(num)) return '--';
    return num.toLocaleString('en-IN', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    });
  }

  function fmtVol(val) {
    var num = Number(val);
    if (isNaN(num) || num <= 0) return '--';
    if (num >= 10000000) return (num / 10000000).toFixed(2) + ' Cr';
    if (num >= 100000) return (num / 100000).toFixed(2) + ' L';
    return num.toLocaleString('en-IN');
  }

  function fmtSign(val) {
    var num = Number(val);
    if (isNaN(num)) return '--';
    return (num >= 0 ? '+' : '') + num.toFixed(2);
  }

  function escHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  function calcRangePct(low, high, cur) {
    var l = Number(low);
    var h = Number(high);
    var c = Number(cur);
    if (isNaN(l) || isNaN(h) || isNaN(c) || h <= l) return 50;
    return Math.max(4, Math.min(100, Math.round(((c - l) / (h - l)) * 100)));
  }

  function getMoversList() {
    if (state.moversFilter === 'gainers' && state.topGainers.length > 0) {
      return state.topGainers;
    }
    if (state.moversFilter === 'losers' && state.topLosers.length > 0) {
      return state.topLosers;
    }
    return state.stocks;
  }

  function getWatchlistItems() {
    var map = {};
    for (var i = 0; i < state.stocks.length; i++) {
      map[state.stocks[i].symbol] = state.stocks[i];
    }
    var out = [];
    for (var j = 0; j < state.watchlist.length; j++) {
      var sym = state.watchlist[j];
      if (map[sym]) {
        out.push(map[sym]);
      } else {
        out.push({
          symbol: sym,
          series: 'EQ',
          companyName: sym,
          lastPrice: 0,
          change: 0,
          pChange: 0
        });
      }
    }
    return out;
  }

  function getActiveListItems() {
    var tab = TABS[state.activeTab];
    if (tab === 'indices') return state.indices;
    if (tab === 'movers') return getMoversList();
    if (tab === 'watchlist') return getWatchlistItems();
    if (tab === 'search') return state.searchResults;
    return [];
  }

  function updateBadges() {
    var isOpen = String(state.marketStatus).toLowerCase() === 'open';
    el.marketBadge.textContent = isOpen ? 'OPEN' : 'CLOSED';
    el.marketBadge.className = 'badge ' + (isOpen ? 'badge-open' : 'badge-closed');

    el.wsBadge.className =
      'badge ' + (state.wsConnected ? 'badge-ws-on' : 'badge-ws-off');
  }

  function updateSoftkeys() {
    if (state.optionsOpen) {
      el.softLeft.textContent = '';
      el.softCenter.textContent = 'SELECT';
      el.softRight.textContent = 'Close';
      return;
    }
    if (state.detailItem) {
      if (state.detailItem.type === 'stock') {
        var sym = state.detailItem.data.symbol;
        el.softLeft.textContent = isInWatchlist(sym) ? '-Watch' : '+Watch';
      } else {
        el.softLeft.textContent = 'Refresh';
      }
      el.softCenter.textContent = '';
      el.softRight.textContent = 'Back';
      return;
    }

    var tab = TABS[state.activeTab];
    if (tab === 'movers') {
      el.softLeft.textContent =
        state.moversFilter === 'gainers' ? 'Losers' : 'Gainers';
    } else if (tab === 'watchlist') {
      el.softLeft.textContent = 'Remove';
    } else {
      el.softLeft.textContent = 'Refresh';
    }
    el.softCenter.textContent = 'OPEN';
    el.softRight.textContent = 'Options';
  }

  function scrollFocusedIntoView(container, selector) {
    var focused = container.querySelector(selector);
    if (!focused) return;
    var top = focused.offsetTop;
    var bottom = top + focused.offsetHeight;
    if (top < container.scrollTop) {
      container.scrollTop = top;
    } else if (bottom > container.scrollTop + container.clientHeight) {
      container.scrollTop = bottom - container.clientHeight;
    }
  }

  function renderTabs() {
    for (var i = 0; i < el.tabs.length; i++) {
      if (i === state.activeTab) {
        el.tabs[i].classList.add('active');
      } else {
        el.tabs[i].classList.remove('active');
      }
    }
  }

  function renderHeroIndexCard(item, isFocused) {
    var pct = Number(item.percentChange || 0);
    var pillCls = pct >= 0 ? 'chg-pos' : 'chg-neg';
    var rangePct = calcRangePct(item.low, item.high, item.last);

    var html =
      '<div class="hero-card' +
      (isFocused ? ' focused' : '') +
      '" data-idx="0">';
    html += '<div class="hero-top">';
    html += '<span class="hero-name">' + escHtml(item.index) + '</span>';
    html +=
      '<span class="hero-time">' +
      escHtml(item.timeVal ? item.timeVal.slice(-5) : 'NSE LIVE') +
      '</span>';
    html += '</div>';
    html += '<div class="hero-mid">';
    html += '<span class="hero-price">' + fmtNum(item.last) + '</span>';
    html +=
      '<span class="chg-pill ' +
      pillCls +
      '">' +
      fmtSign(item.variation) +
      ' (' +
      fmtSign(pct) +
      '%)</span>';
    html += '</div>';
    html +=
      '<div class="hero-range-bar"><div class="hero-range-fill" style="width:' +
      rangePct +
      '%"></div></div>';
    html +=
      '<div class="hero-hl"><span>L: ' +
      fmtNum(item.low) +
      '</span><span>H: ' +
      fmtNum(item.high) +
      '</span></div>';
    html += '</div>';
    return html;
  }

  function renderListTab() {
    var tab = TABS[state.activeTab];
    var html = '';

    if (tab === 'movers') {
      html += '<div class="sub-bar">';
      html += '<span>NIFTY 50 Snapshot</span>';
      html += '<div class="pill-switch">';
      html +=
        '<span class="pill ' +
        (state.moversFilter === 'gainers' ? 'active-gain' : '') +
        '">Gainers</span>';
      html +=
        '<span class="pill ' +
        (state.moversFilter === 'losers' ? 'active-loss' : '') +
        '">Losers</span>';
      html += '</div></div>';
    } else if (tab === 'search') {
      html += '<div class="search-box-wrap">';
      html +=
        '<input id="search-input" class="search-input" type="text" placeholder="Search NSE symbol (e.g. TCS)..." value="' +
        escHtml(state.searchQuery) +
        '" />';
      html += '</div>';
    }

    if (state.loading && getActiveListItems().length === 0) {
      html += '<div class="state-msg">Connecting to live NSE India...</div>';
      el.tabContent.innerHTML = html;
      return;
    }

    if (state.errorMsg && getActiveListItems().length === 0) {
      html +=
        '<div class="state-error">' +
        escHtml(state.errorMsg) +
        '<br/><br/>Press <b>F1</b> to retry.</div>';
      el.tabContent.innerHTML = html;
      bindSearchInput();
      return;
    }

    var items = getActiveListItems();
    if (state.focusIndex >= items.length) {
      state.focusIndex = Math.max(0, items.length - 1);
    }

    if (items.length === 0) {
      var emptyText =
        tab === 'watchlist'
          ? 'Watchlist is empty. Open any stock and press +Watch.'
          : tab === 'search'
          ? 'No matching NSE symbols.'
          : 'No live market data available.';
      html += '<div class="state-msg">' + emptyText + '</div>';
      el.tabContent.innerHTML = html;
      bindSearchInput();
      return;
    }

    for (var i = 0; i < items.length; i++) {
      var item = items[i];
      var isFocused = i === state.focusIndex;

      if (tab === 'indices' && i === 0) {
        html += renderHeroIndexCard(item, isFocused);
        continue;
      }

      var title = tab === 'indices' ? item.index : item.symbol;
      var sub =
        tab === 'indices'
          ? 'H: ' + fmtNum(item.high) + '  L: ' + fmtNum(item.low)
          : item.companyName || item.symbol;
      var price = tab === 'indices' ? item.last : item.lastPrice;
      var chg = tab === 'indices' ? item.variation : item.change;
      var pct = tab === 'indices' ? item.percentChange : item.pChange;
      var pillCls = Number(pct) >= 0 ? 'chg-pos' : 'chg-neg';

      html +=
        '<div class="list-item' +
        (isFocused ? ' focused' : '') +
        '" data-idx="' +
        i +
        '">';
      html += '<div class="item-left">';
      html += '<div class="item-title">' + escHtml(title) + '</div>';
      html += '<div class="item-sub">' + escHtml(sub) + '</div>';
      html += '</div>';
      html += '<div class="item-right">';
      html += '<div class="item-price">' + fmtNum(price) + '</div>';
      html +=
        '<span class="chg-pill ' +
        pillCls +
        '">' +
        fmtSign(chg) +
        ' (' +
        fmtSign(pct) +
        '%)</span>';
      html += '</div></div>';
    }

    el.tabContent.innerHTML = html;
    bindSearchInput();
    scrollFocusedIntoView(el.tabContent, '.focused');
  }

  function bindSearchInput() {
    var input = doc.getElementById('search-input');
    if (!input) return;
    input.oninput = function (e) {
      state.searchQuery = e.target.value;
      performSearch(state.searchQuery);
    };
  }

  function renderDetailView() {
    if (!state.detailItem) {
      el.detailView.classList.add('hidden');
      el.tabContent.classList.remove('hidden');
      return;
    }

    el.tabContent.classList.add('hidden');
    el.detailView.classList.remove('hidden');

    var d = state.detailItem.data;
    var isIndex = state.detailItem.type === 'index';
    var title = isIndex ? d.index : d.symbol;
    var sub = isIndex ? 'NSE Live Index' : d.companyName || d.symbol;
    var price = isIndex ? d.last : d.lastPrice;
    var chg = isIndex ? d.variation : d.change;
    var pct = isIndex ? d.percentChange : d.pChange;
    var pillCls = Number(pct) >= 0 ? 'chg-pos' : 'chg-neg';
    var high = isIndex ? d.high : d.dayHigh;
    var low = isIndex ? d.low : d.dayLow;
    var rangePct = calcRangePct(low, high, price);

    var html = '<div class="detail-header">';
    html += '<div class="detail-symbol">' + escHtml(title) + '</div>';
    html += '<div class="detail-name">' + escHtml(sub) + '</div>';
    html += '<div class="detail-price-row">';
    html += '<span class="detail-ltp">' + fmtNum(price) + '</span>';
    html +=
      '<span class="chg-pill ' +
      pillCls +
      '">' +
      fmtSign(chg) +
      ' (' +
      fmtSign(pct) +
      '%)</span>';
    html += '</div>';
    html +=
      '<div class="hero-range-bar"><div class="hero-range-fill" style="width:' +
      rangePct +
      '%"></div></div>';
    html += '</div>';

    html += '<div class="detail-grid">';
    html += detailRow('Open', fmtNum(d.open));
    html += detailRow('Prev Close', fmtNum(d.previousClose));
    html += detailRow('Day High', fmtNum(high));
    html += detailRow('Day Low', fmtNum(low));
    if (d.yearHigh) html += detailRow('52W High', fmtNum(d.yearHigh));
    if (d.yearLow) html += detailRow('52W Low', fmtNum(d.yearLow));
    if (!isIndex) {
      if (d.averagePrice) html += detailRow('VWAP / Avg', fmtNum(d.averagePrice));
      html += detailRow('Volume', fmtVol(d.totalTradedVolume));
      html += detailRow('Sector', d.industry || 'Equity');
    }
    html += '</div>';

    el.detailView.innerHTML = html;
    el.detailView.scrollTop = 0;
  }

  function detailRow(label, val) {
    return (
      '<div class="detail-row"><span class="detail-label">' +
      escHtml(label) +
      '</span><span class="detail-val">' +
      escHtml(val) +
      '</span></div>'
    );
  }

  function getOptionsItems() {
    return [
      { id: 'refresh', label: 'Refresh Live Data' },
      { id: 'set-proxy', label: 'Set API Proxy URL' },
      { id: 'help', label: 'Keypad Shortcuts' }
    ];
  }

  function renderOptionsMenu() {
    if (!state.optionsOpen) {
      el.optionsMenu.classList.add('hidden');
      return;
    }
    el.optionsMenu.classList.remove('hidden');
    var opts = getOptionsItems();
    var html = '';
    for (var i = 0; i < opts.length; i++) {
      html +=
        '<div class="option-item' +
        (i === state.optionsIndex ? ' focused' : '') +
        '" data-opt-idx="' +
        i +
        '">' +
        escHtml(opts[i].label) +
        '</div>';
    }
    el.optionsList.innerHTML = html;
  }

  function render() {
    updateBadges();
    renderTabs();
    renderListTab();
    renderDetailView();
    renderOptionsMenu();
    updateSoftkeys();
  }

  function startLiveStream() {
    global.NseApi.connectIndicesStream(
      function (tick) {
        if (!tick || !tick.index) return;
        var updated = false;
        for (var i = 0; i < state.indices.length; i++) {
          if (state.indices[i].index === tick.index) {
            state.indices[i].last = tick.last;
            state.indices[i].variation = tick.variation;
            state.indices[i].percentChange = tick.percentChange;
            if (tick.high) state.indices[i].high = tick.high;
            if (tick.low) state.indices[i].low = tick.low;
            if (tick.timeVal) state.indices[i].timeVal = tick.timeVal;
            updated = true;
            break;
          }
        }
        if (
          state.detailItem &&
          state.detailItem.type === 'index' &&
          state.detailItem.data.index === tick.index
        ) {
          state.detailItem.data = Object.assign({}, state.detailItem.data, tick);
          renderDetailView();
        }
        if (updated && TABS[state.activeTab] === 'indices' && !state.detailItem) {
          renderListTab();
        }
      },
      function (connected) {
        state.wsConnected = connected;
        updateBadges();
      }
    );
  }

  function loadAllData() {
    state.loading = true;
    state.errorMsg = '';
    render();

    global.NseApi.getStatus(function (err, res) {
      if (!err && res && res.marketState && res.marketState.length > 0) {
        state.marketStatus = res.marketState[0].marketStatus || 'Closed';
      }
      updateBadges();
    });

    global.NseApi.getIndices(function (err, res) {
      state.loading = false;
      if (!err && res && Array.isArray(res.data)) {
        state.indices = res.data;
        state.errorMsg = '';
      } else if (err) {
        state.errorMsg = err.message || 'Unable to load NSE indices';
      }
      render();
    });

    global.NseApi.getNifty50(function (err, res) {
      if (!err && res) {
        state.topGainers = Array.isArray(res.topGainers) ? res.topGainers : [];
        state.topLosers = Array.isArray(res.topLosers) ? res.topLosers : [];
        state.stocks = Array.isArray(res.data) ? res.data : [];
        if (!state.searchQuery) {
          state.searchResults = state.stocks.slice(0, 12);
        }
      }
      render();
    });

    // Hydrate any watchlist symbols missing from snapshot
    hydrateWatchlistQuotes();
    startLiveStream();
  }

  function hydrateWatchlistQuotes() {
    for (var i = 0; i < state.watchlist.length; i++) {
      (function (sym) {
        global.NseApi.getQuote(sym, 'EQ', function (err, res) {
          if (err || !res || !res.data) return;
          var found = false;
          for (var j = 0; j < state.stocks.length; j++) {
            if (state.stocks[j].symbol === sym) {
              state.stocks[j] = res.data;
              found = true;
              break;
            }
          }
          if (!found) state.stocks.push(res.data);
          if (TABS[state.activeTab] === 'watchlist') renderListTab();
        });
      })(state.watchlist[i]);
    }
  }

  function performSearch(q) {
    global.NseApi.search(q, function (err, res) {
      if (!err && res && Array.isArray(res.symbols)) {
        var priceMap = {};
        for (var i = 0; i < state.stocks.length; i++) {
          priceMap[state.stocks[i].symbol] = state.stocks[i];
        }
        state.searchResults = res.symbols.map(function (item) {
          return (
            priceMap[item.symbol] || {
              symbol: item.symbol,
              series: item.series || 'EQ',
              companyName: item.companyName || item.symbol,
              lastPrice: 0,
              change: 0,
              pChange: 0
            }
          );
        });
        state.focusIndex = 0;
        renderListTab();
      }
    });
  }

  function openSelected() {
    var items = getActiveListItems();
    if (!items || items.length === 0) return;
    var item = items[state.focusIndex];
    if (!item) return;

    var tab = TABS[state.activeTab];
    if (tab === 'indices') {
      state.detailItem = { type: 'index', data: item };
      render();
      return;
    }

    state.detailItem = { type: 'stock', data: item };
    render();

    global.NseApi.getQuote(item.symbol, item.series || 'EQ', function (err, res) {
      if (!err && res && res.data && state.detailItem) {
        state.detailItem = { type: 'stock', data: res.data };
        renderDetailView();
      }
    });
  }

  function executeOption(optId) {
    state.optionsOpen = false;
    if (optId === 'refresh') {
      showToast('Refreshing live NSE data...');
      loadAllData();
    } else if (optId === 'set-proxy') {
      var cur = global.NseApi.getProxyUrl();
      var updated = global.prompt('Enter NSE Proxy API URL:', cur);
      if (updated && updated.trim()) {
        global.NseApi.setProxyUrl(updated.trim());
        showToast('Proxy URL updated');
        loadAllData();
      }
    } else if (optId === 'help') {
      showToast('Arrows: Nav | 1-4: Tabs | *: Watch | F1/F2: Softkeys');
    }
    render();
  }

  function handleSoftLeft() {
    if (state.optionsOpen) return;
    if (state.detailItem) {
      if (state.detailItem.type === 'stock') {
        toggleWatchlist(state.detailItem.data.symbol);
      } else {
        loadAllData();
      }
      return;
    }

    var tab = TABS[state.activeTab];
    if (tab === 'movers') {
      state.moversFilter =
        state.moversFilter === 'gainers' ? 'losers' : 'gainers';
      state.focusIndex = 0;
      render();
    } else if (tab === 'watchlist') {
      var items = getWatchlistItems();
      if (items[state.focusIndex]) {
        toggleWatchlist(items[state.focusIndex].symbol);
      }
    } else {
      showToast('Refreshing...');
      loadAllData();
    }
  }

  function handleSoftRight() {
    if (state.optionsOpen) {
      state.optionsOpen = false;
      render();
      return;
    }
    if (state.detailItem) {
      state.detailItem = null;
      render();
      return;
    }
    state.optionsOpen = true;
    state.optionsIndex = 0;
    render();
  }

  function isConfirmKey(e) {
    var key = e.key;
    return (
      key === 'Enter' ||
      key === 'Accept' ||
      key === 'Select' ||
      key === 'Ok' ||
      e.keyCode === 13
    );
  }

  function findDataAttr(node, attr) {
    while (node && node !== doc) {
      if (node.getAttribute && node.getAttribute(attr) !== null) {
        return node.getAttribute(attr);
      }
      node = node.parentNode;
    }
    return null;
  }

  function handleKeyDown(e) {
    var key = e.key;
    var enterPressed = isConfirmKey(e);
    global.NseApi.emitDebug('key', { key: key, code: e.code || '' });

    if (key === 'SoftLeft' || key === 'F1') {
      e.preventDefault();
      handleSoftLeft();
      return;
    }
    if (key === 'SoftRight' || key === 'F2') {
      e.preventDefault();
      handleSoftRight();
      return;
    }
    if (key === 'Backspace' || key === 'Escape') {
      var activeEl = doc.activeElement;
      if (
        key === 'Backspace' &&
        activeEl &&
        activeEl.id === 'search-input' &&
        activeEl.value.length > 0
      ) {
        return;
      }
      if (state.optionsOpen || state.detailItem) {
        e.preventDefault();
        handleSoftRight();
      }
      return;
    }

    if (state.optionsOpen) {
      var opts = getOptionsItems();
      if (key === 'ArrowDown') {
        e.preventDefault();
        state.optionsIndex = (state.optionsIndex + 1) % opts.length;
        renderOptionsMenu();
      } else if (key === 'ArrowUp') {
        e.preventDefault();
        state.optionsIndex = (state.optionsIndex - 1 + opts.length) % opts.length;
        renderOptionsMenu();
      } else if (enterPressed) {
        e.preventDefault();
        executeOption(opts[state.optionsIndex].id);
      }
      return;
    }

    if (state.detailItem) {
      if (key === 'ArrowDown') {
        e.preventDefault();
        el.detailView.scrollTop += 28;
      } else if (key === 'ArrowUp') {
        e.preventDefault();
        el.detailView.scrollTop = Math.max(0, el.detailView.scrollTop - 28);
      } else if (key === '*' && state.detailItem.type === 'stock') {
        toggleWatchlist(state.detailItem.data.symbol);
      }
      return;
    }

    var inSearchInput =
      doc.activeElement && doc.activeElement.id === 'search-input';

    if (!inSearchInput && (key === '1' || key === '2' || key === '3' || key === '4')) {
      e.preventDefault();
      state.activeTab = Number(key) - 1;
      state.focusIndex = 0;
      render();
      return;
    }

    if (key === '*') {
      var curItems = getActiveListItems();
      if (TABS[state.activeTab] !== 'indices' && curItems[state.focusIndex]) {
        e.preventDefault();
        toggleWatchlist(curItems[state.focusIndex].symbol);
      }
      return;
    }

    if (key === 'ArrowLeft') {
      if (inSearchInput) return;
      e.preventDefault();
      state.activeTab = (state.activeTab - 1 + TABS.length) % TABS.length;
      state.focusIndex = 0;
      render();
      return;
    }

    if (key === 'ArrowRight') {
      if (inSearchInput) return;
      e.preventDefault();
      state.activeTab = (state.activeTab + 1) % TABS.length;
      state.focusIndex = 0;
      render();
      return;
    }

    var items = getActiveListItems();
    if (key === 'ArrowDown') {
      e.preventDefault();
      if (inSearchInput) doc.activeElement.blur();
      if (items.length > 0) {
        state.focusIndex = (state.focusIndex + 1) % items.length;
        renderListTab();
      }
      return;
    }

    if (key === 'ArrowUp') {
      e.preventDefault();
      if (TABS[state.activeTab] === 'search' && state.focusIndex === 0) {
        var inp = doc.getElementById('search-input');
        if (inp) inp.focus();
        return;
      }
      if (items.length > 0) {
        state.focusIndex = (state.focusIndex - 1 + items.length) % items.length;
        renderListTab();
      }
      return;
    }

    if (enterPressed) {
      if (inSearchInput) {
        doc.activeElement.blur();
        return;
      }
      e.preventDefault();
      openSelected();
    }
  }

  doc.addEventListener('keydown', handleKeyDown);

  el.tabContent.addEventListener('click', function (e) {
    var idxStr = findDataAttr(e.target, 'data-idx');
    if (idxStr !== null) {
      var idx = Number(idxStr);
      if (!isNaN(idx)) {
        state.focusIndex = idx;
        openSelected();
      }
    }
  });

  el.optionsList.addEventListener('click', function (e) {
    var optIdxStr = findDataAttr(e.target, 'data-opt-idx');
    if (optIdxStr !== null) {
      var opts = getOptionsItems();
      var optIdx = Number(optIdxStr);
      if (opts[optIdx]) {
        state.optionsIndex = optIdx;
        executeOption(opts[optIdx].id);
      }
    }
  });

  for (var t = 0; t < el.tabs.length; t++) {
    (function (idx) {
      el.tabs[idx].addEventListener('click', function () {
        state.activeTab = idx;
        state.focusIndex = 0;
        state.detailItem = null;
        render();
      });
    })(t);
  }
  el.softLeft.addEventListener('click', handleSoftLeft);
  el.softCenter.addEventListener('click', function () {
    if (state.optionsOpen) {
      var opts = getOptionsItems();
      if (opts[state.optionsIndex]) {
        executeOption(opts[state.optionsIndex].id);
      }
      return;
    }
    if (!state.detailItem) {
      openSelected();
    }
  });
  el.softRight.addEventListener('click', handleSoftRight);

  global.addEventListener('message', function (event) {
    if (event.data && event.data.channel === 'NSE_KAIOS_SIM_KEY') {
      var synthEvent = {
        key: event.data.key,
        code: event.data.key,
        preventDefault: function () {}
      };
      handleKeyDown(synthEvent);
    }
  });

  loadAllData();
})(window, document);
