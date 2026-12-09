'use strict';

const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

const CHROME_PATH = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const OUT_DIR = path.resolve(__dirname, '..', 'store-assets', 'screenshots');
const USER_DATA_DIR = '/tmp/chrome-kaistore-shot';
const DEBUG_PORT = 9229;

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function getDebuggerWsUrl() {
  for (let i = 0; i < 30; i++) {
    try {
      const res = await fetch(`http://127.0.0.1:${DEBUG_PORT}/json/list`);
      const targets = await res.json();
      const page = targets.find((t) => t.type === 'page' && t.webSocketDebuggerUrl);
      if (page) return page.webSocketDebuggerUrl;
    } catch (_) {}
    await sleep(200);
  }
  throw new Error('Timed out waiting for Chrome DevTools target');
}

function createCdpClient(wsUrl) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(wsUrl);
    let nextId = 1;
    const pending = new Map();

    ws.addEventListener('open', () => {
      resolve({
        send(method, params = {}) {
          const id = nextId++;
          return new Promise((res, rej) => {
            pending.set(id, { res, rej });
            ws.send(JSON.stringify({ id, method, params }));
          });
        },
        close() {
          ws.close();
        }
      });
    });

    ws.addEventListener('message', (event) => {
      const msg = JSON.parse(event.data);
      if (msg.id && pending.has(msg.id)) {
        const { res, rej } = pending.get(msg.id);
        pending.delete(msg.id);
        if (msg.error) rej(new Error(msg.error.message));
        else res(msg.result);
      }
    });

    ws.addEventListener('error', reject);
  });
}

async function waitForSelector(cdp, selector, timeoutMs = 8000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const res = await cdp.send('Runtime.evaluate', {
      expression: `Boolean(document.querySelector(${JSON.stringify(selector)}))`,
      returnByValue: true
    });
    if (res.result && res.result.value) return;
    await sleep(150);
  }
  throw new Error(`Timed out waiting for selector: ${selector}`);
}

async function sendKey(cdp, key) {
  await cdp.send('Runtime.evaluate', {
    expression: `document.dispatchEvent(new KeyboardEvent('keydown', { key: ${JSON.stringify(key)}, bubbles: true }))`
  });
}

async function saveShot(cdp, filename) {
  const { data } = await cdp.send('Page.captureScreenshot', { format: 'png' });
  const outPath = path.join(OUT_DIR, filename);
  fs.writeFileSync(outPath, Buffer.from(data, 'base64'));
  console.log(`Saved ${outPath}`);
}

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  fs.rmSync(USER_DATA_DIR, { recursive: true, force: true });

  const chrome = spawn(
    CHROME_PATH,
    [
      '--headless=new',
      '--disable-gpu',
      '--no-sandbox',
      `--remote-debugging-port=${DEBUG_PORT}`,
      `--user-data-dir=${USER_DATA_DIR}`,
      '--window-size=240,320',
      'about:blank'
    ],
    { stdio: 'ignore' }
  );

  try {
    const wsUrl = await getDebuggerWsUrl();
    const cdp = await createCdpClient(wsUrl);

    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: 240,
      height: 320,
      deviceScaleFactor: 1,
      mobile: true
    });

    await cdp.send('Page.navigate', { url: 'http://localhost:3000/app/' });
    await waitForSelector(cdp, '.hero-card');
    await sleep(600);

    // 1. Indices (Portrait 240x320)
    await saveShot(cdp, '01-indices-240x320.png');

    // 2. Movers (Top Gainers)
    await sendKey(cdp, '2');
    await waitForSelector(cdp, '.sub-bar');
    await sleep(250);
    await saveShot(cdp, '02-movers-240x320.png');

    // 3. Stock Detail
    await sendKey(cdp, 'Enter');
    await waitForSelector(cdp, '.detail-header');
    await sleep(300);
    await saveShot(cdp, '03-stock-detail-240x320.png');

    // 4. Back -> Watchlist
    await sendKey(cdp, 'Escape');
    await sleep(200);
    await sendKey(cdp, '3');
    await waitForSelector(cdp, '.list-item');
    await sleep(250);
    await saveShot(cdp, '04-watchlist-240x320.png');

    // 5. JioPhone 2 Landscape (320x240)
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: 320,
      height: 240,
      deviceScaleFactor: 1,
      mobile: true
    });
    await sendKey(cdp, '1');
    await waitForSelector(cdp, '.list-item');
    await sleep(250);
    await saveShot(cdp, '05-jiophone2-landscape-320x240.png');

    cdp.close();
  } finally {
    chrome.kill('SIGKILL');
    fs.rmSync(USER_DATA_DIR, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
