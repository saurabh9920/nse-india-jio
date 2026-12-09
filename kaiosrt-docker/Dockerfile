FROM --platform=linux/amd64 ubuntu:18.04

ENV DEBIAN_FRONTEND=noninteractive \
    DISPLAY=:99 \
    SCREEN_WIDTH=1024 \
    SCREEN_HEIGHT=768

RUN apt-get update && apt-get install -y --no-install-recommends \
    ca-certificates \
    wget \
    bzip2 \
    tar \
    xvfb \
    fluxbox \
    x11vnc \
    novnc \
    websockify \
    libgtk2.0-0 \
    libgtk-3-0 \
    dbus-x11 \
    libdbus-glib-1-2 \
    libasound2 \
    libxt6 \
    libxrender1 \
    libxtst6 \
    libnss3 \
    libgl1 \
    libfontconfig1 \
    libxcomposite1 \
    libxcursor1 \
    libxdamage1 \
    libxi6 \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /opt/kaiosrt

# Download and extract official KaiOS 2.5 Simulator (KaiOSrt)
RUN wget -q https://s3.amazonaws.com/kaicloudsimulatordl/developer-portal/simulator/Kaiosrt_ubuntu.tar.bz2 -O /tmp/Kaiosrt_ubuntu.tar.bz2 \
    && tar -xjf /tmp/Kaiosrt_ubuntu.tar.bz2 -C /opt/kaiosrt \
    && rm -f /tmp/Kaiosrt_ubuntu.tar.bz2 \
    && INNER_TAR=$(find /opt/kaiosrt -name "kaiosrt*.tar.bz2" | head -n 1) \
    && if [ -n "$INNER_TAR" ]; then tar -xjf "$INNER_TAR" -C /opt/kaiosrt && rm -f "$INNER_TAR"; fi \
    && KAIOSRT_BIN=$(find /opt/kaiosrt -type f -name "kaiosrt" | head -n 1) \
    && chmod +x "$KAIOSRT_BIN" \
    && ln -sf "$KAIOSRT_BIN" /usr/local/bin/kaiosrt

COPY start-kaiosrt.sh /usr/local/bin/start-kaiosrt.sh
RUN chmod +x /usr/local/bin/start-kaiosrt.sh

EXPOSE 6080

CMD ["/usr/local/bin/start-kaiosrt.sh"]
