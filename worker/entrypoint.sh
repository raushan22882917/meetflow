#!/bin/sh
# Virtual display + virtual sound card so a real (non-headless) browser can "play" the meeting and ffmpeg can record it.
set -e
# A restarted container keeps the old display lock and sound-server files; clear them or the bot crash-loops after a Docker restart.
rm -f /tmp/.X99-lock /tmp/.X11-unix/X99
rm -rf /tmp/pulse-* /root/.config/pulse /var/run/pulse 2>/dev/null || true
Xvfb :99 -screen 0 1280x800x24 -nolisten tcp &
export DISPLAY=:99
pulseaudio --start --exit-idle-time=-1 --daemonize=yes --log-target=stderr
pactl load-module module-null-sink sink_name=af_sink sink_properties=device.description=af_sink >/dev/null
pactl set-default-sink af_sink
exec npx tsx src/index.ts
