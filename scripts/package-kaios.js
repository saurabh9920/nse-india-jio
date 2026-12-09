'use strict';

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const rootDir = path.resolve(__dirname, '..');
const appDir = path.join(rootDir, 'app');
const distDir = path.join(rootDir, 'dist');
const outZip = path.join(distDir, 'nse-india-kaios.zip');

if (!fs.existsSync(distDir)) {
  fs.mkdirSync(distDir, { recursive: true });
}
if (fs.existsSync(outZip)) {
  fs.unlinkSync(outZip);
}

// Validate manifest.webapp before packaging
const manifestPath = path.join(appDir, 'manifest.webapp');
const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
if (!manifest.name || !manifest.launch_path) {
  throw new Error('Invalid manifest.webapp: missing name or launch_path');
}

execFileSync('zip', ['-r', '-q', outZip, '.'], { cwd: appDir, stdio: 'inherit' });
const sizeKb = (fs.statSync(outZip).size / 1024).toFixed(1);
console.log(`Packaged KaiOS app: ${outZip} (${sizeKb} KB)`);
