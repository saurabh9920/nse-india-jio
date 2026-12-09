'use strict';

const assert = require('assert');
const http = require('http');
const fs = require('fs');
const path = require('path');
const { createServer } = require('../server/server');

function request(port, reqPath) {
  return new Promise((resolve, reject) => {
    http
      .get(`http://127.0.0.1:${port}${reqPath}`, (res) => {
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => {
          resolve({
            status: res.statusCode,
            headers: res.headers,
            body: Buffer.concat(chunks).toString('utf8')
          });
        });
      })
      .on('error', reject);
  });
}

async function run() {
  const server = createServer();
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;

  try {
    // 1. Validate manifests
    const webapp = JSON.parse(
      fs.readFileSync(path.join(__dirname, '..', 'app', 'manifest.webapp'), 'utf8')
    );
    assert.strictEqual(webapp.name, 'NSE India');
    assert.strictEqual(webapp.launch_path, '/index.html');
    assert.strictEqual(webapp.type, 'privileged');
    assert.ok(webapp.permissions.systemXHR);

    // 2. Health check
    const health = await request(port, '/api/health');
    assert.strictEqual(health.status, 200);
    assert.strictEqual(JSON.parse(health.body).ok, true);

    // 3. Live NSE India API endpoints
    const statusRes = await request(port, '/api/status');
    assert.strictEqual(statusRes.status, 200);
    assert.strictEqual(JSON.parse(statusRes.body).source, 'live');

    const idxRes = await request(port, '/api/indices');
    assert.strictEqual(idxRes.status, 200);
    const idxJson = JSON.parse(idxRes.body);
    assert.strictEqual(idxJson.source, 'live');
    assert.ok(Array.isArray(idxJson.data) && idxJson.data.length >= 5);
    assert.strictEqual(idxJson.data[0].index, 'NIFTY 50');

    const niftyRes = await request(port, '/api/nifty50');
    assert.strictEqual(niftyRes.status, 200);
    const niftyJson = JSON.parse(niftyRes.body);
    assert.strictEqual(niftyJson.source, 'live');
    assert.ok(Array.isArray(niftyJson.topGainers) && niftyJson.topGainers.length > 0);
    assert.ok(Array.isArray(niftyJson.topLosers) && niftyJson.topLosers.length > 0);

    const quoteRes = await request(port, '/api/quote?symbol=RELIANCE&series=EQ');
    assert.strictEqual(quoteRes.status, 200);
    const quoteJson = JSON.parse(quoteRes.body);
    assert.strictEqual(quoteJson.source, 'live');
    assert.strictEqual(quoteJson.data.symbol, 'RELIANCE');
    assert.ok(quoteJson.data.lastPrice > 0);

    const searchRes = await request(port, '/api/search?q=TCS');
    assert.strictEqual(searchRes.status, 200);
    assert.ok(JSON.parse(searchRes.body).symbols.some((s) => s.symbol === 'TCS'));

    // 4. Static KaiOS App & Emulator serving
    const appHtml = await request(port, '/app/index.html');
    assert.strictEqual(appHtml.status, 200);
    assert.ok(appHtml.body.includes('NSE'));

    const emuHtml = await request(port, '/emulator/index.html');
    assert.strictEqual(emuHtml.status, 200);
    assert.ok(emuHtml.body.includes('JioPhone'));

    console.log('All Live NSE India KaiOS tests passed!');
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
