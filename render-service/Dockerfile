# Render service image — ships with Chromium (matches pinned playwright 1.58.0).
FROM mcr.microsoft.com/playwright:v1.58.0-jammy
WORKDIR /app
ENV PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1

COPY package.json package-lock.json* ./
RUN npm ci

COPY tsconfig.json ./
COPY render-service ./render-service

EXPOSE 3000
CMD ["npx", "tsx", "render-service/api.ts"]
