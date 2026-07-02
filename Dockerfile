# API + worker image. No browser here — these call the render service over HTTP.
FROM node:22-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production
ENV PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1

COPY package.json package-lock.json* ./
RUN npm ci

COPY tsconfig.json ./
COPY src ./src

# Default command; docker-compose overrides per service (server vs worker).
CMD ["npx", "tsx", "src/index.ts"]
