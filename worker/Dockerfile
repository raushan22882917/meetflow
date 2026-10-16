FROM mcr.microsoft.com/playwright:v1.49.1-jammy
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg pulseaudio pulseaudio-utils xvfb && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY package.json ./
RUN PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1 npm install --omit=dev --no-audit --no-fund
COPY src ./src
COPY entrypoint.sh ./
ENV PLAYWRIGHT_BROWSERS_PATH=/ms-playwright
# Run as root inside the container: PulseAudio/Xvfb need it and the container is single-purpose.
CMD ["./entrypoint.sh"]
