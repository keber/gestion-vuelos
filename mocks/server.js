// Mock de la API con JSON Server. Rutas y campos según contracts/openapi.yaml.
// No valida ni aplica reglas: login, permisos, duplicados y validaciones son de la API real.
import { existsSync } from "node:fs";
import jsonServer from "json-server";
import { reiniciar, RUTA_DB } from "./datos.js";

const PUERTO = Number(process.env.PORT ?? 3001);
const ESTADOS = ["Programado", "En Horario", "Retrasado", "Cancelado", "Aterrizado"];
const ACCIONES = { Retrasado: "retraso", Cancelado: "cancelacion" };
const AUTOR = "admin.qa";

if (!existsSync(RUTA_DB)) reiniciar();

const servidor = jsonServer.create();
const router = jsonServer.router(RUTA_DB);
const { db } = router;
const api = jsonServer.create();

const ahora = () => new Date().toISOString().replace(/\.\d+Z$/, "Z");
const normalizar = (id) =>
  String(id ?? "")
    .trim()
    .toUpperCase();
const fechaChile = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Santiago" });
const noEncontrado = (res) =>
  res.status(404).json({ code: "not_found", message: "Recurso no encontrado" });

// El vuelo se guarda con códigos, como en NuevoVuelo, y se responde con los datos del catálogo.
const modelo = (id) => db.get("modelos-aeronave").find({ id }).value();
function presentar(vuelo) {
  const extremo = (code) => {
    const { name, timezone } = db.get("aerodromos").find({ code }).value() ?? {};
    return { code, name, timezone };
  };
  const aeronave = modelo(vuelo.aircraft_type_id);
  return {
    operation_id: vuelo.operation_id,
    airline: {
      code: vuelo.airline_code,
      name: db.get("aerolineas").find({ code: vuelo.airline_code }).value()?.name,
    },
    origin: extremo(vuelo.origin_code),
    destination: extremo(vuelo.destination_code),
    aircraft_type: aeronave ? { id: aeronave.id, model: aeronave.model } : null,
    departure_utc: vuelo.departure_utc,
    arrival_utc: vuelo.arrival_utc,
    status: vuelo.status,
    // Cada operación agrega un evento al historial, así que la revisión es su cantidad.
    revision: db.get("historial").filter({ operation_id: vuelo.operation_id }).size().value(),
    updated_at_utc: vuelo.updated_at_utc,
  };
}

// Guarda un evento del historial y devuelve la respuesta de una operación (OperacionVuelo).
function registrar(vuelo, action, changes, reason = null) {
  const fecha = ahora();
  const codigo = `C-${String(db.get("historial").size().value() + 1).padStart(4, "0")}`;
  vuelo.updated_at_utc = fecha;
  db.get("historial")
    .push({
      operation_id: vuelo.operation_id,
      action,
      author: AUTOR,
      changed_at_utc: fecha,
      reason,
      confirmation_code: codigo,
      changes,
    })
    .write();
  return {
    flight: presentar(vuelo),
    confirmation: {
      code: codigo,
      operation_id: vuelo.operation_id,
      action,
      created_at_utc: fecha,
    },
  };
}

// Aplica al vuelo los campos recibidos y devuelve los que cambiaron.
function aplicar(vuelo, cuerpo, campos) {
  const cambios = [];
  for (const campo of campos) {
    if (cuerpo[campo] === undefined || cuerpo[campo] === vuelo[campo]) continue;
    const esModelo = campo === "aircraft_type_id";
    const valor = (v) => (esModelo ? (modelo(v)?.model ?? null) : v);
    cambios.push({
      field: esModelo ? "aircraft_type" : campo,
      previous_value: valor(vuelo[campo]),
      new_value: valor(cuerpo[campo]),
    });
    vuelo[campo] = cuerpo[campo];
  }
  return cambios;
}

api.get("/health", (_req, res) =>
  res.json({
    estado: "ok",
    entorno: "local",
    version: "mock",
    candidato: null,
    commit: "mock",
    esquema: 0,
  }),
);

api.post("/restauracion", (_req, res) => {
  reiniciar();
  res.json({ message: "Datos semilla restaurados" });
});

// Catálogos
for (const [ruta, clave, orden] of [
  ["aerodromos", "code", "code"],
  ["aerolineas", "code", "code"],
  ["modelos-aeronave", "id", "model"],
]) {
  api.get(`/${ruta}`, ({ query }, res) => {
    const items = db
      .get(ruta)
      .filter((r) => query.active === undefined || String(r.active) === query.active)
      .sortBy(orden)
      .value();
    res.json({ items });
  });
  api.post(`/${ruta}`, ({ body }, res) => {
    const id = clave === "id" ? { id: (db.get(ruta).map("id").max().value() ?? 0) + 1 } : {};
    const nuevo = { ...id, ...body };
    db.get(ruta).push(nuevo).write();
    res.status(201).json(nuevo);
  });
  api.put(`/${ruta}/:clave`, ({ params, body }, res) => {
    const registro = db.get(ruta).find((r) => String(r[clave]) === params.clave);
    if (!registro.value()) return noEncontrado(res);
    res.json(registro.assign(body, { [clave]: registro.value()[clave] }).write());
  });
}

// Vuelos
api.get("/vuelos", ({ query: q }, res) => {
  const vuelos = db
    .get("vuelos")
    .filter(
      (v) =>
        (!q.date || fechaChile.format(new Date(v.departure_utc)) === q.date) &&
        (!q.airport ||
          (q.direction !== "salida" && v.destination_code === q.airport) ||
          (q.direction !== "llegada" && v.origin_code === q.airport)) &&
        (!q.airline || v.airline_code === q.airline) &&
        (!q.status || v.status === q.status),
    )
    .sortBy(["departure_utc", "operation_id"])
    .value();
  res.json({
    total: vuelos.length,
    count_by_status: Object.fromEntries(
      ESTADOS.map((e) => [e, vuelos.filter((v) => v.status === e).length]),
    ),
    message: vuelos.length ? null : "No se encontraron vuelos",
    items: vuelos.map(presentar),
  });
});

api.post("/vuelos", ({ body }, res) => {
  const vuelo = {
    operation_id: normalizar(body.operation_id),
    airline_code: body.airline_code,
    origin_code: body.origin_code,
    destination_code: body.destination_code,
    aircraft_type_id: body.aircraft_type_id ?? null,
    departure_utc: body.departure_utc,
    arrival_utc: body.arrival_utc,
    status: "Programado",
  };
  db.get("vuelos").push(vuelo).value();
  const creacion = [{ field: "status", previous_value: null, new_value: "Programado" }];
  res.status(201).json(registrar(vuelo, "creacion", creacion));
});

api.use("/vuelos/:operation_id", (req, res, next) => {
  const operation_id = normalizar(req.params.operation_id);
  res.locals.vuelo = db.get("vuelos").find({ operation_id }).value();
  return res.locals.vuelo ? next() : noEncontrado(res);
});

api.get("/vuelos/:operation_id", (_req, res) => res.json(presentar(res.locals.vuelo)));

api.patch("/vuelos/:operation_id", ({ body }, res) => {
  const { vuelo } = res.locals;
  const cambios = aplicar(vuelo, body, ["departure_utc", "arrival_utc", "aircraft_type_id"]);
  res.json(registrar(vuelo, "modificacion", cambios));
});

api.patch("/vuelos/:operation_id/estado", ({ body }, res) => {
  const { vuelo } = res.locals;
  const cambios = aplicar(vuelo, body, ["status", "departure_utc", "arrival_utc"]);
  res.json(registrar(vuelo, ACCIONES[body.status] ?? "cambio_estado", cambios, body.reason));
});

api.get("/vuelos/:operation_id/historial", (_req, res) => {
  const { operation_id } = res.locals.vuelo;
  const items = db
    .get("historial")
    .filter({ operation_id })
    .map(({ operation_id: _, ...evento }) => evento)
    .value();
  res.json({ operation_id, items });
});

// Hay una notificación por confirmación, así que se arman desde el historial.
api.get("/notificaciones", ({ query }, res) => {
  const estados = {};
  const items = db
    .get("historial")
    .map((e) => {
      const previo = estados[e.operation_id] ?? null;
      const nuevo = e.changes.find((c) => c.field === "status")?.new_value ?? previo;
      estados[e.operation_id] = nuevo;
      return {
        confirmation_code: e.confirmation_code,
        operation_id: e.operation_id,
        action: e.action,
        author: e.author,
        previous_status: previo,
        new_status: nuevo,
        reason: e.reason,
        recipient: "operaciones@simulador.test",
        created_at_utc: e.changed_at_utc,
      };
    })
    .value();
  res.json({ items: items.reverse().slice(0, Number(query.limit ?? 100)) });
});

// GET /usuarios no está en el contrato: lo sirve JSON Server para revisar los usuarios de prueba.
api.get("/usuarios", router);

api.use((req, res) =>
  res.status(501).json({
    code: "not_implemented",
    message: `El mock no incluye ${req.method} ${req.path}. Usa la API real.`,
  }),
);

servidor.use(jsonServer.defaults({ logger: process.env.NODE_ENV !== "test" }));
servidor.use(jsonServer.bodyParser);
// Se relee el archivo en cada petición para que "npm run reset" funcione con el mock levantado.
servidor.use((_req, _res, next) => {
  db.read();
  next();
});
servidor.use("/api", api);

servidor.listen(PUERTO, "127.0.0.1", () =>
  console.log(`Mock disponible en http://127.0.0.1:${PUERTO}/api`),
);
