import { crearApp } from "./app.ts";
import { leerConfig } from "./config.ts";
import { abrirBase } from "./db/base.ts";

const config = leerConfig();
const db = abrirBase(config.rutaBase, config.claveAdmin);
const app = await crearApp(config, db, { logger: true });
app.addHook("onClose", () => db.close());

for (const senal of ["SIGINT", "SIGTERM"] as const) {
  process.once(senal, () => void app.close());
}

await app.listen({ host: config.host, port: config.puerto });
