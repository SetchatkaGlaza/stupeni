# Ступени: сборка автономного сервера Next.js (output: standalone) с SQLite.
# Данные (база и файлы заданий) лежат в томе /data и переживают пересборку.

# 1. Зависимости. Инструменты сборки нужны на случай, если готовый бинарник better-sqlite3 не скачается.
FROM node:20-bookworm-slim AS deps
WORKDIR /app
RUN apt-get update \
  && apt-get install -y --no-install-recommends python3 make g++ \
  && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

# 2. Сборка. DATA_DIR уводим во временную папку, чтобы демо-база не попала в образ.
FROM node:20-bookworm-slim AS build
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1 \
    NEXT_OUTPUT=standalone \
    DATA_DIR=/tmp/build-data
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npm run build && rm -rf .next/standalone/data

# 3. Запуск: только собранный сервер, статика, картинки и учебные материалы.
FROM node:20-bookworm-slim AS run
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    HOSTNAME=0.0.0.0 \
    PORT=80 \
    DATA_DIR=/data \
    DEMO_MODE=1
COPY --from=build /app/.next/standalone ./
COPY --from=build /app/.next/static ./.next/static
COPY --from=build /app/public ./public
COPY --from=build /app/assets ./assets
# Под root: хостинги (в том числе Amvera) монтируют /data с правами root, и порт 80 так тоже доступен.
RUN mkdir -p /data
VOLUME ["/data"]
EXPOSE 80
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||80)+'/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "server.js"]
