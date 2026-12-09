FROM node:22-slim AS builder
WORKDIR /app

COPY package.json ./
COPY server/package.json ./server/
COPY web/package.json ./web/

RUN npm --prefix server install && npm --prefix web install

COPY server ./server
COPY web ./web

RUN npm --prefix server run build && npm --prefix web run build

FROM node:22-slim AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=3001
ENV MERIDIAN_DATA_DIR=/app/data

COPY --from=builder /app/server/package.json ./server/package.json
COPY --from=builder /app/server/node_modules ./server/node_modules
COPY --from=builder /app/server/dist ./server/dist
COPY --from=builder /app/web/dist ./web/dist

RUN mkdir -p /app/data
VOLUME ["/app/data"]
EXPOSE 3001

CMD ["node", "--no-warnings=ExperimentalWarning", "server/dist/index.js"]
