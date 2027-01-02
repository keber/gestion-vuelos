# Una sola imagen por versión: la API sirve también el frontend compilado.
FROM node:24-slim AS web
WORKDIR /src
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

FROM node:24-slim AS dependencias
WORKDIR /src
COPY backend/package.json backend/package-lock.json ./
RUN npm ci --omit=dev

FROM node:24-slim
WORKDIR /app
ENV NODE_ENV=production HOST=0.0.0.0 PORT=3000 DB_PATH=/data/gestion-vuelos.sqlite WEB_DIR=/app/web
RUN install -d -o node -g node /data
COPY --from=dependencias /src/node_modules node_modules
COPY backend/package.json ./
COPY backend/db db
COPY backend/src src
COPY --from=web /src/dist web
USER node
VOLUME /data
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=3s --start-period=15s \
  CMD ["node", "-e", "fetch('http://127.0.0.1:3000/api/health').then(r => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]
# Al final, para que cambiar de versión no invalide las capas anteriores.
ARG CANDIDATO=
ARG COMMIT=local
ENV CANDIDATO=$CANDIDATO COMMIT=$COMMIT
CMD ["node", "src/server.ts"]
