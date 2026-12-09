#!/usr/bin/env bash
set -euo pipefail

# ADB Debugging Setup for Physical JioPhone / KaiOS Devices
# 1. Dial *#*#33284#*#* (or #*#0574#*#* on some JioPhone models) to enable USB Debugging.
# 2. Connect JioPhone via USB cable.

if ! command -v adb >/dev/null 2>&1; then
  echo "Error: adb not found in PATH."
  echo "On macOS, Android Platform Tools is typically at: ~/Library/Android/sdk/platform-tools/adb"
  exit 1
fi

echo "Checking connected KaiOS / JioPhone devices..."
adb devices

echo ""
echo "Forwarding KaiOS DevTools debugger socket (localhost:6000)..."
adb forward tcp:6000 localfilesystem:/data/local/debugger-socket

echo "Reversing local NSE API proxy port (device localhost:3000 -> Mac localhost:3000)..."
adb reverse tcp:3000 tcp:3000

echo ""
echo "Ready!"
echo "  1. Start the local NSE proxy:  npm start"
echo "  2. Open Firefox 48/59 WebIDE (or KaiOSRT) -> Remote Runtime -> localhost:6000"
echo "  3. Inside the app on JioPhone, proxy URL http://localhost:3000/api will reach your Mac."
