# NSE India for JioPhone / KaiOS

A lightweight **NSE India Stock Market** app built specifically for **JioPhone / KaiOS** (`240x320` QVGA portrait & `320x240` JioPhone 2), complete with:

- **Live NSE India Proxy + Offline Demo Fallback** (`server/server.js`, `server/nse-client.js`)
- **Interactive JioPhone Emulator & Live Debugger** (`emulator/`)
- **KaiOS 2.5 (`manifest.webapp`) & KaiOS 3.0 (`manifest.webmanifest`)** support
- **ADB + WebIDE / KaiOSRT Debugging Setup** (`scripts/debug-adb.sh`)
- **One-Command KaiOS `.zip` Packager** (`npm run package`)

---

## Quick Start (Emulator + Live Debugger)

1. Start the server (serves the JioPhone Emulator, KaiOS App, and NSE API Proxy):

```bash
npm start
```

2. Open in your browser:
   - **JioPhone Emulator & Debugger**: `http://localhost:3000/emulator/`
   - **Standalone 240x320 App**: `http://localhost:3000/app/`
   - **NSE API Proxy**: `http://localhost:3000/api/indices`

### Emulator & Keypad Controls
| Action | JioPhone Key | Desktop Keyboard |
| --- | --- | --- |
| Navigate list / scroll | D-Pad Up / Down | `ArrowUp` / `ArrowDown` |
| Switch tabs | D-Pad Left / Right | `ArrowLeft` / `ArrowRight` |
| Quick-jump tabs | `1` Indices, `2` Movers, `3` Watch, `4` Search | `1`, `2`, `3`, `4` |
| Open stock / index details | Center (`OK`) | `Enter` |
| Left Softkey (Refresh / Gainers-Losers / +Watch) | `L` Softkey | `F1` |
| Right Softkey (Options / Back) | `R` Softkey | `F2` |
| Back / Close modal | Back / End | `Escape` or `Backspace` |
| Toggle Watchlist | `*` | `*` |

---

## Official Real JioPhone / KaiOS 2.5 Emulator (`KaiOSrt`) on macOS

Official **KaiOSrt 2.5** (the real KaiOS / B2G Gecko 48 OS runtime + WebIDE) is distributed by KaiOS Technologies as a Linux `x86_64` binary. Because you are on Apple Silicon macOS with Docker installed, this repo includes a ready-to-run Dockerized **KaiOSrt 2.5** setup with a browser VNC viewer (`noVNC`):

1. Start **Docker Desktop** on your Mac.
2. Start the NSE API proxy in one terminal:
   ```bash
   npm start
   ```
3. Launch the real KaiOS 2.5 Simulator in a second terminal:
   ```bash
   npm run emulator:real
   ```
4. Open `http://localhost:6080/vnc.html?autoconnect=1` in your browser to see the real **KaiOS 2.5** OS + WebIDE.
5. In KaiOSrt:
   - Click **Open Packaged App** → select `/workspace/app`
   - Click the Play (▶) button to launch **NSE India** inside real KaiOS 2.5
   - Click the Wrench/Debug icon to open full **Firefox/WebIDE DevTools** (DOM, Console, Network)
   - If fetching live data from your Mac's proxy, open **Options (`F2`) → Set API Proxy URL** and set `http://host.docker.internal:3000/api`

---

## Physical JioPhone Debugging via ADB

1. **Enable Developer Mode on JioPhone**:
   - Dial `*#*#33284#*#*` (a small bug icon will appear in the status bar).
   - On some JioPhone variants, dial `#*#0574#*#*` and enable **USB Debugging**.
2. **Connect via USB** and run:
   ```bash
   chmod +x scripts/debug-adb.sh
   ./scripts/debug-adb.sh
   ```
   This runs:
   - `adb forward tcp:6000 localfilesystem:/data/local/debugger-socket` (for WebIDE / KaiOSrt remote DevTools)
   - `adb reverse tcp:3000 tcp:3000` (so the JioPhone can reach your Mac's NSE proxy at `http://localhost:3000/api`)
3. **Sideload / Install**:
   ```bash
   npm run package
   ```
   This outputs `dist/nse-india-kaios.zip`, which can be installed via **KaiOSrt / WebIDE** ("Install and Run"), **OmniSD**, or **Wallace Toolbox**.

---

## Running Tests

```bash
npm test
```
