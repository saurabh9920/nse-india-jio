#!/usr/bin/env bash
set -euo pipefail

export DISPLAY=:99

# Make mounted app visible directly in KaiOSrt's default file dialog folder
if [ -d /workspace/app ]; then
  ln -sfn /workspace/app /opt/kaiosrt/nse-india-app
fi

# Forward container localhost:3000 -> host.docker.internal:3000 so default app URL works out-of-the-box
python - <<'PY' >/tmp/port3000-fwd.log 2>&1 &
import socket, threading
def pipe(src, dst):
    try:
        while True:
            d = src.recv(65536)
            if not d: break
            dst.sendall(d)
    except Exception:
        pass
    finally:
        for s in (src, dst):
            try: s.close()
            except Exception: pass

srv = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
srv.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
srv.bind(('127.0.0.1', 3000))
srv.listen(64)
while True:
    c, _ = srv.accept()
    try:
        u = socket.create_connection(('host.docker.internal', 3000), timeout=5)
        threading.Thread(target=pipe, args=(c, u), daemon=True).start()
        threading.Thread(target=pipe, args=(u, c), daemon=True).start()
    except Exception:
        c.close()
PY

# Start virtual display
Xvfb :99 -screen 0 "${SCREEN_WIDTH}x${SCREEN_HEIGHT}x24" -ac +extension GLX +render -noreset &
sleep 1

# Lightweight window manager
fluxbox >/dev/null 2>&1 &
sleep 1

# VNC server + noVNC web bridge on port 6080
x11vnc -display :99 -forever -shared -nopw -rfbport 5900 -noxdamage -ncache 0 -loop -quiet >/tmp/x11vnc.log 2>&1 &
sleep 1
websockify --web=/usr/share/novnc/ 6080 localhost:5900 >/tmp/websockify.log 2>&1 &

echo "============================================================"
echo "Real KaiOS 2.5 Simulator (KaiOSrt) is starting!"
echo "Open in your browser: http://localhost:6080/vnc.html?autoconnect=1"
echo "Inside KaiOSrt: Open Packaged App -> nse-india-app"
echo "============================================================"

KAIOSRT_DIR="$(dirname "$(find /opt/kaiosrt -type f -name "kaiosrt-bin" | head -n 1)")"
cd "${KAIOSRT_DIR}"
while true; do
  ./kaiosrt || true
  sleep 2
done
