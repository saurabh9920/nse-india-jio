#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

if ! docker info >/dev/null 2>&1; then
  echo "Docker is not running."
  echo "Please start Docker Desktop first, then re-run: npm run emulator:real"
  exit 1
fi

echo "Building real KaiOS 2.5 Simulator (KaiOSrt) Docker image (linux/amd64)..."
docker build --platform=linux/amd64 -t nse-kaiosrt:2.5 "${ROOT_DIR}/kaiosrt-docker"

echo ""
echo "Starting KaiOSrt..."
echo "  1. Open http://localhost:6080/vnc.html?autoconnect=1 in your browser"
echo "  2. In KaiOSrt, click 'Open Packaged App' -> select /workspace/app"
echo "  3. In the app Options -> Set API Proxy URL to: http://host.docker.internal:3000/api"
echo ""

exec docker run --rm -it \
  --platform=linux/amd64 \
  --shm-size=1g \
  --name nse-kaiosrt \
  -p 6080:6080 \
  --add-host=host.docker.internal:host-gateway \
  -v "${ROOT_DIR}/app:/workspace/app:ro" \
  nse-kaiosrt:2.5
