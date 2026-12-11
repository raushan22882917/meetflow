# Vertex AI Live relay. Staged by deploy/relay/deploy.sh: only the relay script and its one shared module are in the image.
FROM node:20-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production
COPY package.json ./
RUN npm install --omit=dev --no-audit --no-fund
COPY scripts/vertex-live-relay.ts scripts/vertex-live-relay.ts
COPY src/lib/gemini/vertex.ts src/lib/gemini/vertex.ts
EXPOSE 8080
CMD ["npx", "tsx", "scripts/vertex-live-relay.ts"]
