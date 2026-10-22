FROM mcr.microsoft.com/playwright:v1.49.1-jammy
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg pulseaudio pulseaudio-utils xvfb && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY package.json ./
RUN PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1 npm install --omit=dev --no-audit --no-fund
COPY assets ./assets
# Branded video tile for the bot's camera (Chromium plays a .y4m file as the fake webcam).
RUN ffmpeg -loglevel error -y -loop 1 -i assets/bot-tile.png -vf "scale=640:360,format=yuv420p" -r 5 -t 2 assets/bot-tile.y4m
ENV BOT_TILE_Y4M=/app/assets/bot-tile.y4m
COPY src ./src
COPY entrypoint.sh ./
ENV PLAYWRIGHT_BROWSERS_PATH=/ms-playwright
# Run as root inside the container: PulseAudio/Xvfb need it and the container is single-purpose.
CMD ["./entrypoint.sh"]
