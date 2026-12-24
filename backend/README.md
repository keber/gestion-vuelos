# Backend

API con [Fastify](https://fastify.dev) y TypeScript sobre SQLite. Por ahora expone `GET /api/health`; los endpoints de vuelos, catálogos y acceso corresponden a GV-62 y GV-26.

Requiere Node.js 22.18 o superior; la imagen usa la 24. Node ejecuta TypeScript directamente, sin compilar, y trae SQLite incluido (`node:sqlite`).

```sh
npm ci
npm run dev           # http://127.0.0.1:3000/api/health
npm test
npm run typecheck
npm run db:restaurar  # borra los datos locales y vuelve a la semilla; con el servidor detenido
```

La base local se crea sola en `backend/data/`. Variables opcionales: `PORT`, `DB_PATH` y `ADMIN_PASSWORD`. Con `WEB_DIR=../frontend/dist` sirve también el frontend compilado, como en los entornos desplegados.

Consulta [Despliegue](../docs/despliegue.md).
