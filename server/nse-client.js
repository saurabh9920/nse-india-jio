'use strict';

/**
 * Real NSE India Mobile API Client (from nse_india_app)
 * Base URL : https://www.nseindia.in
 * Auth     : POST /home/auth/login -> Bearer token
 * Stream   : wss://streamer.nseindia.in/streams/indices/mindices
 */

const NSE_BASE = 'https://www.nseindia.in';
const NSE_WS_URL = 'wss://streamer.nseindia.in/streams/indices/mindices';
const NSE_USER = 'nsewebapi';
const NSE_PASS =
  'IREkiQbnLsVsc2cmW0H4EOjKqZOJB9c1bk2CyWF5QvcUoTDv/5gwsCpj3Ez7eZmFLlnun2tT2EOJ4tyhmmWhQaNFhaTrY9jo5UWDA4i+ylEMyXnRTmFwByOF3S2enpAypDkcCetImgJcoqFHGJGkw2pLaXXhCwvzpPmfmi4caNg=';

class NseClient {
  constructor() {
    this.token = '';
    this.tokenFetchedAt = 0;
    this.tokenTtlMs = 20 * 60 * 1000;
    this.ongoingLogin = null;
    this.cache = new Map();
    this.cacheTtlMs = 5000;
  }

  async ensureToken(forceRefresh = false) {
    if (
      !forceRefresh &&
      this.token &&
      Date.now() - this.tokenFetchedAt < this.tokenTtlMs
    ) {
      return this.token;
    }

    if (this.ongoingLogin) {
      return this.ongoingLogin;
    }

    this.ongoingLogin = (async () => {
      const res = await fetch(`${NSE_BASE}/home/auth/login`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: '*/*',
          Connection: 'keep-alive'
        },
        body: JSON.stringify({
          username: NSE_USER,
          password: NSE_PASS,
          deviceId: 'kaios-jiophone-nse'
        })
      });

      if (!res.ok) {
        throw new Error(`NSE auth failed with HTTP ${res.status}`);
      }

      const raw = (await res.text()).trim().replace(/"/g, '');
      if (!raw) {
        throw new Error('Empty auth token returned by NSE');
      }

      this.token = raw;
      this.tokenFetchedAt = Date.now();
      return this.token;
    })();

    try {
      return await this.ongoingLogin;
    } finally {
      this.ongoingLogin = null;
    }
  }

  async fetchJson(apiPath, cacheTtl = this.cacheTtlMs) {
    const cached = this.cache.get(apiPath);
    if (cached && Date.now() - cached.ts < cacheTtl) {
      return cached.data;
    }

    let token = await this.ensureToken(false);
    const makeHeaders = (t) => ({
      Authorization: `Bearer ${t}`,
      Accept: '*/*',
      'Accept-Language': 'en-US',
      Referer: NSE_BASE,
      Connection: 'keep-alive'
    });

    let res = await fetch(`${NSE_BASE}${apiPath}`, {
      headers: makeHeaders(token)
    });

    if (res.status === 401 || res.status === 403) {
      token = await this.ensureToken(true);
      res = await fetch(`${NSE_BASE}${apiPath}`, {
        headers: makeHeaders(token)
      });
    }

    if (!res.ok) {
      throw new Error(`NSE API ${apiPath} failed with HTTP ${res.status}`);
    }

    const parsed = await res.json();
    this.cache.set(apiPath, { ts: Date.now(), data: parsed });
    return parsed;
  }

  async getMarketStatus() {
    const json = await this.fetchJson(
      '/home/api/v1/getMarketStatus?segment=CM&type=M',
      10000
    );
    return {
      source: 'live',
      marketState: [
        {
          market: json.segment || 'CM',
          marketStatus: json.marketStatus || 'Closed',
          tradeDate: json.date || '',
          message: json.marketStatusMessage || ''
        }
      ],
      timestamp: new Date().toISOString()
    };
  }

  async getIndices() {
    const list = await this.fetchJson(
      '/home/api/v1/indexDataByIndexName?flag=0&index=ALLINDICES&type=m',
      5000
    );
    const wanted = [
      'NIFTY 50',
      'NIFTY BANK',
      'NIFTY NEXT 50',
      'NIFTY IT',
      'NIFTY MIDCAP 100',
      'NIFTY 100',
      'NIFTY FIN SERVICE',
      'INDIA VIX'
    ];
    const byName = new Map();
    (Array.isArray(list) ? list : []).forEach((item) => {
      if (item && item.indexName) {
        byName.set(item.indexName, item);
      }
    });

    const selected = [];
    wanted.forEach((name) => {
      const item = byName.get(name);
      if (item) selected.push(item);
    });
    if (selected.length === 0 && Array.isArray(list)) {
      selected.push(...list.slice(0, 12));
    }

    const data = selected.map((item) => {
      const last = Number(item.last || 0);
      const prev = Number(item.previousClose || 0);
      const variation =
        item.change !== undefined ? Number(item.change) : Number((last - prev).toFixed(2));
      return {
        index: item.indexName,
        last,
        variation,
        percentChange: Number(item.percChange || 0),
        open: Number(item.open || 0),
        high: Number(item.high || 0),
        low: Number(item.low || 0),
        previousClose: prev,
        yearHigh: Number(item.yearHigh || 0),
        yearLow: Number(item.yearLow || 0),
        timeVal: item.timeVal || ''
      };
    });

    return {
      source: 'live',
      data,
      timestamp: new Date().toISOString()
    };
  }

  async getNifty50Snapshot() {
    const json = await this.fetchJson(
      '/home/api/v1/getMarketSnapshotByIndex?type=m&noOfRecords=15&flag=A&index=NIFTY%2050',
      5000
    );

    const mapRow = (row) => {
      const last = Number(row.lastPrice || 0);
      const prev = Number(row.previousClose || 0);
      const change = Number(row.change !== undefined ? row.change : last - prev);
      const pChange =
        row.pChange !== undefined
          ? Number(row.pChange)
          : prev > 0
          ? Number(((change / prev) * 100).toFixed(2))
          : 0;
      return {
        symbol: row.symbol,
        series: row.series || 'EQ',
        companyName: row.companyName || row.symbol,
        lastPrice: last,
        change,
        pChange,
        open: Number(row.openPrice || row.open || 0),
        dayHigh: Number(row.highPrice || row.dayHigh || 0),
        dayLow: Number(row.lowPrice || row.dayLow || 0),
        previousClose: prev,
        totalTradedVolume: Number(row.totalTradedVolume || 0)
      };
    };

    const topGainers = (json.topGainers || []).map(mapRow);
    const topLosers = (json.topLoosers || json.topLosers || []).map(mapRow);
    const mostActive = (json.mostActiveValue || json.mostActive || []).map(mapRow);

    // Deduplicated combined list
    const seen = new Set();
    const combined = [];
    [...topGainers, ...topLosers, ...mostActive].forEach((row) => {
      if (row.symbol && !seen.has(row.symbol)) {
        seen.add(row.symbol);
        combined.push(row);
      }
    });

    return {
      source: 'live',
      topGainers,
      topLosers,
      mostActive,
      data: combined,
      timestamp: new Date().toISOString()
    };
  }

  async getQuote(symbol, series = 'EQ') {
    const clean = String(symbol || '').trim().toUpperCase();
    if (!clean) {
      throw new Error('Symbol is required');
    }

    const json = await this.fetchJson(
      `/CashMarketService/getQuoteData?marketType=N&series=${encodeURIComponent(series)}&symbol=${encodeURIComponent(clean)}`,
      3000
    );

    const entry = Array.isArray(json.equityResponse) ? json.equityResponse[0] : null;
    if (!entry) {
      throw new Error(`No quote data found for ${clean}`);
    }

    const meta = entry.metaData || {};
    const orderBook = entry.orderBook || {};
    const tradeInfo = entry.tradeInfo || {};
    const priceInfo = entry.priceInfo || {};

    const lastPrice = Number(
      orderBook.lastPrice || meta.lastPrice || priceInfo.lastPrice || meta.closePrice || 0
    );
    const prevClose = Number(meta.previousClose || 0);
    const change = Number(
      meta.change !== undefined ? meta.change : lastPrice - prevClose
    );
    const pChange =
      meta.pChange !== undefined
        ? Number(meta.pChange)
        : prevClose > 0
        ? Number(((change / prevClose) * 100).toFixed(2))
        : 0;

    return {
      source: 'live',
      data: {
        symbol: meta.symbol || clean,
        series: meta.series || series,
        companyName: meta.companyName || clean,
        industry: meta.industry || tradeInfo.sector || 'Equity',
        lastPrice,
        change,
        pChange,
        open: Number(meta.open || 0),
        dayHigh: Number(meta.dayHigh || 0),
        dayLow: Number(meta.dayLow || 0),
        previousClose: prevClose,
        averagePrice: Number(meta.averagePrice || 0),
        yearHigh: Number(priceInfo.yearH || meta.yearHigh || 0),
        yearLow: Number(priceInfo.yearL || meta.yearLow || 0),
        totalTradedVolume: Number(
          tradeInfo.totalTradedVolume || meta.totalTradedVolume || 0
        )
      },
      timestamp: new Date().toISOString()
    };
  }

  async searchSymbols(query) {
    const q = String(query || '').trim();
    if (!q) {
      const snap = await this.getNifty50Snapshot();
      return {
        source: 'live',
        symbols: snap.data.slice(0, 12).map((s) => ({
          symbol: s.symbol,
          series: s.series,
          companyName: s.companyName
        }))
      };
    }

    const list = await this.fetchJson(
      `/home/api/v1/smartSearch?symbol=${encodeURIComponent(q)}&flag=0`,
      5000
    );

    const symbols = (Array.isArray(list) ? list : []).slice(0, 20).map((item) => ({
      symbol: item.symbol,
      series: item.series || 'EQ',
      companyName: item.companyName || item.symbol
    }));

    return {
      source: 'live',
      symbols
    };
  }
}

module.exports = { NseClient, NSE_WS_URL };
