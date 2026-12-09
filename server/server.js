'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');
const { URL } = require('url');
const { NseClient, NSE_WS_URL } = require('./nse-client');

const ROOT_DIR = path.resolve(__dirname, '..');
const APP_DIR = path.join(ROOT_DIR, 'app');
const EMULATOR_DIR = path.join(ROOT_DIR, 'emulator');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webapp': 'application/x-web-app-manifest+json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon'
};

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Cache-Control': 'no-store'
  });
  res.end(body);
}

function serveStatic(res, baseDir, relPath) {
  const safeRel = path.normalize(relPath).replace(/^(\.\.[/\\])+/, '');
  let filePath = path.join(baseDir, safeRel);

  if (!filePath.startsWith(baseDir)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  if (fs.existsSync(filePath) && fs.statSync(filePath).isDirectory()) {
    filePath = path.join(filePath, 'index.html');
  }

  if (!fs.existsSync(filePath)) {
    res.writeHead(404);
    res.end('Not found');
    return;
  }

  const ext = path.extname(filePath).toLowerCase();
  const contentType = MIME_TYPES[ext] || 'application/octet-stream';
  res.writeHead(200, {
    'Content-Type': contentType,
    'Access-Control-Allow-Origin': '*',
    'Cache-Control': 'no-store'
  });
  fs.createReadStream(filePath).pipe(res);
}

/**
 * Bridges wss://streamer.nseindia.in/streams/indices/mindices to SSE clients
 * (/api/stream/indices) so KaiOS 2.5 (Gecko 48) receives real-time ticks.
 */
class LiveIndicesStreamBridge {
  constructor() {
    this.clients = new Set();
    this.ws = null;
    this.reconnectTimer = null;
  }

  addClient(res) {
    res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache',
      Connection: 'keep-alive',
      'Access-Control-Allow-Origin': '*'
    });
    res.write('event: connected\ndata: {"ok":true}\n\n');
    this.clients.add(res);
    this.ensureConnected();

    res.on('close', () => {
      this.clients.delete(res);
      if (this.clients.size === 0 && this.ws) {
        try {
          this.ws.close();
        } catch (_) {}
        this.ws = null;
      }
    });
  }

  broadcast(event, data) {
    const payload = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
    for (const res of this.clients) {
      try {
        res.write(payload);
      } catch (_) {
        this.clients.delete(res);
      }
    }
  }

  ensureConnected() {
    if (this.ws || this.clients.size === 0 || typeof WebSocket === 'undefined') {
      return;
    }

    try {
      const ws = new WebSocket(NSE_WS_URL, {
        headers: { Origin: 'https://www.nseindia.in' }
      });
      this.ws = ws;

      ws.addEventListener('message', (ev) => {
        try {
          const tick = JSON.parse(String(ev.data));
          if (!tick || !tick.indexName) return;
          this.broadcast('tick', {
            index: tick.indexName,
            last: Number(tick.currentPrice || tick.last || 0),
            variation: Number(tick.change || 0),
            percentChange: Number(tick.perChange || 0),
            open: Number(tick.open || 0),
            high: Number(tick.high || 0),
            low: Number(tick.low || 0),
            previousClose: Number(tick.previousClose || 0),
            timeVal: tick.recievedTime || tick.dessiminationTime || ''
          });
        } catch (_) {}
      });

      ws.addEventListener('close', () => {
        this.ws = null;
        if (this.clients.size > 0 && !this.reconnectTimer) {
          this.reconnectTimer = setTimeout(() => {
            this.reconnectTimer = null;
            this.ensureConnected();
          }, 3000);
        }
      });

      ws.addEventListener('error', () => {
        try {
          ws.close();
        } catch (_) {}
      });
    } catch (_) {
      this.ws = null;
    }
  }
}

function createServer(client = new NseClient()) {
  const streamBridge = new LiveIndicesStreamBridge();

  return http.createServer(async (req, res) => {
    if (req.method === 'OPTIONS') {
      res.writeHead(204, {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type'
      });
      res.end();
      return;
    }

    const reqUrl = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    const pathname = reqUrl.pathname;

    try {
      if (pathname === '/api/health') {
        return sendJson(res, 200, { ok: true, service: 'nse-india-kaios-live' });
      }
      if (pathname === '/api/stream/indices') {
        return streamBridge.addClient(res);
      }
      if (pathname === '/api/status') {
        return sendJson(res, 200, await client.getMarketStatus());
      }
      if (pathname === '/api/indices') {
        return sendJson(res, 200, await client.getIndices());
      }
      if (pathname === '/api/nifty50') {
        return sendJson(res, 200, await client.getNifty50Snapshot());
      }
      if (pathname === '/api/quote') {
        const symbol = reqUrl.searchParams.get('symbol');
        const series = reqUrl.searchParams.get('series') || 'EQ';
        if (!symbol) {
          return sendJson(res, 400, { error: 'Missing ?symbol= parameter' });
        }
        return sendJson(res, 200, await client.getQuote(symbol, series));
      }
      if (pathname === '/api/search') {
        const q = reqUrl.searchParams.get('q') || '';
        return sendJson(res, 200, await client.searchSymbols(q));
      }

      if (pathname === '/') {
        res.writeHead(302, { Location: '/emulator/' });
        res.end();
        return;
      }
      if (pathname.startsWith('/app')) {
        const rel = pathname.slice('/app'.length) || '/index.html';
        return serveStatic(res, APP_DIR, rel);
      }
      if (pathname.startsWith('/emulator')) {
        const rel = pathname.slice('/emulator'.length) || '/index.html';
        return serveStatic(res, EMULATOR_DIR, rel);
      }

      res.writeHead(404);
      res.end('Not found');
    } catch (err) {
      sendJson(res, 502, { error: err.message || 'NSE upstream error' });
    }
  });
}

if (require.main === module) {
  const port = Number(process.env.PORT || 3000);
  const host = process.env.HOST || '0.0.0.0';
  const server = createServer();
  server.listen(port, host, () => {
    console.log(`NSE India KaiOS Live Server running at:`);
    console.log(`  JioPhone Emulator & Debugger : http://localhost:${port}/emulator/`);
    console.log(`  Standalone KaiOS App (240x320): http://localhost:${port}/app/`);
    console.log(`  Live NSE API + SSE Stream    : http://localhost:${port}/api/indices`);
  });
}

module.exports = { createServer };
